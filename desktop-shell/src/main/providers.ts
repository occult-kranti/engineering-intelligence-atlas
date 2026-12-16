import type { ApiProvider, ModelInfo } from '../shared/contract';
import { isApiProvider } from './vault';

/**
 * Direct OpenAI / Anthropic provider adapters, built on the pinned Vercel AI
 * SDK packages (`ai@6`, `@ai-sdk/openai@3`, `@ai-sdk/anthropic@3`). There is
 * no hand-written chat client here: text generation always goes through the
 * SDK's `generateText` with `maxRetries: 0` — this shell never retries a
 * billed request automatically.
 *
 * Model lists come from live discovery calls against the official provider
 * APIs (`GET /v1/models`); the shell ships no fake/static model list.
 *
 * Keys are passed in by the caller (main process vault) and are never logged
 * or included in errors: every thrown error is sanitized to strip key
 * material before propagation.
 */

export interface GenerateRequest {
  model: string;
  system?: string;
  prompt: string;
  maxOutputTokens: number;
  abortSignal?: AbortSignal;
}

export interface GenerateResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  /** Missing or invalid provider usage is not evidence of a free call. */
  usageObserved?: boolean;
}

/** Narrow structural view of the AI SDK surface we use (injectable in tests). */
export interface AiSdkLike {
  createOpenAI(options: { apiKey: string }): (modelId: string) => unknown;
  createAnthropic(options: { apiKey: string }): (modelId: string) => unknown;
  generateText(options: {
    model: unknown;
    system?: string;
    prompt: string;
    maxOutputTokens?: number;
    maxRetries: number;
    abortSignal?: AbortSignal;
    providerOptions?: Record<string, Record<string, unknown>>;
  }): Promise<{ text: string; usage: { inputTokens?: number; outputTokens?: number } }>;
}

export type FetchLike = typeof fetch;

let cachedSdk: AiSdkLike | null = null;

/** Lazily load the real, pinned AI SDK packages. */
export function loadAiSdk(): AiSdkLike {
  if (!cachedSdk) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createOpenAI } = require('@ai-sdk/openai') as typeof import('@ai-sdk/openai');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createAnthropic } = require('@ai-sdk/anthropic') as typeof import('@ai-sdk/anthropic');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { generateText } = require('ai') as typeof import('ai');
    cachedSdk = {
      createOpenAI: (opts) => {
        const provider = createOpenAI(opts);
        return (modelId) => provider(modelId);
      },
      createAnthropic: (opts) => {
        const provider = createAnthropic(opts);
        return (modelId) => provider(modelId);
      },
      generateText: (options) =>
        generateText(options as Parameters<typeof generateText>[0]) as Promise<{
          text: string;
          usage: { inputTokens?: number; outputTokens?: number };
        }>,
    };
  }
  return cachedSdk;
}

/** Remove any occurrence of the key (and common wrapper forms) from a message. */
export function sanitizeError(err: unknown, apiKey: string): Error {
  const raw = err instanceof Error ? err.message : String(err);
  let message = raw;
  if (apiKey.length > 0) {
    message = message.split(apiKey).join('[redacted]');
  }
  // Also redact anything that looks like an OpenAI/Anthropic key, in case a
  // library echoes a different credential.
  message = message.replace(/(^|[^A-Za-z0-9_-])sk-[A-Za-z0-9_-]{8,}/g, '$1[redacted]');
  if (message.length > 300) message = `${message.slice(0, 300)}…`;
  const safe = new Error(message);
  safe.name = 'ProviderError';
  return safe;
}

/** Model ids that cannot serve chat/text generation; filtered from OpenAI's list. */
const OPENAI_NON_CHAT = /(embedding|whisper|tts|dall-e|moderation|audio|image|babbage|davinci|omni-moderation)/i;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

const MAX_MODEL_LIST_BYTES = 2 * 1024 * 1024;
const MAX_DISCOVERED_MODELS = 5000;

async function boundedModelList(response: Response): Promise<unknown> {
  const length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_MODEL_LIST_BYTES)) throw new Error('Provider model list exceeds its size limit.');
  if (!response.body) throw new Error('Provider model list has no response body.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_MODEL_LIST_BYTES) throw new Error('Provider model list exceeds its size limit.');
      chunks.push(value);
    }
    // A parser exception can echo arbitrary response fragments, including only
    // part of a credential. Never propagate parser messages to the renderer.
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes))); }
    catch { throw new Error('Provider model list is not valid JSON.'); }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}

/** Live discovery: fixed origin, no credential-carrying redirects, bounded body. */
export async function listProviderModels(
  provider: ApiProvider,
  apiKey: string,
  fetchFn: FetchLike = fetch,
): Promise<ModelInfo[]> {
  if (!isApiProvider(provider)) throw new Error('Unknown provider.');
  const url = provider === 'openai' ? 'https://api.openai.com/v1/models' : 'https://api.anthropic.com/v1/models';
  const headers: Record<string, string> = provider === 'openai'
    ? { authorization: `Bearer ${apiKey}` }
    : { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' };
  let response: Response | undefined;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  timeout.unref?.();
  try {
    response = await fetchFn(url, { headers, redirect: 'error', signal: controller.signal });
    if (!response.ok) throw new Error(`Provider model list failed with HTTP ${response.status}`);
    const body = await boundedModelList(response);
    if (!isRecord(body) || !Array.isArray(body.data)) throw new Error('Provider model list has an invalid structure.');
    if (body.data.length > MAX_DISCOVERED_MODELS) throw new Error('Provider model list contains too many entries.');
    const models = new Map<string, ModelInfo>();
    for (const entry of body.data) {
      if (!isRecord(entry) || typeof entry.id !== 'string') continue;
      const id = entry.id;
      const label = provider === 'anthropic' && typeof entry.display_name === 'string' ? entry.display_name : id;
      if (id.length === 0 || id.length > 256 || label.length > 512 || /[\x00-\x1f\x7f]/.test(id + label)) throw new Error('Provider model list contains an invalid model name.');
      if (provider === 'openai' && OPENAI_NON_CHAT.test(id)) continue;
      models.set(id, { id, label });
    }
    return [...models.values()].sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) { throw sanitizeError(error, apiKey); }
  finally { clearTimeout(timeout); if (response?.body && !response.body.locked) await response.body.cancel().catch(() => undefined); }
}

/**
 * Version-specific Anthropic options. Sonnet 5.5 supports between_tools thinking
 * at medium effort; Opus 5.5 rejects between_tools (HTTP 400), so it omits
 * the thinking field entirely and keeps medium effort.
 * Unknown/older models receive nothing. Matching accepts the exact id or a
 * dash-separated dated suffix only, so e.g. `claude-opus-5-50` never matches.
 */
export function anthropicProviderOptions(model: string): Record<string, Record<string, unknown>> | undefined {
  if (/^claude-sonnet-5-5(?:-[A-Za-z0-9][A-Za-z0-9-]*)?$/.test(model)) {
    return { anthropic: { thinking: { type: 'between_tools' }, effort: 'medium' } };
  }
  if (/^claude-opus-5-5(?:-[A-Za-z0-9][A-Za-z0-9-]*)?$/.test(model)) {
    return { anthropic: { effort: 'medium' } };
  }
  return undefined;
}

/**
 * One-shot text generation via the AI SDK. Exactly one provider HTTP request
 * is made per call (`maxRetries: 0`); no streaming, no tool use.
 */
export async function generateWithProvider(
  provider: ApiProvider,
  apiKey: string,
  req: GenerateRequest,
  sdk: AiSdkLike = loadAiSdk(),
): Promise<GenerateResult> {
  if (!isApiProvider(provider)) throw new Error(`unknown provider: ${String(provider)}`);
  try {
    if (req.abortSignal?.aborted) throw new Error('Provider request cancelled before dispatch.');
    if (!Number.isSafeInteger(req.maxOutputTokens) || req.maxOutputTokens <= 0) throw new Error('A positive safe integer output token limit is required.');
    const factory = provider === 'openai' ? sdk.createOpenAI : sdk.createAnthropic;
    const model = factory({ apiKey })(req.model);
    const providerOptions = provider === 'anthropic' ? anthropicProviderOptions(req.model) : undefined;
    const result = await sdk.generateText({
      model,
      ...(req.system !== undefined ? { system: req.system } : {}),
      prompt: req.prompt,
      maxOutputTokens: req.maxOutputTokens,
      maxRetries: 0, // never auto-retry a billed request
      ...(providerOptions !== undefined ? { providerOptions } : {}),
      ...(req.abortSignal !== undefined ? { abortSignal: req.abortSignal } : {}),
    });
    return {
      text: result.text,
      inputTokens: result.usage.inputTokens ?? 0,
      outputTokens: result.usage.outputTokens ?? 0,
      ...([result.usage.inputTokens, result.usage.outputTokens].every(n => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) ? {} : { usageObserved: false }),
    };
  } catch (err) {
    throw sanitizeError(err, apiKey);
  }
}
