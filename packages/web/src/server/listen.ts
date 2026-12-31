import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

import type { CheckoutServer } from "./app.ts";
import { isAllowedHost } from "./hosts.ts";
import { failure, type HttpResult, type RequestHeaders } from "./http.ts";

/** Stripe's largest events are far below this. */
const MAX_BODY_BYTES = 1_000_000;

export async function listen(
  app: CheckoutServer,
  port: number,
  host = "127.0.0.1",
  /** `webhooksOnly` is for a tunnel or proxy: the port answers the signed webhook routes and nothing else. */
  { webhooksOnly = false }: { webhooksOnly?: boolean } = {},
): Promise<{ server: Server; port: number }> {
  let bound = port;
  const server = createServer((request, response) => {
    void serve(app, bound, webhooksOnly, request, response);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  bound = (server.address() as AddressInfo).port;
  return { server, port: bound };
}

async function serve(
  app: CheckoutServer,
  port: number,
  webhooksOnly: boolean,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  let body: string | null;
  try {
    body = await readBody(request);
  } catch {
    response.destroy();
    return;
  }
  const result = await answer(app, port, webhooksOnly, request, body);
  response.writeHead(result.status, {
    "cache-control": "no-store",
    ...result.headers,
  });
  response.end(result.body);
}

/** Null when the body is too large; it is still read to its end, so the caller gets an answer. */
async function readBody(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk as Buffer);
  }
  return size > MAX_BODY_BYTES ? null : Buffer.concat(chunks).toString("utf8");
}

async function answer(
  app: CheckoutServer,
  port: number,
  webhooksOnly: boolean,
  request: IncomingMessage,
  body: string | null,
): Promise<HttpResult> {
  const headers = headersOf(request);
  const url = parseTarget(request.url ?? "/");
  const isWebhook = url?.pathname.startsWith("/v1/webhooks/") ?? false;
  if (webhooksOnly && !isWebhook)
    return failure(404, "developer-error", "this port takes webhooks only");
  // A DNS-rebound page arrives under its own host name; webhooks are signed and may come through a tunnel.
  if (!isWebhook && !isAllowedHost(headers.host, app.publicUrl, port)) {
    return failure(
      421,
      "developer-error",
      "the Host header does not name this server",
    );
  }
  if (!url)
    return failure(400, "developer-error", "the request target is not a URL");
  if (body === null)
    return failure(413, "developer-error", "the request body is too large");
  return app.handle(request.method ?? "GET", url, headers, body);
}

function headersOf(request: IncomingMessage): RequestHeaders {
  const headers: RequestHeaders = {};
  for (const [key, value] of Object.entries(request.headers)) {
    headers[key] = Array.isArray(value) ? value.join(",") : value;
  }
  return headers;
}

/** Null for a target such as `//`, which `new URL` throws on. */
function parseTarget(target: string): URL | null {
  const base = "http://localhost";
  return URL.canParse(target, base) ? new URL(target, base) : null;
}
