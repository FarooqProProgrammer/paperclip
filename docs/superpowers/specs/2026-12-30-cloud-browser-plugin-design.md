# Cloud Browser plugin

## What and why

A browser that runs inside Paperclip, like the cloud browser in ChatGPT. The
board user watches and drives it from a Paperclip page; agents drive the same
browser with tools. Approved by the owner on 2026-12-30, to be built after the
provider removal.

## Approaches

- **Chromium on the Paperclip server (chosen).** No outside account or cost;
  uses server memory.
- External cloud-browser service. No server load, but browsing data leaves the
  instance and needs a paid account.

## Design

- Bundled plugin `packages/plugins/plugin-cloud-browser`, id
  `paperclip.cloud-browser`, installed by default on self-hosted instances.
- One Chromium process; one isolated browser context (cookies, storage, page)
  per company. Closed after 15 idle minutes.
- Page and sidebar entry: address bar, back, forward, reload, live screenshot
  (refreshed every second), click and type into it.
- Agent tools: open a URL, read the page text, click, type, press a key.
- All browser traffic goes through a proxy inside the worker that resolves each
  host itself and refuses loopback, private, link-local, carrier-grade NAT,
  multicast and metadata addresses, then connects to the address it checked.
  WebRTC cannot bypass the proxy.
- Only `http` and `https` addresses can be opened.
- Chromium comes from the server: Playwright's installed browser, else a system
  browser at a fixed path. No setting can point at another program. When there
  is none, the page says so.

## Non-goals

Downloads, uploads, tabs, saved logins across restarts, remote desktop.
