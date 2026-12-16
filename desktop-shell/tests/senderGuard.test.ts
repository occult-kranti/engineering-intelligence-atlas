import { describe, expect, it } from 'vitest';
import { isShellDocumentUrl, isTrustedLocalSender, UntrustedSenderError } from '../src/main/senderGuard';

const CHROME = 'file:///app/dist/renderer/chrome.html';
interface Frame { url: string; top: Frame | null }
function fixture(url = CHROME) {
  const frame: Frame = { url, top: null };
  frame.top = frame;
  return { frame, shell: { id: 1, mainFrame: frame }, event: { sender: { id: 1 }, senderFrame: frame } };
}

describe('IPC sender validation', () => {
  it('accepts only the actual chrome main frame', () => {
    const { event, shell } = fixture();
    expect(isTrustedLocalSender(event, shell, CHROME)).toBe(true);
  });

  it('rejects another webContents and absent frames/windows', () => {
    const { event, shell } = fixture();
    expect(isTrustedLocalSender({ ...event, sender: { id: 999 } }, shell, CHROME)).toBe(false);
    expect(isTrustedLocalSender({ ...event, senderFrame: null }, shell, CHROME)).toBe(false);
    expect(isTrustedLocalSender(event, null, CHROME)).toBe(false);
    expect(isTrustedLocalSender(event, shell)).toBe(false);
  });

  it('rejects remote or different local documents even in the main frame', () => {
    for (const url of ['https://outside.invalid/page', 'file:///app/other.html', 'file://server/share/chrome.html']) {
      const { event, shell } = fixture(url);
      expect(isTrustedLocalSender(event, shell, CHROME)).toBe(false);
    }
  });

  it('rejects a subframe which loads the exact same URL', () => {
    const { event, shell, frame } = fixture();
    expect(isTrustedLocalSender({ ...event, senderFrame: { url: CHROME, top: frame } }, shell, CHROME)).toBe(false);
  });

  it('rejects missing top-frame evidence', () => {
    const { event, shell, frame } = fixture();
    frame.top = null;
    expect(isTrustedLocalSender(event, shell, CHROME)).toBe(false);
  });

  it('permits anchors within chrome but never a query or other scheme', () => {
    expect(isShellDocumentUrl(CHROME + '#jobs', CHROME)).toBe(true);
    for (const url of [CHROME + '?document=other', 'javascript:alert(1)', 'data:text/html,fixture', 'not a URL']) expect(isShellDocumentUrl(url, CHROME)).toBe(false);
  });

  it('produces a clear refusal error', () => {
    expect(new UntrustedSenderError().message).toMatch(/Refused/);
  });
});
