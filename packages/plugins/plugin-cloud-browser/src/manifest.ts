import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";
import { TOOLS } from "./tools.js";

const manifest: PaperclipPluginManifestV1 = {
  id: "paperclip.cloud-browser",
  apiVersion: 1,
  version: "0.1.0",
  displayName: "Cloud Browser",
  description: "A browser inside Paperclip that you and your agents use together.",
  author: "Paperclip",
  categories: ["automation", "ui"],
  capabilities: ["ui.page.register", "ui.sidebar.register", "agent.tools.register"],
  entrypoints: { worker: "./dist/worker.js", ui: "./dist/ui" },
  tools: TOOLS,
  ui: {
    slots: [
      { type: "sidebar", id: "cloud-browser-sidebar", displayName: "Browser", exportName: "SidebarLink", order: 40 },
      { type: "page", id: "cloud-browser-page", displayName: "Browser", exportName: "BrowserPage", routePath: "browser" },
    ],
  },
};

export default manifest;
