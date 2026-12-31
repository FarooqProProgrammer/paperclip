import os from "node:os";
import path from "node:path";

const accountHomeLocks = new Map<string, Promise<void>>();

export async function withAccountHomeSecretMutationLock<T>(
  homeDir: string | undefined,
  companyId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const key = `${companyId}:${homeDir ?? "default"}`;
  const previous = accountHomeLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  accountHomeLocks.set(key, previous.then(() => current));
  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (accountHomeLocks.get(key) === current) {
      accountHomeLocks.delete(key);
    }
  }
}

export const DEFAULT_CODEX_LOCAL_MODEL = "gpt-5.4";
export const DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX = true;
export const CODEX_CHATGPT_MODEL_REJECTION_RE = /not supported when using Codex with a ChatGPT account/i;

export const models: Array<{ id: string; label: string }> = [];

export function codexLocalReasoningEffortsForModel(_model?: string | null): readonly string[] {
  return [];
}

export function isCodexLocalKnownModel(_model?: string | null): boolean {
  return false;
}

export function isCodexLocalFastModeSupported(_model?: string | null): boolean {
  return false;
}

export function codexChatGptRetirementHint(_model?: string | null): string | null {
  return null;
}

export function codexHomeDir(): string {
  return path.join(os.homedir(), ".codex");
}

export function parseCodexJsonl(_stdout: string): unknown {
  return null;
}

export async function copyBackCodexAuth(..._args: unknown[]): Promise<void> {}
export async function decideCodexAuthMerge(..._args: unknown[]): Promise<{ action: "keep" | "replace"; reason: string }> {
  return { action: "keep", reason: "codex_removed" };
}
export function readSubscriptionAccountId(..._args: unknown[]): string | null {
  return null;
}
export async function reconcileManagedCodexHome(..._args: unknown[]): Promise<{ status: string; home: string | null }> {
  return { status: "skipped", home: null };
}
export async function evaluateCodexCredentialReadiness(..._args: unknown[]): Promise<{ ready: boolean; reason?: string }> {
  return { ready: false, reason: "Codex adapter has been removed." };
}
export async function readCodexAuthInfo(..._args: unknown[]): Promise<{
  accessToken?: string;
  refreshToken?: string;
  idToken?: string;
  accountId?: string | null;
  lastRefresh?: string;
} | null> {
  return null;
}
export async function fetchCodexQuota(..._args: unknown[]): Promise<never[]> {
  return [];
}
export const CODEX_DEVICE_LOGIN_COMMAND = "codex login --device-auth";
export type DeviceLoginOutcome = "success" | "failed" | "cancelled" | "timed_out";
export function parseDeviceLoginPrompt(_output: string): { url: string; code: string } | null {
  return null;
}
export async function assertAccountHomeCacheDirStillValid(..._args: unknown[]): Promise<void> {}
export async function runDeviceLogin(..._args: unknown[]): Promise<{ outcome: DeviceLoginOutcome }> {
  return { outcome: "failed" };
}
export function resolveManagedCodexHomeDir(baseDir: string, _companyId?: string): string {
  return baseDir;
}
export function withCodexAccountHomePromotionLock<T>(
  homeDir: string | undefined,
  companyId: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withAccountHomeSecretMutationLock(homeDir, companyId, fn);
}
export async function checkStagedCredentialReadiness(..._args: unknown[]): Promise<{ ready: boolean; reason?: string }> {
  return { ready: false, reason: "Codex adapter has been removed." };
}
export async function promoteDeviceLoginCredential(..._args: unknown[]): Promise<{
  promoted: boolean;
  outcome: DeviceLoginOutcome;
  accountId: string | null;
  accountHomeDir: string | null;
  accountHomeCreated: boolean;
}> {
  return { promoted: false, outcome: "failed", accountId: null, accountHomeDir: null, accountHomeCreated: false };
}
export const codexSessionCodec = {
  serialize: (params: Record<string, unknown> | null) => params,
  deserialize: (raw: unknown) => (typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null),
};
