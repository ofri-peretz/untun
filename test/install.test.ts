import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { installLinux } from "../src/cloudflared/install.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

it("rejects and removes the partial file when the connection resets mid-body", async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "content-length": "1000" });
    res.write("partial");
    setTimeout(() => res.socket?.destroy(), 20);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  vi.spyOn(https, "get").mockImplementation(((_url: unknown, cb: unknown) =>
    http.get(`http://127.0.0.1:${port}/`, cb as never)) as never);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "untun-"));
  const to = path.join(dir, "cloudflared");
  try {
    const outcome = await Promise.race([
      installLinux(to, "latest").then(
        () => "resolved",
        () => "rejected",
      ),
      new Promise((resolve) => setTimeout(() => resolve("hung"), 2000)),
    ]);
    expect(outcome).toBe("rejected");
    expect(fs.existsSync(to)).toBe(false);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
