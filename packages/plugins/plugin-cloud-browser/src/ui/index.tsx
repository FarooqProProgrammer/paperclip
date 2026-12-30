import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { useHostNavigation, usePluginAction, type PluginPageProps, type PluginSidebarProps } from "@paperclipai/plugin-sdk/ui";

interface Frame { url: string; title: string; image: string }

// Colors come from the host's tokens so the page follows theme and palette.
const control: CSSProperties = {
  background: "var(--background)", color: "var(--foreground)", border: "1px solid var(--border)",
  borderRadius: "var(--radius)", padding: "0.375rem 0.625rem",
};

export function SidebarLink(_: PluginSidebarProps) {
  const navigation = useHostNavigation();
  return (
    <a {...navigation.linkProps("/browser")} style={{ display: "block", padding: "0.375rem 0.75rem", color: "inherit", textDecoration: "none" }}>
      Browser
    </a>
  );
}

export function BrowserPage(_: PluginPageProps) {
  const navigate = usePluginAction("navigate");
  const input = usePluginAction("input");
  const screenshot = usePluginAction("screenshot");
  const [frame, setFrame] = useState<Frame | null>(null);
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  // A failed action stays on screen until the next one; frame refreshes do not clear it.
  const [actionError, setActionError] = useState("");
  const editing = useRef(false);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const next = (await screenshot({})) as Frame;
      setFrame(next);
      setError("");
      if (!editing.current && !next.url.startsWith("chrome-error:")) setAddress(next.url === "about:blank" ? "" : next.url);
    } catch (failure) {
      setError((failure as { message?: string }).message ?? "The browser is unavailable");
    } finally {
      busy.current = false;
    }
  }, [screenshot]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 1000);
    return () => clearInterval(timer);
  }, [refresh]);

  const run = async (action: () => Promise<unknown>) => {
    setActionError("");
    try {
      await action();
    } catch (failure) {
      setActionError((failure as { message?: string }).message?.split("\n")[0] ?? "The browser failed");
    }
    await refresh();
  };

  const click = (event: MouseEvent<HTMLImageElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.parentElement?.focus();
    void run(() => input({
      type: "click",
      x: ((event.clientX - box.left) / box.width) * event.currentTarget.naturalWidth,
      y: ((event.clientY - box.top) / box.height) * event.currentTarget.naturalHeight,
    }));
  };

  // Keys are sent one at a time in the order they were pressed.
  const queue = useRef(Promise.resolve());
  const keyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const next = event.key.length === 1 ? { type: "type", text: event.key } : { type: "key", key: event.key };
    queue.current = queue.current.then(() => run(() => input(next)));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", padding: "1rem" }}>
      <form style={{ display: "flex", gap: "0.5rem" }} onSubmit={(event) => {
        event.preventDefault();
        editing.current = false;
        void run(() => navigate({ url: address }));
      }}>
        <button type="button" style={control} aria-label="Back" onClick={() => void run(() => input({ type: "back" }))}>←</button>
        <button type="button" style={control} aria-label="Forward" onClick={() => void run(() => input({ type: "forward" }))}>→</button>
        <button type="button" style={control} aria-label="Reload" onClick={() => void run(() => input({ type: "reload" }))}>↻</button>
        <input style={{ ...control, flex: 1 }} aria-label="Web address" placeholder="Enter a web address" value={address}
          onFocus={() => { editing.current = true; }} onBlur={() => { editing.current = false; }}
          onChange={(event) => setAddress(event.target.value)} />
        <button type="submit" style={control}>Go</button>
      </form>
      {actionError || error ? <p role="alert" style={{ color: "var(--destructive)", margin: 0 }}>{actionError || error}</p> : null}
      <div tabIndex={0} onKeyDown={keyDown} aria-label="Browser view. Click to control it, then type."
        style={{ border: "1px solid var(--border)", borderRadius: "var(--radius)", overflow: "hidden" }}
        onWheel={(event) => void run(() => input({ type: "scroll", deltaY: event.deltaY }))}>
        {frame ? <img src={`data:image/jpeg;base64,${frame.image}`} alt={frame.title || "Web page"} onClick={click} style={{ display: "block", width: "100%" }} /> : <p style={{ padding: "1rem" }}>Starting the browser…</p>}
      </div>
    </div>
  );
}
