import http from "http";
import { AddressInfo } from "net";
import { randomUUID } from "crypto";

/**
 * Stands in for the Cloudinary upload API on localhost. It stores the exact
 * bytes it receives and serves them back, so a test can look at what would
 * have left our server.
 */
export class FakeCloudinary {
  received: Buffer[] = [];
  deleted: string[] = [];
  fail = false;
  private files = new Map<string, Buffer>();
  private server: http.Server | null = null;
  private origin = "";

  async start(port = 0): Promise<string> {
    this.server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        if (req.method === "GET") {
          const file = this.files.get(req.url ?? "");
          if (!file) return void res.writeHead(404).end();
          return void res.writeHead(200, { "content-type": "image/jpeg" }).end(file);
        }
        res.setHeader("content-type", "application/json");
        if (this.fail) return void res.writeHead(500).end(JSON.stringify({ error: { message: "fake failure" } }));
        const body = Buffer.concat(chunks);
        if (req.url?.endsWith("/destroy")) {
          this.deleted.push(body.toString());
          return void res.end(JSON.stringify({ result: "ok" }));
        }
        const file = filePart(body, req.headers["content-type"] ?? "");
        this.received.push(file);
        const path = `/image/${randomUUID()}.jpg`;
        this.files.set(path, file);
        res.end(JSON.stringify({ secure_url: this.origin + path, public_id: path.slice(1), bytes: file.length }));
      });
    });
    await new Promise<void>((r) => this.server!.listen(port, "127.0.0.1", r));
    this.origin = `http://127.0.0.1:${(this.server!.address() as AddressInfo).port}`;
    return this.origin;
  }

  async stop() {
    this.server?.closeAllConnections();
    await new Promise((r) => (this.server ? this.server.close(r) : r(null)));
  }
}

/** The bytes of the first part that has a filename. */
function filePart(body: Buffer, contentType: string): Buffer {
  const boundary = Buffer.from("--" + (contentType.match(/boundary=(.+)$/)?.[1] ?? ""));
  let at = body.indexOf(boundary);
  while (at !== -1) {
    const next = body.indexOf(boundary, at + boundary.length);
    if (next === -1) break;
    const part = body.subarray(at + boundary.length + 2, next - 2);
    const headerEnd = part.indexOf("\r\n\r\n");
    if (part.subarray(0, headerEnd).toString().includes("filename=")) return part.subarray(headerEnd + 4);
    at = next;
  }
  return Buffer.alloc(0);
}
