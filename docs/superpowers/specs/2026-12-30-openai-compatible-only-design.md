# OpenAI Compatible only

## Why

Run every agent through OpenAI-compatible endpoints the operator chooses,
without vendor accounts or vendor logins, with a model picked per agent.

## Goals

- One AI engine: OpenCode, shown as "OpenAI Compatible". The stored adapter
  type stays `opencode_local`, so existing OpenCode agents, sessions and
  skills keep working.
- A company can add one or more endpoints (name, base URL, API key).
- The model list comes from the endpoint's `GET /models`, with refresh. A
  model ID can also be typed by hand.
- Each agent picks its own endpoint and model.
- Agents on a removed provider are migrated to OpenAI Compatible and paused
  until a model is picked. Task history is kept.

- The board UI offers several color palettes, each in light and dark. The
  current neutral look stays the default. The choice is per browser.

## Non-goals

- No new agent engine of our own.
- The generic `process` and `http` adapters stay; they are not AI providers.

## Plugins

Every bundled plugin keeps building, installing and passing its tests. The
plugin SDK's public types are not removed, and external adapter plugins stay
supported. Bundled plugins that ask for a removed provider (LLM Wiki's managed
agent) ask for OpenAI Compatible instead.

## Removed

Claude, Codex, Cursor (local and cloud), Gemini, Grok, Hermes (local and
gateway), Kimi, OpenClaw, Pi, ACPX and `paperclip_runner` as agent choices,
with their logins, subscriptions, quota screens and vendor billing imports.
OpenAI-only image generation is removed. Other server-side AI features use a
configured endpoint.

## Approaches

1. Keep OpenCode as the only engine. Reuses tool use, sessions, skills and
   sandboxes; needs OpenCode installed where agents run. **Picked.**
2. Write an agent engine that calls the API directly. No external tool, but
   shell and file tools, sessions, context trimming and sandboxing must be
   rebuilt. Rejected: far more work and less reliable.

## Constraints

- Models must support tool calling for agents to act.
- API keys stay in the secrets store, never in config, code or logs.
- Changes stay company-scoped and mutations stay activity-logged.

## Delivery

In stages, each leaving the tree typechecking and tests passing:
color palettes, endpoint model discovery, then offering only OpenAI Compatible, then the data
migration, then deleting the dead provider code.
