import { describe, expect, it } from "vitest";
import { isAdapterRetired } from "./adapter-retirement.js";

describe("removed AI providers", () => {
  it("closes built-in providers and keeps the OpenAI Compatible and generic adapters", () => {
    for (const type of ["claude_local", "codex_local", "cursor", "paperclip_runner"]) {
      expect(isAdapterRetired(type)).toBe(true);
    }
    for (const type of ["opencode_local", "process", "http", "my_external_adapter"]) {
      expect(isAdapterRetired(type)).toBe(false);
    }
  });
});
