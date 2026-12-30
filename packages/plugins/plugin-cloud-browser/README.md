# Cloud Browser

A browser inside Paperclip. People use it from the **Browser** page; agents use
the `browser_*` tools on the same per-company session.

It needs Chromium on the Paperclip server (`npx playwright install chromium`, or
a system `chromium`). Traffic goes through a proxy that refuses loopback,
private and link-local addresses.
