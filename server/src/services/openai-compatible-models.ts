import type { AdapterModel } from "@paperclipai/adapter-utils";
import { unprocessable } from "../errors.js";

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_MODELS = 500;
const TIMEOUT_MS = 15_000;

const failure = (message: string) =>
  unprocessable(message, { code: "ai_connection_model_discovery_failed" });

/** Stops reading once an endpoint sends more than a model list should need. */
async function readBounded(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw failure("The endpoint's model list is too large. Type the model ID instead.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * The models an OpenAI-compatible endpoint serves (`GET {baseUrl}/models`).
 * Errors never include the key or anything the endpoint sent back, and
 * redirects are refused so the key only ever reaches the configured address.
 */
export async function listOpenAiCompatibleModels(
  input: { baseUrl: string; apiKey: string | null },
  request: typeof fetch = fetch,
): Promise<AdapterModel[]> {
  let response: Response;
  let body: string;
  try {
    response = await request(`${input.baseUrl.replace(/\/+$/, "")}/models`, {
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: input.apiKey ? { authorization: `Bearer ${input.apiKey}` } : {},
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw failure(`The endpoint answered ${response.status} to the model list request. Check the base URL and API key, or type the model ID.`);
    }
    body = await readBounded(response);
  } catch (error) {
    if (error instanceof Error && "status" in error) throw error;
    throw failure("Could not reach the endpoint's model list. Check the base URL, or type the model ID.");
  }
  let data: unknown;
  try {
    data = (JSON.parse(body) as { data?: unknown } | null)?.data;
  } catch {
    data = undefined;
  }
  if (!Array.isArray(data)) throw failure("The endpoint did not return an OpenAI-compatible model list. Type the model ID instead.");
  const ids = new Set<string>();
  for (const entry of data) {
    const id = (entry as { id?: unknown } | null)?.id;
    if (typeof id === "string" && id.trim() && id.length <= 256) ids.add(id.trim());
  }
  return [...ids]
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .slice(0, MAX_MODELS)
    .map((id) => ({ id, label: id }));
}
