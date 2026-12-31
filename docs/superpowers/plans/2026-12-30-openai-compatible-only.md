# OpenAI Compatible Only Implementation Plan

> **For agentic workers:** execute task by task (superpowers:executing-plans).

**Goal:** OpenCode over OpenAI-compatible endpoints is the only AI engine, and the UI offers color palettes.

**Architecture:** Reuse the existing `gateway`/`local` + `chat` AI connection routing and the `opencode_local` adapter. Add server-side `/models` discovery, then narrow the offered adapters, migrate agents, and delete dead code. Palettes are CSS token overrides selected by a `data-palette` attribute.

**Spec:** docs/superpowers/specs/2026-12-30-openai-compatible-only-design.md

## Global Constraints

- Stored adapter type stays `opencode_local`; label is "OpenAI Compatible".
- `process` and `http` adapters stay.
- API keys never appear in config, logs, errors or responses.
- Company-scoped access on every route; mutations activity-logged.
- UI colors come only from tokens (DESIGN.md).
- All bundled plugins keep building and passing tests; plugin SDK public types stay.

## Review Focus

- Endpoint returns non-JSON, 404 or a huge list: show a clear error or a capped list, allow a typed model ID.
- Endpoint redirects: refused, so the key is never sent elsewhere.
- Another company's or an unshared connection ID: refused.
- Unknown or unavailable stored palette: fall back to default.
- Migrated agent without a model: paused, not failing runs.

---

### Task 1: Color palettes
**Files:** Create `ui/src/lib/palettes.ts`, `ui/src/palettes.css`; modify `ui/src/context/ThemeContext.tsx`, `ui/index.html`, `ui/src/main.tsx` or `index.css`, `ui/src/pages/ProfileSettings.tsx`; test `ui/src/context/ThemeContext.test.tsx`.
**Produces:** `PALETTES: readonly {id,label}[]`; `useTheme().palette`, `setPalette(id)`; storage key `paperclip.palette`.
- [x] Failing tests: default palette is `neutral`; `setPalette("ocean")` sets `data-palette` and persists; a stored unknown value falls back to `neutral`.
- [x] Implement; run tests, token gates, and look at it in a browser in light and dark.
- [x] Commit.

### Task 2: Endpoint model discovery (server)
**Files:** Create `server/src/services/openai-compatible-models.ts` + test; modify `server/src/routes/ai-connections.ts`, `server/src/routes/openapi.ts`, `ai-connections.ts` service.
**Produces:** `listOpenAiCompatibleModels(input: {baseUrl: string; apiKey: string | null}, fetchImpl?): Promise<AdapterModel[]>`; `GET /companies/:companyId/ai-connections/:connectionId/models`.
- [x] Failing tests: reads `data[].id`, dedupes, sorts, caps at 200; sends bearer only when a key exists; `redirect: "error"`; non-OK and bad JSON raise 422 without the key in the message; route refuses inaccessible connections.
- [x] Implement; run tests; commit.

### Task 3: Model picker uses discovery (UI)
**Files:** `ui/src/api/ai-connections.ts`, `ui/src/components/ai-connections/useConnectionModels.ts`, connection setup form.
- [x] Failing test: a chat gateway connection's models come from the endpoint, with refresh; typed ID still allowed.
- [x] Implement; run tests; commit.

### Task 4: Offer only OpenAI Compatible
**Files:** `packages/shared/src/constants.ts`, `ai-connections.ts`; `server/src/adapters/registry.ts`, `builtin-adapter-types.ts`; `ui/src/adapters/*registry*`; onboarding and hiring defaults.
**Produces:** offered adapter types = `process`, `http`, `opencode_local`.
Also `packages/plugins/plugin-llm-wiki/src/manifest.ts` (managed agent on `opencode_local`) and the
Kubernetes sandbox egress list, which must admit the configured endpoint's host.
- [x] Failing test: adapter list equals those three; creating a `claude_local` agent is rejected.
- [x] Implement, update affected tests; commit.
- [ ] Run `pnpm verify`; admit the endpoint host in the Kubernetes egress list.

### Task 5: Migrate existing agents
**Files:** new migration in `packages/db/src/migrations/` (via drizzle custom migration) + test.
- [x] Failing test: an agent on a removed type becomes `opencode_local`, status `paused` with a reason, model and provider credentials cleared, tasks untouched; `terminated` agents stay terminated; `process`/`http`/`opencode_local` unchanged.
- [x] Implement; run tests; commit.

### Task 6: Delete dead provider code
**Files:** `packages/adapters/*` except `opencode-local`; `packages/paperclip-runner`; provider login, subscription, quota, billing-import and image-generation code; docs.
- [ ] One provider per commit, typecheck and tests after each.
  Retired type strings stay in `packages/shared` so old runs stay readable and the policy keeps refusing them.
  Order: Hermes, OpenClaw, Cursor Cloud, Pi, Kimi, Gemini, Cursor, Grok, ACPX/Runner, Claude, Codex.
