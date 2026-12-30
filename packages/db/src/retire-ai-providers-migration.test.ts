import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { RETIRED_ADAPTER_TYPES } from "@paperclipai/shared";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { getEmbeddedPostgresTestSupport, startEmbeddedPostgresTestDatabase } from "./test-embedded-postgres.js";

const support = await getEmbeddedPostgresTestSupport();
const migrationFile = "0499_retire_ai_providers.sql";

(support.supported ? describe : describe.skip)("removed AI provider migration", () => {
  it("moves agents to OpenAI Compatible, paused and without provider settings", async () => {
    const database = await startEmbeddedPostgresTestDatabase("retire-ai-providers-");
    const sql = postgres(database.connectionString, { max: 1, onnotice: () => {} });
    try {
      const [company] = await sql`INSERT INTO companies (name, issue_prefix) VALUES ('Retire', 'RT1') RETURNING id`;
      const add = async (name: string, adapterType: string, extra: { status?: string; state?: string; holds?: string[] } = {}) => {
        const id = randomUUID();
        await sql`INSERT INTO agents (id, company_id, name, adapter_type, status, lifecycle_state, lifecycle_holds, pause_reason, adapter_config, runtime_config)
          VALUES (${id}, ${company!.id}, ${name}, ${adapterType}, ${extra.status ?? "idle"}, ${extra.state ?? "ready"},
            ${sql.json(extra.holds ?? [])}, ${extra.holds?.[0] ?? null},
            ${sql.json({ model: "claude-x", command: "claude", cwd: "/work", instructionsFilePath: "/work/AGENTS.md", env: { ANTHROPIC_API_KEY: "a", OPENAI_BASE_URL: "b", GH_TOKEN: "keep" } })},
            ${sql.json({ aiConnection: { provider: "anthropic" }, modelProfiles: { cheap: {} }, heartbeat: { enabled: true } })})`;
        return id;
      };
      const ids = {
        claude: await add("Claude", "claude_local"),
        manual: await add("Manual", "codex_local", { status: "paused", state: "paused", holds: ["manual"] }),
        gone: await add("Gone", "codex_local", { status: "terminated", state: "terminated" }),
        pending: await add("Pending", "cursor", { status: "pending_approval", state: "pending_approval" }),
        process: await add("Process", "process"),
        compatible: await add("Compatible", "opencode_local"),
      };
      await sql.unsafe(await readFile(new URL(`./migrations/${migrationFile}`, import.meta.url), "utf8"));
      const row = async (id: string) => (await sql`SELECT * FROM agents WHERE id = ${id}`)[0]!;

      expect(await row(ids.claude)).toMatchObject({
        adapter_type: "opencode_local", status: "paused", lifecycle_state: "paused", lifecycle_holds: ["system"], pause_reason: "system",
        adapter_config: { cwd: "/work", instructionsFilePath: "/work/AGENTS.md", env: { GH_TOKEN: "keep" } },
        runtime_config: { heartbeat: { enabled: true } },
        metadata: { retiredAdapterType: "claude_local" },
      });
      expect(await row(ids.claude)).toHaveProperty("paused_at", expect.any(Date));
      expect(await row(ids.manual)).toMatchObject({ adapter_type: "opencode_local", lifecycle_holds: ["manual", "system"], pause_reason: "manual" });
      expect(await row(ids.gone)).toMatchObject({ adapter_type: "opencode_local", status: "terminated", lifecycle_holds: [] });
      expect(await row(ids.pending)).toMatchObject({ adapter_type: "opencode_local", status: "pending_approval", lifecycle_holds: [] });
      for (const id of [ids.process, ids.compatible]) {
        expect(await row(id)).toMatchObject({ status: "idle", adapter_config: { model: "claude-x" }, metadata: null });
      }
      // The SQL lists the same types as the shared constant.
      const source = await readFile(new URL(`./migrations/${migrationFile}`, import.meta.url), "utf8");
      for (const type of RETIRED_ADAPTER_TYPES) expect(source).toContain(`'${type}'`);
    } finally {
      await sql.end();
      await database.cleanup();
    }
  }, 120_000);
});
