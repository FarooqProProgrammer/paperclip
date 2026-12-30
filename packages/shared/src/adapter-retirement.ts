/**
 * OpenAI Compatible is the only AI provider. Its engine is OpenCode, so the
 * stored adapter type stays `opencode_local`.
 */
export const OPENAI_COMPATIBLE_ADAPTER_TYPE = "opencode_local";
export const OPENAI_COMPATIBLE_ADAPTER_LABEL = "OpenAI Compatible";

/** Built-in integrations that can no longer be selected for an agent. */
export const RETIRED_ADAPTER_TYPES: readonly string[] = [
  "acpx_local",
  "claude_local",
  "codex_local",
  "cursor",
  "cursor_cloud",
  "gemini_local",
  "grok_local",
  "hermes_gateway",
  "hermes_local",
  "kimi_local",
  "openclaw_gateway",
  "paperclip_runner",
  "pi_local",
];

export function isRetiredAdapterType(type: string | null | undefined): boolean {
  return typeof type === "string" && RETIRED_ADAPTER_TYPES.includes(type);
}
