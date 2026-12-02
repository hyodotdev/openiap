import "./sentry";

import { Hono, type Context } from "hono";
import { serveStatic } from "hono/bun";
import { promises as fs } from "node:fs";
import path from "node:path";

import { commerceRoutes } from "./api/commerce/routes";
import { cliRoutes } from "./api/cli/routes";
import { apiRoutes } from "./api/v1/routes";
import { sourceRateLimitMiddleware } from "./api/v1/rate-limit";
import { apiRoutesV2 } from "./api/v2/routes";
import { handleHealthRequest } from "./health";
import { handleIapKitMcpRequest, mcpRateLimitResponse } from "./mcp";
import { oauthRoutes, readOnlyGrantGuard } from "./oauth";
import { shouldReturnNotFoundForMissingStaticPath } from "./staticPaths";
import { parsePort } from "./utils/env";

const app = new Hono();
const mcpRateLimit = sourceRateLimitMiddleware({
  ip: { cost: mcpRequestCost },
  global: { cost: mcpRequestCost },
  respond: mcpRateLimitResponse,
});

function mcpRequestCost(c: Context): number {
  return c.req.method === "OPTIONS" ? 0 : 1;
}

// True when Accept lists text/html without refusing it (q=0).
function acceptsHtml(accept = ""): boolean {
  return accept.split(",").some((range) => {
    const [type, ...params] = range
      .split(";")
      .map((part) => part.trim().toLowerCase());
    return type === "text/html" && !params.some((p) => /^q=0(\.0*)?$/.test(p));
  });
}

// Production is served only over HTTPS (Fly `force_https`).
const strictTransportSecurity =
  process.env.APP_ENV === "production" ? "max-age=31536000" : null;

// Every HTML page gets this policy; a route may add a stricter one beside it.
// script-src and connect-src are left out: the SPA's inline theme script and
// its Convex, Sentry, and analytics origins have no browser-tested allowlist.
const HTML_CONTENT_SECURITY_POLICY =
  "frame-ancestors 'none'; base-uri 'self'; object-src 'none'";

app.use("*", async (c, next) => {
  await next();
  const headers = c.res.headers;
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (strictTransportSecurity) {
    headers.set("Strict-Transport-Security", strictTransportSecurity);
  }
  if (headers.get("Content-Type")?.startsWith("text/html")) {
    headers.append("Content-Security-Policy", HTML_CONTENT_SECURITY_POLICY);
  }
});

app.use("*", readOnlyGrantGuard);

// Liveness/readiness probe. No DB hit — Fly.io health checks fire
// frequently and hitting Convex from here would both mask real
// outages (a slow backend should still report "proc is alive") and
// waste quota. The response includes only public build metadata and
// explicitly disables caching so deploy monitors see the active revision.
app.get("/health", handleHealthRequest);

// Receipt validation + purchase management API.
// Mounted under both /api/v1 and /v1 for backwards compatibility with
// existing api.iapkit.com clients.
app.route("/api/v1", apiRoutes);
app.route("/v1", apiRoutes);
app.route("/api/v2", apiRoutesV2);
app.route("/v2", apiRoutesV2);

// OpenIAP Commerce Protocol: the portable REST binding and the GraphQL
// endpoint, both thin adapters over the same shared operation handlers.
app.route("/commerce/v1", commerceRoutes);
app.route("/cli/v1", cliRoutes);
app.all("/cli/v1/*", (c) =>
  c.json(
    {
      ok: false,
      error: { code: "NOT_FOUND", message: "Unknown CLI operation." },
    },
    404,
  ),
);

// OAuth discovery and token endpoints for connectors. Before static serving
// so an unknown `/.well-known` or `/oauth` path is a 404, not the SPA.
app.route("/", oauthRoutes);

// Codex / MCP plugin endpoint for IAPKit. This must sit before
// static serving so `/mcp` never falls through to the React Router SPA.
app.use("/mcp", mcpRateLimit);
// A person who opens the connector address in a browser gets the setup guide;
// MCP clients never ask for HTML.
app.get("/mcp", (c, next) =>
  acceptsHtml(c.req.header("Accept")) && !c.req.header("Authorization")
    ? c.redirect("/docs/ai-assistants#connect-claude-or-chatgpt")
    : next(),
);
app.all("/mcp", (c) => handleIapKitMcpRequest(c.req.raw));

// Never let an unknown API subroute fall through to the React Router SPA.
// Besides making API typos return the correct status, this guarantees that
// removed endpoints such as the former outbound webhook SSE stream remain
// hard 404s instead of appearing to exist because they returned index.html.
app.all("/api/v1/*", (c) => c.notFound());
app.all("/v1/*", (c) => c.notFound());
app.all("/api/v2/*", (c) => c.notFound());
app.all("/v2/*", (c) => c.notFound());
app.all("/commerce/*", (c) =>
  c.json({ error: { code: "NOT_FOUND", message: "Unknown operation" } }, 404),
);

const STATIC_ROOT = process.env.STATIC_ROOT ?? "./dist";

// Serve the built SPA (hashed assets, favicons, llms.txt, etc.).
app.use("/*", serveStatic({ root: STATIC_ROOT }));

// If a static-looking URL reaches this point, `serveStatic` already
// couldn't match it, so return 404 instead of falling through to the
// SPA shell. This covers root documents (`/llms.txt`), favicons, and
// hashed Vite assets (`/assets/index-*.js`). Falling back to
// `index.html` for a missing asset gives browsers the wrong MIME type
// and makes Sentry source-context fetches display the HTML shell as
// the suspect source.
app.get("*", async (c, next) => {
  if (shouldReturnNotFoundForMissingStaticPath(c.req.path)) {
    return c.notFound();
  }
  return next();
});

// SPA fallback: any unmatched path returns index.html so React Router
// can take over for deep links and page reloads.
//
// Cache the file contents in module scope. The compiled-in-Docker SPA
// is immutable for the lifetime of the process, so a per-request
// `fs.readFile` would just be repeated work — under SPA traffic
// (deep-link refreshes, OG-tag previews) the file is read on every
// React Router miss, which adds up.
const indexPath = path.join(STATIC_ROOT, "index.html");
let cachedIndexHtml: string | null = null;
let cachedIndexHtmlError: string | null = null;
async function loadIndexHtml(): Promise<string> {
  if (cachedIndexHtml !== null) {
    return cachedIndexHtml;
  }
  if (cachedIndexHtmlError !== null) {
    throw new Error(cachedIndexHtmlError);
  }
  try {
    const html = await fs.readFile(indexPath, "utf-8");
    cachedIndexHtml = html;
    return html;
  } catch (err) {
    // Cache the *failure* too, but keep it on a separate channel so a
    // future successful read (e.g. dev hot-reload regenerated dist/)
    // can still take over by clearing it. We only set it for the
    // missing-file case so that every request gets the same friendly
    // 500 instead of repeatedly hitting the disk.
    cachedIndexHtmlError = `index.html missing at ${indexPath} — run \`bun run build\` first.`;
    throw err;
  }
}

app.get("*", async (c) => {
  try {
    const html = await loadIndexHtml();
    return c.html(html);
  } catch {
    return c.text(cachedIndexHtmlError ?? "index.html unavailable", 500);
  }
});

// Defensive parse: reject non-numeric / out-of-range PORT values so
// Bun.serve never binds to 0 (random port, breaks Fly health checks)
// or throws on NaN. See server/utils/env.ts.
const port = parsePort(process.env.PORT, 3000);

const server = Bun.serve({
  port,
  fetch: app.fetch,
});

console.log(`IAPKit server listening on :${server.port}`);

// Fly.io sends SIGTERM before stopping a machine; SIGINT covers
// local Ctrl-C. `server.stop()` (no args) lets in-flight requests
// finish before the listener closes — essential for the verify
// endpoint, which has a multi-hundred-ms round-trip to Apple/Google.
let shuttingDown = false;
const shutdown = (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, draining connections…`);
  void server.stop();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// NOTE: intentionally NO `export default app`. When a module exports a
// default with a `fetch` handler, Bun auto-binds it to a port at module
// load — which would race the explicit `Bun.serve(...)` above and fail
// with EADDRINUSE when the compiled binary boots. Keep the explicit
// server the single source of truth for lifecycle (signals, drain,
// logging).
