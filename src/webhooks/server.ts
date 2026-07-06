/**
 * Webhook receiver (LNX-06, receiver half).
 *
 * Minimal node:http server: verifies every request against the raw body
 * before parsing, responds 401 on any verification failure, 200 on success,
 * and hands verified events to a callback. No body is ever logged.
 */
import { createServer, type Server } from "node:http";
import { verifyLinearWebhook } from "./verify.js";

export interface ReceiverOptions {
  secret: string;
  maxAgeMs?: number;
  onEvent: (event: Record<string, unknown>) => void;
  /** Max accepted body size; Linear payloads are small. */
  maxBodyBytes?: number;
}

export function createWebhookServer(opts: ReceiverOptions): Server {
  const maxBody = opts.maxBodyBytes ?? 1_000_000;
  return createServer((req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBody) {
        res.writeHead(413).end();
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (res.writableEnded) return;
      const rawBody = Buffer.concat(chunks);
      const signature = req.headers["linear-signature"];
      const result = verifyLinearWebhook({
        rawBody,
        signature: typeof signature === "string" ? signature : undefined,
        secret: opts.secret,
        maxAgeMs: opts.maxAgeMs,
      });
      if (!result.valid) {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: result.reason }));
        return;
      }
      opts.onEvent(JSON.parse(rawBody.toString()));
      res.writeHead(200).end();
    });
  });
}
