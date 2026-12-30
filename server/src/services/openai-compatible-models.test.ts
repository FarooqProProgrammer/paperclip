import { describe, expect, it, vi } from "vitest";
import { listOpenAiCompatibleModels } from "./openai-compatible-models.js";

const baseUrl = "https://llm.example.com/v1/";
const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));

describe("listOpenAiCompatibleModels", () => {
  it("reads, dedupes and sorts the endpoint's model ids", async () => {
    const request = reply({ data: [{ id: "qwen-2" }, { id: "llama-10" }, { id: "llama-2" }, { id: "qwen-2" }, { id: "" }, {}] });
    await expect(listOpenAiCompatibleModels({ baseUrl, apiKey: "sk-test" }, request)).resolves.toEqual([
      { id: "llama-2", label: "llama-2" },
      { id: "llama-10", label: "llama-10" },
      { id: "qwen-2", label: "qwen-2" },
    ]);
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("https://llm.example.com/v1/models");
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer sk-test");
  });

  it("sends no authorization header without a key", async () => {
    const request = reply({ data: [] });
    await listOpenAiCompatibleModels({ baseUrl, apiKey: null }, request);
    expect(new Headers(request.mock.calls[0]![1]?.headers).has("authorization")).toBe(false);
  });

  it("caps a huge catalog at 500 models", async () => {
    const data = Array.from({ length: 900 }, (_, index) => ({ id: `m-${index}` }));
    await expect(listOpenAiCompatibleModels({ baseUrl, apiKey: null }, reply({ data }))).resolves.toHaveLength(500);
  });

  it.each([
    ["an error status", reply({ error: "bad key sk-secret" }, 401)],
    ["a non-JSON body", reply("<html>sk-secret</html>")],
    ["an unexpected shape", reply({ models: [] })],
    ["an oversized body", reply("x".repeat(3 * 1024 * 1024))],
    ["a network failure", vi.fn<typeof fetch>(async () => { throw new Error("redirect sk-secret"); })],
  ])("fails on %s without echoing the key or the response", async (_name, request) => {
    const error = await listOpenAiCompatibleModels({ baseUrl, apiKey: "sk-secret" }, request).catch((reason: unknown) => reason);
    expect(error).toMatchObject({ status: 422 });
    expect(JSON.stringify([(error as Error).message, (error as { details?: unknown }).details])).not.toContain("sk-secret");
  });
});
