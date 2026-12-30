# Cloud Browser Implementation Plan

**Goal:** A bundled plugin that gives users and agents a browser inside Paperclip.

**Spec:** docs/superpowers/specs/2026-12-30-cloud-browser-plugin-design.md

## Global Constraints

- Sessions are keyed by the company id the host supplies, never by a browser-sent value alone.
- No request reaches a non-public address.

## Review Focus

- A public name that resolves to a private address is refused.
- A redirect to `localhost` is refused.
- Another company never sees this company's page or cookies.
- No Chromium installed: a clear message, no crash.

## Tasks

- [x] 1. `src/net-guard.ts`: `isPublicAddress(ip)`, `startGuardProxy(lookup?)`; tests for each address class, redirect host and CONNECT.
- [x] 2. `src/sessions.ts`: per-company context with idle close; navigate, screenshot, input, read text; tests against a real Chromium.
- [x] 3. `src/manifest.ts`, `src/worker.ts`: data, actions and agent tools; tests with the SDK test harness.
- [x] 4. `src/ui/index.tsx`: page and sidebar entry.
- [x] 5. Register as a default bundled plugin; verify in the running app with a browser.
