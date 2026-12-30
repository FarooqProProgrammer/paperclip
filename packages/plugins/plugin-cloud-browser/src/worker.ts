import { definePlugin, runWorker, type PluginContext, type ToolResult } from "@paperclipai/plugin-sdk";
import { createBrowserSessions, type BrowserInput, type BrowserSessions } from "./sessions.js";
import { TOOLS } from "./tools.js";

const string = (value: unknown) => (typeof value === "string" ? value : "");
const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

function readInput(params: Record<string, unknown>): BrowserInput {
  switch (params.type) {
    case "click": return { type: "click", x: number(params.x), y: number(params.y) };
    case "type": return { type: "type", text: string(params.text) };
    case "key": return { type: "key", key: string(params.key) };
    case "scroll": return { type: "scroll", deltaY: number(params.deltaY) };
    case "back": case "forward": case "reload": return { type: params.type };
    default: throw new Error("Unknown browser input");
  }
}

export function registerCloudBrowser(ctx: PluginContext, sessions: BrowserSessions): void {
  // The company comes from the host's authorization, never from the parameters.
  const action = (key: string, run: (companyId: string, params: Record<string, unknown>) => Promise<unknown>) =>
    ctx.actions.register(key, async (params, context) => {
      if (!context.companyId) throw new Error("A company is required");
      return run(context.companyId, params);
    });
  action("navigate", (companyId, params) => sessions.navigate(companyId, string(params.url)));
  action("input", (companyId, params) => sessions.input(companyId, readInput(params)));
  action("screenshot", (companyId) => sessions.screenshot(companyId));

  const runners: Record<string, (companyId: string, params: Record<string, unknown>) => Promise<unknown>> = {
    browser_open: (companyId, params) => sessions.navigate(companyId, string(params.url)),
    browser_read: (companyId) => sessions.read(companyId),
    browser_click: (companyId, params) => sessions.input(companyId, { type: "clickText", text: string(params.text) }),
    browser_type: (companyId, params) => sessions.input(companyId, { type: "type", text: string(params.text) }),
    browser_key: (companyId, params) => sessions.input(companyId, { type: "key", key: string(params.key) }),
  };
  for (const { name, ...declaration } of TOOLS) {
    ctx.tools.register(name, declaration, async (params, run): Promise<ToolResult> => {
      try {
        const result = await runners[name]!(run.companyId, (params ?? {}) as Record<string, unknown>);
        return { content: JSON.stringify(result), data: result };
      } catch (error) {
        return { error: error instanceof Error ? error.message : "The browser failed" };
      }
    });
  }
}

let sessions: BrowserSessions | undefined;

const plugin = definePlugin({
  async setup(ctx) {
    sessions = createBrowserSessions();
    registerCloudBrowser(ctx, sessions);
  },
  async onHealth() {
    return { status: "ok", message: "ready" };
  },
  async onShutdown() {
    await sessions?.shutdown();
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
