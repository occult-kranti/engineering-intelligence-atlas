#!/usr/bin/env node
/** Review a Translator draft offline. No workspace reads, writes or dispatches. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const template = JSON.parse(readFileSync(
  new URL('../skills/yap-convertor/references/office-managers.json', import.meta.url), 'utf8'
));
const options = [
  ['targetTool', ['Claude Code', 'Blender', 'Sand3D', 'Sculta', 'Vork', 'Pixelcore', 'Qwen-SVG',
    'Unity/Godot', 'Image AI', 'Video AI', 'General']],
  ['style', ['Both', 'Simple', 'Technical']],
  ['creativity', ['Fill Blanks For Me', 'Keep My Idea Exactly', 'Go Wild']]
];
const allowed = new Set(['text', 'id', 'type', 'workspace', ...options.map(([key]) => key)]);

export function prepareDraft(input) {
  if (!input || Array.isArray(input) || typeof input !== 'object' ||
      !Object.hasOwn(input, 'text') || !Object.hasOwn(input, 'id') ||
      Object.keys(input).some(k => !allowed.has(k)) ||
      (input.type !== undefined && input.type !== 'yap:draft')) {
    throw new Error('Expected a draft with id, text and optional translation settings.');
  }
  if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > 8000) {
    throw new Error('Draft text must have 1–8000 characters.');
  }
  const recipient = input.id === template.director.id
    ? template.director : template.managers.find(m => m.id === input.id);
  if (!recipient) throw new Error('Unknown draft recipient.');
  if (input.workspace != null && (typeof input.workspace !== 'string' ||
      input.workspace.length > 256 || !/^[a-zA-Z0-9_.:-]+$/.test(input.workspace))) {
    throw new Error('Invalid workspace hint.');
  }
  const settings = {};
  for (const [key, values] of options) {
    const value = input[key] === undefined ? (key === 'targetTool' ? 'General' : values[0]) : input[key];
    if (!values.includes(value)) throw new Error('Unknown ' + key + ' setting.');
    settings[key] = value;
  }
  const {id, name, task, roleKeys, deliverables} = recipient;
  const sections = deliverables || ['goalPacket', 'routing', 'checkpoint', 'decisionNeeded'];
  return {
    schemaVersion: 1, status: 'draft', director: template.director.name,
    recipient: {id, name}, workspaceHint: input.workspace ?? null,
    scopeBound: false, actions: [], settings,
    roleCandidates: [...(roleKeys || [template.director.roleKey])],
    task: task || 'Review the brief and propose relevant manager handoffs within the approved scope.',
    requestedSections: sections.filter(section =>
      !(section === 'simple' && settings.style === 'Technical') &&
      !(section === 'technical' && settings.style === 'Simple')),
    sourceBrief: input.text
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const raw = readFileSync(0, 'utf8');
    if (Buffer.byteLength(raw) > 65536) throw new Error('Draft is too large.');
    process.stdout.write(JSON.stringify(prepareDraft(JSON.parse(raw)), null, 2) + '\n');
  } catch (err) {
    // Never echo draft contents in diagnostics, including parser error snippets.
    process.stderr.write((err instanceof SyntaxError ? 'Expected valid JSON on stdin.' : err.message) + '\n');
    process.exitCode = 1;
  }
}
