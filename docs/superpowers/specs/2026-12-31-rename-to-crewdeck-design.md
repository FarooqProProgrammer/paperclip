# Rename Paperclip to Crewdeck

The owner chose a complete rename with the name Crewdeck.

## Stages (each one is checked and committed on its own)

1. **Visible names.** The capitalised word "Paperclip" in UI, server and CLI
   strings, page titles and the README.
2. **Package names.** `@paperclipai/*` to `@crewdeck/*`.
3. **Settings and stored names.** `PAPERCLIP_*`, the data folder, API headers,
   config files and database names, with a way to move an existing install.
4. **Folders and code identifiers**, including the agent runner. Done after the
   old-provider removal, which deletes much of that code.

## Never renamed

- The `Paperclip` / `PaperclipIcon` icon from `lucide-react`.
- The copyright notice in `LICENSE`.
- Real addresses the owner does not control (`paperclip.ing`, `paperclip.app`,
  `github.com/paperclipai/*`, `ghcr.io/paperclipai/*`).
- Existing database migration files.

## Plan and tasks (stage 1)

- [ ] Replace the standalone word "Paperclip" inside string literals, template
      text and JSX text of `ui/src`, `server/src`, `cli/src`, found with the
      TypeScript parser so identifiers and imports are untouched.
- [ ] Update `ui/index.html`, the web manifest and `README.md`.
- [ ] Type check `server`, `ui`, `cli`; run affected tests; commit and push.
