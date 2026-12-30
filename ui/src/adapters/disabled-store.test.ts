import { afterEach, describe, expect, it } from "vitest";
import { hiddenAdapterTypes, isAdapterTypeHidden, setDisabledAdapterTypes } from "./disabled-store";

afterEach(() => setDisabledAdapterTypes(hiddenAdapterTypes(undefined)));

describe("removed providers", () => {
  it("are hidden before the server's adapter list arrives", () => {
    expect(isAdapterTypeHidden("claude_local")).toBe(true);
    expect(isAdapterTypeHidden("opencode_local")).toBe(false);
    expect(hiddenAdapterTypes(undefined).has("codex_local")).toBe(true);
  });

  it("stay hidden unless the server still offers one through a plugin", () => {
    const hidden = hiddenAdapterTypes([
      { type: "claude_local", disabled: false },
      { type: "http", disabled: true },
    ]);
    expect(hidden.has("claude_local")).toBe(false);
    expect(hidden.has("codex_local")).toBe(true);
    expect(hidden.has("http")).toBe(true);
  });
});
