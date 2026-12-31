export const DEFAULT_CODEX_LOCAL_MODEL = "gpt-5.4";
export const DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX = true;

export type CodexLocalReasoningEffort =
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "max"
  | "ultra";

export const models: Array<{ id: string; label: string }> = [];

export function codexLocalReasoningEffortsForModel(_model?: string | null): readonly CodexLocalReasoningEffort[] {
  return [];
}

export function isCodexLocalKnownModel(_model?: string | null): boolean {
  return false;
}

export function isCodexLocalFastModeSupported(_model?: string | null): boolean {
  return false;
}

export function resolveCodexLocalCliPolicy(_config: Record<string, unknown>) {
  return { sandbox: "workspace-write", approvalPolicy: "never" };
}

export function parseCodexStdoutLine(_line: string, _ts: string) {
  return [];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildPaperclipRunnerConfig(values: any, _context?: any): Record<string, unknown> {
  return { ...values };
}
