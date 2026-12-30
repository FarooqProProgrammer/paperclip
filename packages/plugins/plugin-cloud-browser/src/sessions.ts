import { existsSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { startGuardProxy, type GuardOptions } from "./net-guard.js";

export const VIEWPORT = { width: 1280, height: 800 };
const IDLE_MS = 15 * 60_000;
const MAX_SESSIONS = 8;
const TEXT_LIMIT = 20_000;
// A fixed list on purpose: a configurable path would let settings run any program.
const SYSTEM_BROWSERS = [
  "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

export class BrowserUnavailableError extends Error {
  constructor() {
    super("No Chromium found on the Paperclip server. Install it with: npx playwright install chromium");
  }
}

function findChromium(): string {
  let bundled = "";
  try { bundled = chromium.executablePath(); } catch { /* not installed */ }
  const found = [bundled, ...SYSTEM_BROWSERS].find((path) => path && existsSync(path));
  if (!found) throw new BrowserUnavailableError();
  return found;
}

export function normalizeUrl(input: string): string {
  const text = input.trim();
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d/.test(text) ? text : `https://${text}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http and https addresses can be opened.");
  return url.href;
}

export type BrowserInput =
  | { type: "click"; x: number; y: number }
  | { type: "clickText"; text: string }
  | { type: "type"; text: string }
  | { type: "key"; key: string }
  | { type: "scroll"; deltaY: number }
  | { type: "back" | "forward" | "reload" };

interface Session { context: BrowserContext; page: Page; timer?: NodeJS.Timeout; used: number }

/** One isolated browser context per company, sharing one guarded Chromium. */
export function createBrowserSessions(options: { executablePath?: string; guard?: GuardOptions; idleMs?: number } = {}) {
  let launched: Promise<{ browser: Browser; closeProxy(): Promise<void> }> | undefined;
  const sessions = new Map<string, Promise<Session>>();
  let clock = 0;

  function launch() {
    launched ??= (async () => {
      const executablePath = options.executablePath ?? findChromium();
      const proxy = await startGuardProxy(options.guard);
      const browser = await chromium.launch({
        executablePath,
        proxy: { server: proxy.url, bypass: "<-loopback>" },
        args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
      });
      browser.on("disconnected", () => { launched = undefined; sessions.clear(); void proxy.close(); });
      return { browser, closeProxy: proxy.close };
    })();
    launched.catch(() => { launched = undefined; });
    return launched;
  }

  async function close(companyId: string): Promise<void> {
    const pending = sessions.get(companyId);
    sessions.delete(companyId);
    const session = await pending?.catch(() => undefined);
    if (!session) return;
    clearTimeout(session.timer);
    await session.context.close().catch(() => undefined);
  }

  async function open(companyId: string): Promise<Session> {
    const { browser } = await launch();
    const context = await browser.newContext({ viewport: VIEWPORT, acceptDownloads: false, serviceWorkers: "block" });
    const session: Session = { context, page: await context.newPage(), used: 0 };
    // A link that opens a new window takes over the one visible page.
    context.on("page", (page) => { session.page = page; });
    return session;
  }

  async function get(companyId: string): Promise<Session> {
    if (!companyId) throw new Error("A company is required");
    let pending = sessions.get(companyId);
    if (!pending) {
      if (sessions.size >= MAX_SESSIONS) await close([...sessions.keys()][0]!);
      pending = open(companyId);
      sessions.set(companyId, pending);
      pending.catch(() => sessions.delete(companyId));
    }
    const session = await pending;
    session.used = ++clock;
    clearTimeout(session.timer);
    session.timer = setTimeout(() => void close(companyId), options.idleMs ?? IDLE_MS);
    session.timer.unref();
    if (session.page.isClosed()) session.page = session.context.pages().at(-1) ?? await session.context.newPage();
    return session;
  }

  async function state(page: Page) {
    return { url: page.url(), title: await page.title().catch(() => "") };
  }

  const settle = (page: Page) => page.waitForLoadState("domcontentloaded", { timeout: 5_000 }).catch(() => undefined);

  return {
    async navigate(companyId: string, address: string) {
      const { page } = await get(companyId);
      await page.goto(normalizeUrl(address), { waitUntil: "domcontentloaded", timeout: 30_000 });
      return state(page);
    },
    async input(companyId: string, input: BrowserInput) {
      const session = await get(companyId);
      const { page } = session;
      if (input.type === "click") await page.mouse.click(input.x, input.y);
      else if (input.type === "clickText") await page.getByText(input.text).first().click({ timeout: 5_000 });
      else if (input.type === "type") await page.keyboard.type(input.text);
      else if (input.type === "key") await page.keyboard.press(input.key);
      else if (input.type === "scroll") await page.mouse.wheel(0, input.deltaY);
      else if (input.type === "back") await page.goBack({ timeout: 10_000 }).catch(() => null);
      else if (input.type === "forward") await page.goForward({ timeout: 10_000 }).catch(() => null);
      else await page.reload({ timeout: 30_000 });
      await settle(session.page);
      return state(session.page);
    },
    async screenshot(companyId: string) {
      const { page } = await get(companyId);
      const image = await page.screenshot({ type: "jpeg", quality: 60, timeout: 10_000 });
      return { ...(await state(page)), image: image.toString("base64") };
    },
    async read(companyId: string) {
      const { page } = await get(companyId);
      const text = await page.locator("body").innerText({ timeout: 10_000 });
      return { ...(await state(page)), text: text.slice(0, TEXT_LIMIT), truncated: text.length > TEXT_LIMIT };
    },
    close,
    async shutdown() {
      for (const companyId of [...sessions.keys()]) await close(companyId);
      const current = await launched?.catch(() => undefined);
      await current?.browser.close();
      await current?.closeProxy().catch(() => undefined);
    },
  };
}

export type BrowserSessions = ReturnType<typeof createBrowserSessions>;
