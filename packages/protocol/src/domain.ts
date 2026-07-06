/**
 * Domain models. The mobile UI and the API both operate on these — never on
 * raw provider JSON. Provider adapters are responsible for translating.
 */

export type Provider = 'zai' | 'simulated';

export type AgentSessionStatus =
  'pending' | 'running' | 'waiting_for_user' | 'paused' | 'completed' | 'failed' | 'cancelled';

export type AgentSessionRuntimeStatus =
  'RUNNING' | 'WAITING' | 'FAILED' | 'COMPLETED' | 'OFFLINE' | 'PAUSED';

export interface AgentSession {
  id: string;
  providerSessionId: string | null;
  provider: Provider;
  model: string;
  projectId: string;
  title: string;
  status: AgentSessionStatus;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  currentAction: string | null;
  progress: { current: number; total: number } | null;
  requiresHumanInput: boolean;
}

export interface Project {
  id: string;
  name: string;
  path: string | null;
  bridgeId: string;
  createdAt: string;
}

export interface Bridge {
  id: string;
  userId: string;
  name: string;
  status: 'online' | 'offline';
  lastSeenAt: string | null;
  registeredAt: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: string;
}

// ─── Decision Requests ─────────────────────────────────────────

export type DecisionKind =
  | 'binary_approval'
  | 'multiple_choice'
  | 'free_text'
  | 'file_review'
  | 'diff_review'
  | 'command_approval'
  | 'architecture_decision';

export type DecisionPriority = 'low' | 'medium' | 'high' | 'critical';

export interface DecisionOption {
  id: string;
  label: string;
  description: string | null;
  recommended: boolean;
}

export type DecisionResponseStatus =
  'pending' | 'approved' | 'rejected' | 'responded' | 'expired' | 'superseded';

export interface DecisionRequest {
  id: string;
  sessionId: string;
  kind: DecisionKind;
  priority: DecisionPriority;
  title: string;
  summary: string;
  options: DecisionOption[];
  attachments: { kind: 'file' | 'diff'; id: string }[];
  status: DecisionResponseStatus;
  response: DecisionResponse | null;
  createdAt: string;
  respondedAt: string | null;
  deadline: string | null;
}

export interface DecisionResponse {
  optionId: string | null;
  freeText: string | null;
  respondedBy: string;
  respondedAt: string;
}

// ─── Plan ─────────────────────────────────────────────────────

export type PlanStepStatus = 'pending' | 'active' | 'completed' | 'skipped' | 'failed';

export interface PlanStep {
  id: string;
  sessionId: string;
  order: number;
  label: string;
  status: PlanStepStatus;
  startedAt: string | null;
  completedAt: string | null;
}

// ─── Files / Diffs ────────────────────────────────────────────

export type FileChangeKind = 'read' | 'modified' | 'created' | 'deleted';

export interface AgentFile {
  id: string;
  sessionId: string;
  path: string;
  changeKind: FileChangeKind;
  linesAdded: number | null;
  linesRemoved: number | null;
  firstSeenAt: string;
  lastUpdatedAt: string;
}

export interface AgentDiff {
  id: string;
  sessionId: string;
  filePath: string;
  patch: string;
  createdAt: string;
}

// ─── Audit ────────────────────────────────────────────────────

export type AuditAction =
  | 'approve_decision'
  | 'reject_decision'
  | 'respond_decision'
  | 'pause_agent'
  | 'resume_agent'
  | 'cancel_agent'
  | 'send_agent_message'
  | 'bridge_register'
  | 'bridge_revoke'
  | 'session_start'
  | 'session_end';

export interface AuditEvent {
  id: string;
  userId: string;
  bridgeId: string | null;
  sessionId: string | null;
  action: AuditAction;
  details: Record<string, unknown>;
  source: 'mobile' | 'bridge' | 'api' | 'system';
  sourceDeviceId: string | null;
  createdAt: string;
}
