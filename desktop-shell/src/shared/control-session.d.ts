/** Versioned, deliberately small contract shared by Donna and chat controllers. */
export type SessionCapability = 'read' | 'jobs.enqueue' | 'jobs.cancel' | 'handoff.write';
export interface WorkspaceVersion {
  commit: string;
  branch: string;
  skillsSha256: string;
  toolsSha256: string;
  dirty: boolean;
}
export interface ControlSessionInput {
  id: string;
  client: 'chatgpt' | 'claude' | 'vscode' | 'donna';
  companyId: string;
  departmentId: string;
  runtime: 'local' | 'vastai' | 'remote';
  repository: string;
  capabilities: SessionCapability[];
  maxTotalUsd: number;
  ttlMinutes: number;
}
export interface SessionCheckpoint {
  id: string;
  sessionId: string;
  expectedRevision: number;
  summary: string;
  completed: string[];
  nextSteps: string[];
  blockers: string[];
  evidence: string[];
}
export interface ControlSessionView extends ControlSessionInput {
  version: WorkspaceVersion;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  state: 'active' | 'expired' | 'revoked' | 'closed';
  revision: number;
  reservedUsd: number;
  receiptCount: number;
  commands?: Array<{id: string; nativeCommandId: string; jobId: string | null; state: 'pending' | 'applied' | 'uncertain'}>;
  checkpoints: Omit<SessionCheckpoint, 'expectedRevision'>[];
}
export interface ControlSessionResult {
  ok: boolean;
  sessions?: ControlSessionView[];
  session?: ControlSessionView;
  version?: WorkspaceVersion | null;
  versionError?: {code: 'VERSION_UNAVAILABLE'; message: string};
  error?: string;
  code?: string;
}
