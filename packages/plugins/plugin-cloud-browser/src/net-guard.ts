import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import net from "node:net";

const blockedV4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blockedV4.addSubnet(address, prefix, "ipv4");

// IPv6 is allowed only inside global unicast, minus ranges that wrap IPv4.
const globalV6 = new net.BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new net.BlockList();
for (const [address, prefix] of [["2001::", 32], ["2001:db8::", 32], ["2002::", 16]] as const) {
  blockedV6.addSubnet(address, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return !blockedV4.check(address, "ipv4");
  if (family === 6) return globalV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6");
  return false;
}

export interface GuardOptions {
  lookup?: (host: string) => Promise<string[]>;
  isAllowed?: (address: string) => boolean;
}

const systemLookup = async (host: string) => (await dnsLookup(host, { all: true })).map((entry) => entry.address);

/**
 * An HTTP proxy on loopback that only reaches public addresses. It resolves
 * each host itself and connects to the address it checked, so a name cannot
 * change its answer between the check and the connection.
 */
export async function startGuardProxy(options: GuardOptions = {}): Promise<{ url: string; close(): Promise<void> }> {
  const lookup = options.lookup ?? systemLookup;
  const isAllowed = options.isAllowed ?? isPublicAddress;

  async function resolve(host: string): Promise<string> {
    const name = host.replace(/^\[|\]$/g, "");
    const addresses = net.isIP(name) ? [name] : await lookup(name);
    if (!addresses.length || !addresses.every(isAllowed)) throw new Error("blocked");
    return addresses[0]!;
  }

  const sockets = new Set<net.Socket>();
  const track = (socket: net.Socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
  };

  const server = http.createServer((request, response) => {
    void (async () => {
      const target = new URL(request.url ?? "");
      if (target.protocol !== "http:") throw new Error("blocked");
      const address = await resolve(target.hostname);
      const upstream = http.request({
        host: address,
        port: target.port || 80,
        method: request.method,
        path: `${target.pathname}${target.search}`,
        headers: { ...request.headers, host: target.host },
      }, (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
      });
      upstream.on("error", () => response.destroy());
      request.pipe(upstream);
    })().catch(() => {
      response.writeHead(403, { "content-type": "text/plain" });
      response.end("Cloud Browser blocks this address.");
    });
  });
  server.on("connection", track);
  server.on("connect", (request, client: net.Socket, head) => {
    void (async () => {
      const target = new URL(`http://${request.url}`);
      const address = await resolve(target.hostname);
      const upstream = net.connect(Number(target.port || 443), address, () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        upstream.pipe(client);
        client.pipe(upstream);
      });
      track(upstream);
      client.on("close", () => upstream.destroy());
    })().catch(() => client.end("HTTP/1.1 403 Forbidden\r\n\r\n"));
  });

  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as net.AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}
