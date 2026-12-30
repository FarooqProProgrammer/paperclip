import { existsSync } from "node:fs";
import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestHarness } from "@paperclipai/plugin-sdk/testing";
import manifest from "../src/manifest.js";
import { createBrowserSessions, normalizeUrl } from "../src/sessions.js";
import { registerCloudBrowser } from "../src/worker.js";

const executablePath = process.env.PAPERCLIP_TEST_CHROMIUM ?? "/opt/pw-browsers/chromium";

it("accepts only web addresses", () => {
  expect(normalizeUrl("example.com")).toBe("https://example.com/");
  expect(normalizeUrl("localhost:3000")).toBe("https://localhost:3000/");
  for (const address of ["file:///etc/passwd", "javascript:alert(1)", "chrome://version", "data:text/html,x"]) {
    expect(() => normalizeUrl(address), address).toThrow();
  }
});

describe.skipIf(!existsSync(executablePath))("cloud browser", () => {
  let server: http.Server;
  let port: number;
  // "site.test" stands in for a public site; everything else keeps the real rule.
  const sessions = createBrowserSessions({
    executablePath,
    guard: { lookup: async () => ["127.0.0.2"], isAllowed: (address) => address === "127.0.0.2" },
  });

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      if (request.url === "/away") { response.writeHead(302, { location: `http://127.0.0.1:${port}/` }); response.end(); return; }
      response.setHeader("content-type", "text/html");
      response.end(`<title>Test site</title><input autofocus><button onclick="document.body.append('clicked ' + document.querySelector('input').value)">Press me</button><p>cookie:<script>document.write(document.cookie); document.cookie = 'seen=1'</script></p>`);
    });
    await new Promise<void>((done) => server.listen(0, "0.0.0.0", done));
    port = (server.address() as { port: number }).port;
  });
  afterAll(async () => { await sessions.shutdown(); server.close(); });

  it("lets agents open, type, click and read, and keeps companies apart", async () => {
    const harness = createTestHarness({ manifest });
    registerCloudBrowser(harness.ctx, sessions);
    const run = { companyId: "company-a" };
    const url = `http://site.test:${port}/`;
    expect(await harness.executeTool("browser_open", { url }, run)).toMatchObject({ data: { title: "Test site" } });
    await harness.executeTool("browser_type", { text: "hello" }, run);
    await harness.executeTool("browser_click", { text: "Press me" }, run);
    expect(await harness.executeTool("browser_read", {}, run)).toMatchObject({ data: { text: expect.stringContaining("clicked hello") } });

    await harness.executeTool("browser_open", { url }, run);
    expect((await sessions.read("company-a")).text).toContain("cookie:seen=1");
    await sessions.navigate("company-b", `${url}b`);
    expect((await sessions.read("company-b")).text).not.toContain("seen=1");

    const shot = await harness.performAction<{ image: string; url: string }>("screenshot", { companyId: "company-b" }, { companyId: "company-a" });
    expect(shot.image.length).toBeGreaterThan(1000);
    expect((await sessions.read("company-a")).url).toBe(shot.url);
  }, 60_000);

  it("does not reach loopback, directly or through a redirect", async () => {
    await sessions.navigate("company-c", `http://127.0.0.1:${port}/`);
    expect((await sessions.read("company-c")).text).toContain("blocks this address");
    await sessions.navigate("company-c", `http://site.test:${port}/away`);
    expect((await sessions.read("company-c")).text).toContain("blocks this address");
  }, 60_000);
});
