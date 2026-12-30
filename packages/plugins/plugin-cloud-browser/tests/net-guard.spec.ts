import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { isPublicAddress, startGuardProxy } from "../src/net-guard.js";

const open: Array<() => Promise<unknown> | void> = [];
afterEach(async () => { for (const close of open.splice(0)) await close(); });

function through(proxy: string, target: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(proxy);
    http.get({ host: hostname, port, path: target, headers: { host: new URL(target).host } }, (response) => {
      response.resume();
      resolve(response.statusCode!);
    }).on("error", reject);
  });
}

function connect(proxy: string, authority: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(proxy);
    const request = http.request({ host: hostname, port, method: "CONNECT", path: authority });
    request.on("connect", (response, socket) => { socket.destroy(); resolve(response.statusCode!); });
    request.on("error", reject);
    request.end();
  });
}

describe("network guard", () => {
  it("allows only public addresses", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1",
      "::1", "::", "fe80::1", "fc00::1", "fd00:ec2::254", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "not-an-ip"]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    for (const address of ["8.8.8.8", "93.184.216.34", "2606:4700:4700::1111"]) expect(isPublicAddress(address), address).toBe(true);
  });

  it("refuses literal and resolved private targets, for HTTP and CONNECT", async () => {
    let hits = 0;
    const server = http.createServer((_, response) => { hits += 1; response.end("secret"); });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    open.push(() => { server.close(); });
    const port = (server.address() as { port: number }).port;
    const proxy = await startGuardProxy({ lookup: async (host) => host === "mixed.test" ? ["8.8.8.8", "127.0.0.1"] : ["127.0.0.1"] });
    open.push(proxy.close);
    for (const target of [`http://127.0.0.1:${port}/`, `http://public.test:${port}/`, `http://mixed.test:${port}/`, `http://[::1]:${port}/`]) {
      expect(await through(proxy.url, target), target).toBe(403);
    }
    expect(await connect(proxy.url, `public.test:${port}`)).toBe(403);
    expect(hits).toBe(0);
  });
});
