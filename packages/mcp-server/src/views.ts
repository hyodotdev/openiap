import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { ToolName } from "./operations.js";

// MCP Apps (SEP-1865): hosts such as Claude and ChatGPT render this page in a
// sandboxed iframe beside a tool result. The page talks only to the host over
// postMessage, so it never holds a key; its buttons call tools through the
// host, which applies the same approval and scopes as any other tool call.
// Hosts without MCP Apps ignore the metadata and show the JSON text.

export const VIEW_URI = "ui://iapkit/view.html";
/** Result metadata telling the view to show data without action buttons. */
export const VIEW_WITHOUT_ACTIONS = { "iapkit/viewActions": false };
export const VIEW_MIME_TYPE = "text/html;profile=mcp-app";
const MCP_APPS_PROTOCOL_VERSION = "2026-01-26";

const VIEW_TOOLS: ReadonlySet<ToolName> = new Set<ToolName>([
  "revenue_analytics",
  "user_timeline",
  "list_purchase_issues",
  "list_deliveries",
  "list_products",
]);

/** Tool metadata that points a host at the view; undefined for plain tools. */
export function toolViewMeta(
  name: ToolName,
): Record<string, unknown> | undefined {
  if (!VIEW_TOOLS.has(name)) return undefined;
  // The flat key is the earlier spelling some hosts still read.
  return { ui: { resourceUri: VIEW_URI }, "ui/resourceUri": VIEW_URI };
}

export function registerViewResource(server: McpServer): void {
  server.registerResource(
    "IAPKit view",
    VIEW_URI,
    {
      title: "IAPKit view",
      description:
        "Charts and tables for IAPKit revenue, user timelines, purchase issues, webhook deliveries and products.",
      mimeType: VIEW_MIME_TYPE,
    },
    async () => ({
      contents: [{ uri: VIEW_URI, mimeType: VIEW_MIME_TYPE, text: VIEW_HTML }],
    }),
  );
}

// Every kit value is set with textContent, never as markup: product titles,
// user ids and webhook errors come from stores and apps.
export const VIEW_SCRIPT = String.raw`
"use strict";
var root = document.getElementById("app");
var nextId = 1;
var pending = new Map();
var stack = [];
// Bumped by each new tool result; late replies from an older view are dropped.
var generation = 0;
// The server marks a result read with an explicit key or kit URL; its
// buttons would act on the session's own project, so they are hidden.
var actionsAllowed = true;

function send(message) {
  message.jsonrpc = "2.0";
  window.parent.postMessage(message, "*");
}
function request(method, params) {
  var id = nextId++;
  send({ id: id, method: method, params: params });
  return new Promise(function (resolve, reject) {
    pending.set(id, { resolve: resolve, reject: reject });
  });
}
function callTool(name, args) {
  return request("tools/call", { name: name, arguments: args }).then(parseResult);
}
function parseResult(result) {
  var text = result && result.content && result.content[0] && result.content[0].text;
  var data;
  try { data = JSON.parse(text); } catch (e) { data = { message: String(text || "") }; }
  if (result && result.isError) {
    var detail = data && data.error ? data.error : data;
    throw new Error((detail && detail.message) || "The tool call failed.");
  }
  return data;
}

window.addEventListener("message", function (event) {
  if (event.source !== window.parent) return;
  var m = event.data;
  if (!m || m.jsonrpc !== "2.0") return;
  if (!m.method && m.id !== undefined && pending.has(m.id)) {
    var p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p.reject(new Error(m.error.message || "Request failed"));
    else p.resolve(m.result);
    return;
  }
  if (m.method === "ui/notifications/tool-result") {
    actionsAllowed = !(m.params && m.params._meta && m.params._meta["iapkit/viewActions"] === false);
    show(function () { return renderResult(m.params); }, true);
  } else if (m.method === "ui/notifications/host-context-changed") {
    applyContext(m.params);
  } else if (m.id !== undefined && (m.method === "ping" || m.method === "ui/resource-teardown")) {
    send({ id: m.id, result: {} });
  } else if (m.id !== undefined && m.method) {
    send({ id: m.id, error: { code: -32601, message: "Method not found" } });
  }
});

function applyContext(context) {
  if (!context) return;
  if (context.theme) document.documentElement.dataset.theme = context.theme;
  var vars = context.styles && context.styles.variables;
  if (vars) {
    Object.keys(vars).forEach(function (name) {
      if (name.indexOf("--") === 0 && typeof vars[name] === "string") {
        document.documentElement.style.setProperty(name, vars[name]);
      }
    });
  }
}

request("ui/initialize", {
  appInfo: { name: "iapkit-view", version: "1" },
  appCapabilities: {},
  protocolVersion: "${MCP_APPS_PROTOCOL_VERSION}",
}).then(function (result) {
  applyContext(result && result.hostContext);
  send({ method: "ui/notifications/initialized", params: {} });
  new ResizeObserver(function () {
    send({
      method: "ui/notifications/size-changed",
      params: { height: Math.ceil(document.documentElement.getBoundingClientRect().height) },
    });
  }).observe(document.documentElement);
});

// ---- DOM helpers ----------------------------------------------------------

function h(tag, attrs) {
  var el = document.createElement(tag);
  if (attrs) {
    Object.keys(attrs).forEach(function (key) {
      if (key === "text") el.textContent = attrs.text;
      else if (key === "onclick") el.addEventListener("click", attrs.onclick);
      else el.setAttribute(key, attrs[key]);
    });
  }
  for (var i = 2; i < arguments.length; i++) {
    var child = arguments[i];
    if (child === null || child === undefined || child === false) continue;
    el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return el;
}
function show(render, reset) {
  if (reset) {
    stack = [];
    generation++;
  }
  stack.push(render);
  draw();
}
function back() {
  stack.pop();
  draw();
}
function draw() {
  root.replaceChildren();
  var view;
  try { view = stack[stack.length - 1](); } catch (e) { view = notice(String(e.message || e), "danger"); }
  if (stack.length > 1) root.appendChild(h("button", { class: "link", text: "Back", onclick: back }));
  root.appendChild(view);
}
function notice(text, tone) {
  return h("p", { class: "notice " + (tone || ""), text: text });
}
function money(micros, currency) {
  if (micros === null || micros === undefined) return "-";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency }).format(micros / 1e6);
  } catch (e) {
    return (micros / 1e6).toFixed(2) + " " + currency;
  }
}
function when(ms) {
  return ms ? new Date(ms).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "-";
}
function table(headers, rows) {
  return h("div", { class: "scroll" },
    h("table", null,
      h("thead", null, h.apply(null, ["tr", null].concat(headers.map(function (t) { return h("th", { text: t }); })))),
      h.apply(null, ["tbody", null].concat(rows.map(function (cells) {
        return h.apply(null, ["tr", null].concat(cells.map(function (c) {
          return h("td", null, typeof c === "string" || typeof c === "number" ? String(c) : c);
        })));
      })))));
}
// A button that asks once before it runs a write.
function confirmButton(label, confirmLabel, run) {
  if (!actionsAllowed) return "";
  var armed = false;
  var button = h("button", { text: label });
  button.addEventListener("click", function () {
    if (!armed) {
      armed = true;
      button.textContent = confirmLabel;
      button.className = "armed";
      return;
    }
    button.disabled = true;
    button.textContent = "Working...";
    run().then(function (text) {
      button.className = "";
      button.textContent = text;
    }, function (e) {
      // Let the user retry: a declined approval or a passing error is common.
      armed = false;
      button.disabled = false;
      button.className = "";
      button.textContent = "Failed, retry " + label.toLowerCase() + ": " + e.message;
    });
  });
  return button;
}

// ---- Views ------------------------------------------------------------------

function renderResult(result) {
  var data = parseResult(result);
  if (data && data.totalsByCurrency) return revenueView(data);
  if (data && Array.isArray(data.items) && "appUserId" in data) return timelineView(data);
  if (data && Array.isArray(data.issues)) return issuesView(data);
  if (data && Array.isArray(data.deliveries)) return deliveriesView(data);
  if (data && Array.isArray(data.products)) return productsView(data);
  return h("pre", { text: JSON.stringify(data, null, 2) });
}

function revenueView(data) {
  var currencies = Object.keys(data.totalsByCurrency);
  var wrap = h("section", null,
    h("h2", { text: "Revenue " + data.range.fromDay + " to " + data.range.toDay }),
    h("p", { class: "muted", text: data.environment + " · list price before store fees" }));
  if (data.dataState !== "ready") wrap.appendChild(notice("Analytics data: " + data.dataState));
  if (data.usdEstimate) {
    var usd = data.usdEstimate;
    wrap.appendChild(h("div", { class: "cards" }, card(
      "All currencies in USD, at ECB rates of " + usd.ratesAsOf +
        (usd.unconvertedCurrencies.length ? " (without " + usd.unconvertedCurrencies.join(", ") + ")" : ""),
      "≈ " + money(usd.revenueMicros, "USD"))));
  }
  if (data.truncated) {
    wrap.appendChild(notice("The range was too long to read in full: older days are missing from the totals and the chart."));
  }
  if (currencies.length === 0) {
    wrap.appendChild(notice("No revenue in this range."));
    return wrap;
  }
  var body = h("div");
  var tabs = h("div", { class: "tabs" });
  function select(currency) {
    Array.prototype.forEach.call(tabs.children, function (b) {
      b.className = b.textContent === currency ? "active" : "";
    });
    body.replaceChildren(currencyPanel(data, currency));
  }
  currencies.forEach(function (c) {
    tabs.appendChild(h("button", { text: c, onclick: function () { select(c); } }));
  });
  if (currencies.length > 1) wrap.appendChild(tabs);
  wrap.appendChild(body);
  select(currencies[0]);
  return wrap;
}

function currencyPanel(data, currency) {
  var t = data.totalsByCurrency[currency];
  var trials = t.trialConversions == null ? "-" : String(t.trialConversions);
  var coverage = t.trialSplitCoverage;
  var trialsLabel = coverage && coverage.excludedRows > 0
    ? "Trial conversions, subtotal of " + coverage.includedRows + " rows (" +
      coverage.excludedRows + " without trial data)"
    : "Trial conversions";
  var cards = h("div", { class: "cards" },
    card("Revenue", money(t.revenueMicros, currency)),
    card("Net of refunds", money(t.netRevenueMicros, currency)),
    card("New subscriptions", String(t.newSubs)),
    card("Renewals", String(t.renewals)),
    card(trialsLabel, trials),
    card("Refunds", String(t.refunds)));
  return h("div", null, cards, barChart(dailySeries(data, currency), currency));
}
function card(label, value) {
  return h("div", { class: "card" }, h("div", { class: "muted", text: label }), h("div", { class: "value", text: value }));
}

// One entry per day of the range; days without rows chart as zero.
function dailySeries(data, currency) {
  var rows = (data.daily || []).filter(function (d) { return d.currency === currency; });
  // A truncated read lost days; chart only what it has instead of zeros.
  if (data.truncated) return rows;
  var byDay = {};
  rows.forEach(function (d) { byDay[d.day] = d; });
  var days = [];
  var end = Date.parse(data.range.toDay + "T00:00:00Z");
  for (var t = Date.parse(data.range.fromDay + "T00:00:00Z"); t <= end && days.length < 366; t += 86400000) {
    var day = new Date(t).toISOString().slice(0, 10);
    days.push(byDay[day] || { day: day, revenueMicros: 0, newSubs: 0, renewals: 0 });
  }
  return days;
}

function barChart(days, currency) {
  if (days.length === 0) return notice("No daily revenue for " + currency + ".");
  var ns = "http://www.w3.org/2000/svg";
  var width = 640, height = 180, pad = 4;
  var max = Math.max.apply(null, days.map(function (d) { return d.revenueMicros; })) || 1;
  var step = width / days.length;
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.setAttribute("class", "chart");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Daily revenue in " + currency);
  days.forEach(function (d, i) {
    var barHeight = d.revenueMicros > 0 ? Math.max(1, (d.revenueMicros / max) * (height - pad)) : 0;
    var rect = document.createElementNS(ns, "rect");
    rect.setAttribute("x", String(i * step + 1));
    rect.setAttribute("y", String(height - barHeight));
    rect.setAttribute("width", String(Math.max(1, step - 2)));
    rect.setAttribute("height", String(barHeight));
    var title = document.createElementNS(ns, "title");
    title.textContent = d.day + ": " + money(d.revenueMicros, currency) + ", " + d.newSubs + " new, " + d.renewals + " renewals";
    rect.appendChild(title);
    svg.appendChild(rect);
  });
  return h("figure", null, svg,
    h("figcaption", { class: "muted", text: days[0].day + " to " + days[days.length - 1].day + " · peak " + money(max, currency) }));
}

function timelineView(data) {
  var rows = data.items.map(function (item) {
    var detail = item.state || item.eventType || item.cause || "";
    var action = "";
    var resyncable = (item.kind === "purchase" || item.kind === "subscription") &&
      (item.store === "apple" || item.store === "google");
    if (resyncable) {
      var args = item.kind === "purchase" ? { purchaseId: item.id } : { subscriptionId: item.id };
      action = confirmButton("Re-sync", "Confirm re-sync", function () {
        return callTool("iapkit_resync_from_store", args).then(function (r) {
          var outcome = r.subscription ? r.subscription.status : r.purchase && r.purchase.changed ? "updated" : "unchanged";
          return "Re-synced: " + outcome;
        });
      });
    }
    return [when(item.at), item.kind, item.store, item.productId || "-", detail, action];
  });
  return h("section", null,
    h("h2", { text: "Timeline for " + data.appUserId }),
    data.truncated ? notice("Showing the most recent entries only.") : null,
    rows.length ? table(["When", "Kind", "Store", "Product", "State", ""], rows) : notice("No history for this user."));
}

function issuesView(data) {
  var rows = data.issues.map(function (issue) {
    var user = issue.appUserId && actionsAllowed
      ? h("button", { class: "link", text: issue.appUserId, onclick: function () {
          var started = generation;
          callTool("iapkit_user_timeline", { userId: issue.appUserId }).then(function (t) {
            if (started === generation) show(function () { return timelineView(t); });
          }, function (e) {
            if (started === generation) show(function () { return notice(e.message, "danger"); });
          });
        } })
      : issue.appUserId || "-";
    return [issue.cause, issue.store, issue.productId || "-", user, String(issue.count), when(issue.lastSeenAt)];
  });
  return h("section", null,
    h("h2", { text: "Purchase issues" }),
    h("p", { class: "muted", text: "Select a user to open their timeline." }),
    rows.length ? table(["Cause", "Store", "Product", "User", "Count", "Last seen"], rows) : notice("No purchase issues."),
    data.hasMore ? notice("More issues exist; ask for the next page.") : null);
}

function deliveriesView(data) {
  var rows = data.deliveries.map(function (d) {
    var error = d.status === "delivered" ? "" : d.lastErrorClass || (d.lastStatusCode ? "HTTP " + d.lastStatusCode : "");
    var action = d.resendable
      ? confirmButton("Resend", "Confirm resend", function () {
          return callTool("iapkit_resend_delivery", { deliveryId: d._id }).then(function () { return "Queued"; });
        })
      : "";
    return [d.eventType, d.destinationHost, h("span", { class: "status " + d.status, text: d.status }), String(d.attempts), error || "-", when(d.updatedAt), action];
  });
  return h("section", null,
    h("h2", { text: "Webhook deliveries" }),
    rows.length ? table(["Event", "Destination", "Status", "Attempts", "Last error", "Updated", ""], rows) : notice("No deliveries."),
    data.hasMore ? notice("More deliveries exist; ask for the next page.") : null);
}

function productsView(data) {
  var rows = data.products.map(function (p) {
    var price = p.priceAmountMicros === undefined || !p.currency ? "-" : money(p.priceAmountMicros, p.currency);
    return [p.productId, p.platform, p.type, p.title, p.state, price];
  });
  var result = h("div");
  var preview = !actionsAllowed ? null : h("div", { class: "tabs" },
    previewButton("IOS", "Preview App Store sync", result),
    previewButton("Android", "Preview Play sync", result));
  return h("section", null,
    h("h2", { text: "Products" }),
    rows.length ? table(["Product", "Platform", "Type", "Title", "State", "Price"], rows) : notice("No products."),
    data.hasMore ? notice("More products exist; ask for the next page.") : null,
    h("p", { class: "muted", text: "A preview is a dry run: it lists what a two-way sync would change and writes nothing." }),
    preview, result);
}

function previewButton(platform, label, out) {
  return h("button", { text: label, onclick: function () {
    // Only the latest preview may write to the shared result area.
    var run = (out.previewRun || 0) + 1;
    out.previewRun = run;
    var render = function (node) {
      if (out.previewRun === run) out.replaceChildren(node);
    };
    render(notice("Starting a dry run..."));
    callTool("iapkit_sync_products", { platform: platform, direction: "both", dryRun: true })
      .then(function (job) { return pollSync(job.jobId, render, 0); })
      .catch(function (e) { render(notice(e.message, "danger")); });
  } });
}

function pollSync(jobId, render, tries) {
  return callTool("iapkit_sync_status", { jobId: jobId }).then(function (job) {
    if (job.status === "queued" || job.status === "running") {
      render(notice("Dry run " + job.status + ": " + job.progress.phase));
      if (tries >= 30) {
        render(notice("The dry run is still " + job.status + ". Ask for sync status " + jobId + " later."));
        return;
      }
      return new Promise(function (resolve) { setTimeout(resolve, 2000); })
        .then(function () { return pollSync(jobId, render, tries + 1); });
    }
    var r = job.result || { failures: [] };
    var planned = (r.plannedWrites || []).map(function (w) { return [w.productId, w.step, w.detail || ""]; });
    var failures = r.failures.map(function (f) { return [f.productId, f.reason]; });
    var manual = (r.manualActions || []).map(function (a) { return [a.productId, a.message]; });
    var truncated = r.plannedWritesTruncated || r.failuresTruncated || r.manualActionsTruncated;
    render(h("div", null,
      notice("Dry run " + job.status + ": " + planned.length + " planned change(s)", job.status === "failed" ? "danger" : ""),
      job.error ? notice(job.error, "danger") : null,
      planned.length ? table(["Product", "Step", "Detail"], planned) : null,
      manual.length ? table(["Product", "Needs you to"], manual) : null,
      failures.length ? table(["Product", "Failure"], failures) : null,
      truncated ? notice("Some lists were cut short, so this preview does not show the full plan.", "danger") : null));
  });
}
`;

const VIEW_STYLE = `
:root {
  color-scheme: light dark;
  --fg: var(--color-text-primary, #1a1a1a);
  --muted: var(--color-text-secondary, #6b6b6b);
  --bg: var(--color-background-primary, #ffffff);
  --panel: var(--color-background-secondary, #f4f4f5);
  --line: var(--color-border-primary, #e4e4e7);
  --accent: #2f6fed;
  --danger: var(--color-text-danger, #c62828);
}
:root[data-theme="dark"] {
  --fg: var(--color-text-primary, #f4f4f5);
  --muted: var(--color-text-secondary, #a1a1aa);
  --bg: var(--color-background-primary, #18181b);
  --panel: var(--color-background-secondary, #27272a);
  --line: var(--color-border-primary, #3f3f46);
  --accent: #7aa2ff;
}
body {
  margin: 0;
  padding: 12px;
  background: var(--bg);
  color: var(--fg);
  font: 14px/1.45 var(--font-sans, system-ui, -apple-system, sans-serif);
}
h2 { font-size: 16px; margin: 0 0 4px; }
.muted { color: var(--muted); font-size: 12px; margin: 0 0 8px; }
.notice { padding: 8px 10px; border-radius: 6px; background: var(--panel); margin: 8px 0; }
.notice.danger { color: var(--danger); }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin: 8px 0; }
.card { background: var(--panel); border-radius: 8px; padding: 8px 10px; }
.card .value { font-size: 18px; font-weight: 600; }
.chart { width: 100%; height: 180px; }
.chart rect { fill: var(--accent); }
figure { margin: 8px 0 0; }
.scroll { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font-size: 13px; }
th, td { text-align: left; padding: 6px; border-bottom: 1px solid var(--line); vertical-align: middle; }
th, td:has(button) { white-space: nowrap; }
th { color: var(--muted); font-weight: 500; }
button { font: inherit; color: var(--fg); background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: 3px 10px; cursor: pointer; }
button:disabled { opacity: 0.6; cursor: default; }
button.armed { border-color: var(--danger); color: var(--danger); }
button.link { background: none; border: none; padding: 0; color: var(--accent); }
.tabs { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.tabs .active { border-color: var(--accent); color: var(--accent); }
.status.failed { color: var(--danger); }
pre { white-space: pre-wrap; font: 12px/1.4 var(--font-mono, ui-monospace, monospace); }
`;

export const VIEW_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IAPKit</title>
<style>${VIEW_STYLE}</style>
</head>
<body>
<main id="app"><p class="notice">Loading...</p></main>
<script>${VIEW_SCRIPT}</script>
</body>
</html>
`;
