import type { WebContents } from 'electron';

/**
 * Strict IPC sender validation.
 *
 * The desktopBridge must only ever serve the shell's own chrome window
 * (a local file:// page). Remote runtime content runs in a WebContentsView
 * with no preload, but we verify the sender anyway as defense in depth:
 *  1. the sender must be exactly the shell window's webContents, and
 *  2. the sender frame must be a top-level local file:// page.
 */

export interface SenderLike {
  sender: WebContents | { id: number };
  senderFrame?: FrameLike | null;
}

interface FrameLike { url: string; top?: FrameLike | null }

/** The chrome document may use anchors, but may not become another file. */
export function isShellDocumentUrl(raw: string, expected: string): boolean {
  try {
    const actual = new URL(raw);
    const pinned = new URL(expected);
    if (actual.protocol !== 'file:' || pinned.protocol !== 'file:' || actual.hostname || pinned.hostname) return false;
    actual.hash = '';
    pinned.hash = '';
    return actual.href === pinned.href;
  } catch { return false; }
}

export function isTrustedLocalSender(
  event: SenderLike,
  shellWebContents: { id: number; mainFrame?: FrameLike } | null,
  expectedDocumentUrl?: string,
): boolean {
  if (shellWebContents === null) return false;
  if (event.sender.id !== shellWebContents.id) return false;
  const frame = event.senderFrame;
  // Equal URLs do not establish frame identity: an iframe can load the same
  // document. Electron's actual main frame is the authority, not page input.
  if (!frame || frame !== shellWebContents.mainFrame || frame.top !== frame) return false;
  return typeof expectedDocumentUrl === 'string' && isShellDocumentUrl(frame.url, expectedDocumentUrl);
}

export class UntrustedSenderError extends Error {
  constructor() {
    super('Refused: IPC sender is not the local shell window (file://)');
    this.name = 'UntrustedSenderError';
  }
}
