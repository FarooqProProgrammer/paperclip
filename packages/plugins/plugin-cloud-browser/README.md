# Cloud Browser

A browser inside Paperclip. People use it from the **Browser** page; agents use
the `browser_*` tools on the same per-company session.

It needs Chromium on the Paperclip server (`npx playwright install chromium`, or
a system `chromium`). Traffic goes through a proxy that refuses loopback,
private and link-local addresses.

Limits: Chromium runs without its own sandbox (Playwright's default), so a page
that exploits the renderer runs as the server's user. The proxy connects
directly, so servers that need an outbound HTTP proxy cannot load pages.
