#!/usr/bin/env node
import { chromium, request as playwrightRequest } from "@playwright/test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_TIMEOUT_MS = Number(process.env.WEB_E2E_TIMEOUT_MS ?? 30_000);
const STRICT = process.env.WEB_E2E_STRICT === "1";
const DOCS_BASE_URL = normalizeBaseUrl(
  process.env.WEB_E2E_DOCS_BASE_URL ?? "https://www.openiap.dev",
);
const KIT_BASE_URL = normalizeBaseUrl(
  process.env.WEB_E2E_KIT_BASE_URL ?? "https://kit.openiap.dev",
);

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800, isMobile: true },
  { name: "mobile-390", width: 390, height: 844, isMobile: true },
  { name: "tablet", width: 768, height: 1024, isMobile: false },
  { name: "desktop", width: 1280, height: 900, isMobile: false },
];

const SITES = [
  {
    name: "docs",
    baseUrl: DOCS_BASE_URL,
    canonicalOrigins: ["https://openiap.dev", "https://www.openiap.dev"],
    routes: [
      "/",
      "/introduction",
      "/languages",
      "/docs/getting-started",
      "/docs/setup",
      "/docs/setup/platform",
      "/docs/setup/framework",
      "/docs/setup/store",
      "/docs/setup/store/amazon",
      "/docs/setup/store/horizon",
      "/docs/setup/store/onside",
      "/docs/updates/releases",
      "/docs/features/validation",
      "/protocols",
      "/protocols/client",
      "/protocols/commerce",
      "/protocols/commerce/client",
      "/protocols/commerce/getting-started",
      "/protocols/commerce/implementation",
      "/protocols/commerce/operations",
      "/protocols/commerce/authentication",
      "/protocols/commerce/webhooks",
    ],
    apiRoutes: ["/llms.txt", "/llms-full.txt"],
  },
  {
    name: "iapkit",
    baseUrl: KIT_BASE_URL,
    canonicalOrigins: ["https://kit.openiap.dev"],
    routes: [
      "/",
      "/docs",
      "/docs/quickstart",
      "/docs/purchase-flow",
      "/docs/commerce-protocol",
      "/docs/webhooks",
      "/docs/api",
      "/docs/verification/apple",
      "/pricing",
      "/about",
      "/contact",
      "/privacy-policy",
      "/terms-of-service",
      "/blog",
    ],
    apiRoutes: ["/health", "/v1", "/api/v1"],
  },
];

const CONSOLE_MESSAGE_IGNORE = [
  /favicon/i,
  /ResizeObserver loop/i,
  /Failed to load resource.*analytics/i,
  /Failed to load resource.*sentry/i,
  /Failed to load resource.*mixpanel/i,
];

const RESOURCE_URL_IGNORE = [
  /(?:^|\.)sentry\.io$/i,
  /(?:^|\.)mixpanel\.com$/i,
  /(?:^|\.)google-analytics\.com$/i,
  /(?:^|\.)googletagmanager\.com$/i,
  /^fonts\.googleapis\.com$/i,
  /^fonts\.gstatic\.com$/i,
];

const PERFORMANCE_BUDGETS = {
  domContentLoadedMs: Number(process.env.WEB_E2E_DCL_BUDGET_MS ?? 5_000),
  loadMs: Number(process.env.WEB_E2E_LOAD_BUDGET_MS ?? 10_000),
  totalTransferBytes: Number(
    process.env.WEB_E2E_TRANSFER_BUDGET_BYTES ?? 7_500_000,
  ),
  jsTransferBytes: Number(process.env.WEB_E2E_JS_BUDGET_BYTES ?? 5_000_000),
  longTaskMs: Number(process.env.WEB_E2E_LONG_TASK_BUDGET_MS ?? 1_000),
};

function readPositiveIntegerEnv(name, fallback) {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue === "") {
    return fallback;
  }

  const parsedValue = Number(rawValue);
  if (!Number.isFinite(parsedValue)) {
    return fallback;
  }

  return Math.max(1, Math.floor(parsedValue));
}

const PERFORMANCE_ATTEMPTS = readPositiveIntegerEnv(
  "WEB_E2E_PERFORMANCE_ATTEMPTS",
  2,
);
const RETRYABLE_PERFORMANCE_PREFIXES = [
  "domContentLoaded ",
  "load ",
  "long tasks ",
];

class PerformanceBudgetError extends Error {
  constructor(siteName, route, errors, metrics) {
    super(
      `${siteName} ${route} performance failure:\n${summarizeErrors(errors)}`,
    );
    this.name = "PerformanceBudgetError";
    this.errors = errors;
    this.metrics = metrics;
  }
}

function normalizeBaseUrl(value) {
  return value.replace(/\/+$/, "");
}

function compact(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function isIgnoredConsole(text) {
  return CONSOLE_MESSAGE_IGNORE.some((pattern) => pattern.test(text));
}

export function isIgnoredResourceUrl(value) {
  try {
    const url = new URL(value);
    const basename = url.pathname.split("/").at(-1) ?? "";
    if (/^favicon(?:[-.].*)?$/i.test(basename)) return true;
    return RESOURCE_URL_IGNORE.some((pattern) => pattern.test(url.hostname));
  } catch {
    return false;
  }
}

function isHttpResourceConsoleError(text) {
  return /^Failed to load resource: the server responded with a status of \d+/i.test(
    text,
  );
}

function absoluteUrl(baseUrl, path) {
  return new URL(path, `${baseUrl}/`).toString();
}

function sameOriginUrl(baseUrl, href) {
  try {
    const parsed = new URL(href, `${baseUrl}/`);
    return parsed.origin === new URL(baseUrl).origin ? parsed : null;
  } catch {
    return null;
  }
}

function summarizeErrors(errors) {
  return errors.map((error) => `  - ${error}`).join("\n");
}

async function checkHttpRoute(request, site, route, expectedStatuses = [200]) {
  const url = absoluteUrl(site.baseUrl, route);
  const response = await request.get(url, {
    timeout: DEFAULT_TIMEOUT_MS,
    failOnStatusCode: false,
  });
  const status = response.status();
  if (!expectedStatuses.includes(status)) {
    throw new Error(
      `${site.name} ${route} expected ${expectedStatuses.join("/")} got ${status}`,
    );
  }
}

function collectPageErrors(page) {
  const errors = [];
  const pendingRequests = new Map();

  page.on("request", (request) => {
    const url = new URL(request.url());
    const address = /^https?:$/.test(url.protocol)
      ? `${url.origin}${url.pathname}`
      : url.protocol;
    pendingRequests.set(
      request,
      `${request.resourceType()}: ${address.slice(0, 200)}`,
    );
  });
  page.on("requestfinished", (request) => pendingRequests.delete(request));

  page.on("pageerror", (error) => {
    if (!isIgnoredConsole(error.message)) {
      errors.push(`pageerror: ${error.message}`);
    }
  });

  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (isIgnoredConsole(text)) return;

    // Chromium's HTTP resource error omits the URL from `message.text()`,
    // which made harmless ignored assets and real broken assets
    // indistinguishable (and produced route-random CI failures). The response
    // listener below records the same failure with its exact URL and type.
    if (isHttpResourceConsoleError(text)) return;

    const location = message.location();
    const source = location.url
      ? ` (${location.url}:${location.lineNumber}:${location.columnNumber})`
      : "";
    errors.push(`console.error: ${text}${source}`);
  });

  page.on("response", (response) => {
    if (response.status() < 400) return;

    const request = response.request();
    const resourceType = request.resourceType();
    const url = response.url();
    if (!isIgnoredResourceUrl(url)) {
      errors.push(`response ${response.status()} ${resourceType}: ${url}`);
    }
  });

  page.on("requestfailed", (request) => {
    pendingRequests.delete(request);
    const url = request.url();
    const resourceType = request.resourceType();
    const failure = request.failure();
    if (!isIgnoredResourceUrl(url)) {
      errors.push(
        `requestfailed ${resourceType}: ${url} (${failure?.errorText ?? "unknown"})`,
      );
    }
  });

  return { errors, pendingRequests };
}

async function waitForAppReady(page) {
  await page.waitForSelector("body", { timeout: DEFAULT_TIMEOUT_MS });
  await page.waitForFunction(
    () => {
      const root = document.querySelector("#root");
      if (!root) return document.body.innerText.trim().length > 0;
      return root.children.length > 0 && root.innerText.trim().length > 0;
    },
    { timeout: DEFAULT_TIMEOUT_MS },
  );
}

async function checkResponsiveLayout(page, siteName, route, viewportName) {
  const metrics = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const pageScrollWidth = Math.max(
      document.documentElement.scrollWidth,
      document.body?.scrollWidth ?? 0,
    );

    function isVisible(element) {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number(style.opacity) !== 0 &&
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight
      );
    }

    function isInsideBoundedScroller(element) {
      let current = element.parentElement;
      while (
        current &&
        current !== document.body &&
        current !== document.documentElement
      ) {
        const style = window.getComputedStyle(current);
        const rect = current.getBoundingClientRect();
        const scrollsX =
          current.scrollWidth > current.clientWidth + 1 &&
          ["auto", "scroll", "hidden", "clip"].includes(style.overflowX);
        const bounded = rect.left >= -2 && rect.right <= viewportWidth + 2;
        if (scrollsX && bounded) return true;
        current = current.parentElement;
      }
      return false;
    }

    const wideElements = Array.from(document.body.querySelectorAll("*"))
      .filter((element) => {
        if (!isVisible(element)) return false;
        if (element.closest(".docs-sidebar:not(.open)")) return false;
        if (element.closest("[aria-hidden='true']")) return false;
        if (isInsideBoundedScroller(element)) return false;
        return true;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          className:
            typeof element.className === "string"
              ? element.className
              : String(element.className ?? ""),
          text: (element.textContent ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 90),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
        };
      })
      .filter(
        (item) =>
          item.width > 0 && (item.left < -2 || item.right > viewportWidth + 2),
      )
      .slice(0, 12);

    const verticalText = Array.from(
      document.body.querySelectorAll("h1,h2,h3,p,li,a,button"),
    )
      .filter((element) => isVisible(element))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          text: (element.textContent ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 90),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      })
      .filter(
        (item) =>
          item.text.length >= 10 &&
          item.width > 0 &&
          item.width < 28 &&
          item.height > 120,
      )
      .slice(0, 8);

    return {
      viewportWidth,
      pageOverflow: pageScrollWidth - viewportWidth,
      wideElements,
      verticalText,
    };
  });

  const errors = [];
  if (metrics.pageOverflow > 2) {
    errors.push(`document overflows horizontally by ${metrics.pageOverflow}px`);
  }
  if (metrics.wideElements.length > 0) {
    errors.push(`wide elements: ${JSON.stringify(metrics.wideElements)}`);
  }
  if (metrics.verticalText.length > 0) {
    errors.push(
      `suspicious vertical text: ${JSON.stringify(metrics.verticalText)}`,
    );
  }

  if (errors.length > 0) {
    throw new Error(
      `${siteName} ${route} ${viewportName} responsive failure:\n${summarizeErrors(
        errors,
      )}`,
    );
  }
}

async function checkSeo(page, site, route) {
  const seo = await page.evaluate(() => {
    const meta = (selector) =>
      document.head.querySelector(selector)?.getAttribute("content") ?? "";
    const link = (selector) =>
      document.head.querySelector(selector)?.getAttribute("href") ?? "";
    const jsonLd = Array.from(
      document.head.querySelectorAll('script[type="application/ld+json"]'),
    ).map((script) => script.textContent ?? "");

    return {
      lang: document.documentElement.getAttribute("lang") ?? "",
      title: document.title,
      description: meta('meta[name="description"]'),
      viewport: meta('meta[name="viewport"]'),
      canonical: link('link[rel="canonical"]'),
      ogTitle: meta('meta[property="og:title"]'),
      ogDescription: meta('meta[property="og:description"]'),
      ogImage: meta('meta[property="og:image"]'),
      twitterCard: meta(
        'meta[name="twitter:card"], meta[property="twitter:card"]',
      ),
      h1Count: document.querySelectorAll("h1").length,
      h1Text: Array.from(document.querySelectorAll("h1"))
        .map((element) => element.textContent?.trim() ?? "")
        .filter(Boolean)
        .slice(0, 3),
      jsonLd,
    };
  });

  const warnings = [];
  const errors = [];

  if (!seo.lang) errors.push("html lang is missing");
  if (!compact(seo.title)) errors.push("title is missing");
  if (compact(seo.title).length > 70) {
    warnings.push(`title is long (${compact(seo.title).length} chars)`);
  }
  if (compact(seo.description).length < 40) {
    errors.push("meta description is missing or too short");
  }
  if (!seo.viewport.includes("width=device-width")) {
    errors.push("viewport meta is missing width=device-width");
  }
  const allowedCanonicalOrigins = site.canonicalOrigins ?? [site.baseUrl];
  const hasAllowedCanonical =
    seo.canonical &&
    allowedCanonicalOrigins.some((origin) => seo.canonical.startsWith(origin));
  if (!hasAllowedCanonical) {
    errors.push(`canonical missing or outside site origin: ${seo.canonical}`);
  }
  if (!compact(seo.ogTitle)) errors.push("og:title is missing");
  if (!compact(seo.ogDescription)) errors.push("og:description is missing");
  if (!compact(seo.ogImage)) warnings.push("og:image is missing");
  if (!compact(seo.twitterCard)) warnings.push("twitter card is missing");
  if (seo.h1Count < 1) errors.push("page has no h1");

  for (const [index, value] of seo.jsonLd.entries()) {
    try {
      JSON.parse(value);
    } catch (error) {
      errors.push(`JSON-LD #${index + 1} is invalid: ${error.message}`);
    }
  }

  if (STRICT && warnings.length > 0) errors.push(...warnings);

  if (errors.length > 0) {
    throw new Error(
      `${site.name} ${route} SEO failure:\n${summarizeErrors(errors)}`,
    );
  }

  return warnings;
}

async function collectPerformanceMetrics(page) {
  return page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");
    const totalTransferBytes = resources.reduce(
      (sum, entry) => sum + (entry.transferSize || 0),
      0,
    );
    const jsTransferBytes = resources
      .filter((entry) => /\.m?js($|\?)/.test(entry.name))
      .reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
    const longTaskMs = performance
      .getEntriesByType("longtask")
      .reduce((sum, entry) => sum + entry.duration, 0);

    return {
      domContentLoadedMs: Math.round(
        navigation ? navigation.domContentLoadedEventEnd : 0,
      ),
      loadMs: Math.round(navigation ? navigation.loadEventEnd : 0),
      totalTransferBytes,
      jsTransferBytes,
      longTaskMs: Math.round(longTaskMs),
    };
  });
}

function getPerformanceErrors(metrics) {
  const errors = [];
  if (metrics.domContentLoadedMs > PERFORMANCE_BUDGETS.domContentLoadedMs) {
    errors.push(
      `domContentLoaded ${metrics.domContentLoadedMs}ms > ${PERFORMANCE_BUDGETS.domContentLoadedMs}ms`,
    );
  }
  if (metrics.loadMs > PERFORMANCE_BUDGETS.loadMs) {
    errors.push(`load ${metrics.loadMs}ms > ${PERFORMANCE_BUDGETS.loadMs}ms`);
  }
  if (metrics.totalTransferBytes > PERFORMANCE_BUDGETS.totalTransferBytes) {
    errors.push(
      `transfer ${metrics.totalTransferBytes}B > ${PERFORMANCE_BUDGETS.totalTransferBytes}B`,
    );
  }
  if (metrics.jsTransferBytes > PERFORMANCE_BUDGETS.jsTransferBytes) {
    errors.push(
      `js transfer ${metrics.jsTransferBytes}B > ${PERFORMANCE_BUDGETS.jsTransferBytes}B`,
    );
  }
  if (metrics.longTaskMs > PERFORMANCE_BUDGETS.longTaskMs) {
    errors.push(
      `long tasks ${metrics.longTaskMs}ms > ${PERFORMANCE_BUDGETS.longTaskMs}ms`,
    );
  }

  return errors;
}

function isRetryablePerformanceError(error) {
  return (
    error instanceof PerformanceBudgetError &&
    error.errors.every((message) =>
      RETRYABLE_PERFORMANCE_PREFIXES.some((prefix) =>
        message.startsWith(prefix),
      ),
    )
  );
}

async function checkPerformance(page, siteName, route) {
  const metrics = await collectPerformanceMetrics(page);
  const errors = getPerformanceErrors(metrics);

  if (errors.length > 0) {
    throw new PerformanceBudgetError(siteName, route, errors, metrics);
  }

  return metrics;
}

async function clearBrowserCache(page) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Network.clearBrowserCache");
  } finally {
    await session.detach();
  }
}

async function checkPerformanceWithRetry(page, siteName, route, pageErrors) {
  for (let attempt = 1; attempt <= PERFORMANCE_ATTEMPTS; attempt += 1) {
    if (attempt > 1) {
      await clearBrowserCache(page);
      pageErrors.length = 0;
      await page.reload({
        waitUntil: "domcontentloaded",
        timeout: DEFAULT_TIMEOUT_MS,
      });
      await waitForAppReady(page);
      await page.waitForLoadState("load", { timeout: DEFAULT_TIMEOUT_MS });
    }

    try {
      const metrics = await checkPerformance(page, siteName, route);
      return { metrics, attempts: attempt };
    } catch (error) {
      if (
        !isRetryablePerformanceError(error) ||
        pageErrors.length > 0 ||
        attempt === PERFORMANCE_ATTEMPTS
      ) {
        throw error;
      }
    }
  }
}

async function checkImages(page, siteName, route) {
  const brokenImages = await page.evaluate(() =>
    Array.from(document.images)
      .filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => image.currentSrc || image.src)
      .slice(0, 20),
  );

  if (brokenImages.length > 0) {
    throw new Error(
      `${siteName} ${route} broken images:\n${summarizeErrors(brokenImages)}`,
    );
  }
}

async function checkInternalLinks(page, site) {
  const links = await page.evaluate(() =>
    Array.from(document.querySelectorAll("a[href]"))
      .map((anchor) => anchor.getAttribute("href"))
      .filter(Boolean)
      .filter((href) => !href.startsWith("#"))
      .filter(
        (href) =>
          !/^(?:javascript|data|vbscript|mailto|tel):/i.test(
            href.replace(/[\t\n\r]/g, "").trim(),
          ),
      )
      .slice(0, 120),
  );

  const unique = new Map();
  for (const href of links) {
    const url = sameOriginUrl(site.baseUrl, href);
    if (!url) continue;
    url.hash = "";
    unique.set(url.toString(), url.toString());
  }

  const errors = [];
  const checked = [];
  for (const url of unique.values()) {
    const response = await page.request.get(url, {
      timeout: DEFAULT_TIMEOUT_MS,
      failOnStatusCode: false,
    });
    const status = response.status();
    checked.push({ url, status });
    if (status >= 400) {
      errors.push(`${status} ${url}`);
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `${site.name} internal links failed:\n${summarizeErrors(errors)}`,
    );
  }

  return checked.length;
}

async function checkSite(browser, request, site) {
  const failures = [];
  const summaries = [];

  if (site.name === "docs") {
    try {
      const count = await checkDocsInitialHtml(request, site.baseUrl);
      summaries.push(
        `docs ${count} sitemap pages contain readable HTML and exact canonical URLs`,
      );
      await checkCommerceJourney(browser, site.baseUrl);
      summaries.push(
        "docs purchase steps, paired code references, and AI brief passed on desktop and mobile",
      );
    } catch (error) {
      failures.push(error.message);
    }
  }

  for (const route of site.apiRoutes ?? []) {
    try {
      await checkHttpRoute(request, site, route, [200, 301, 302]);
      summaries.push(`${site.name} ${route} http ok`);
    } catch (error) {
      failures.push(error.message);
    }
  }

  for (const route of site.routes) {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: viewport.isMobile,
        deviceScaleFactor: viewport.isMobile ? 2 : 1,
      });
      const page = await context.newPage();
      const { errors: pageErrors, pendingRequests } = collectPageErrors(page);
      const url = absoluteUrl(site.baseUrl, route);

      try {
        const response = await page.goto(url, {
          waitUntil: "domcontentloaded",
          timeout: DEFAULT_TIMEOUT_MS,
        });
        if (!response || response.status() >= 400) {
          throw new Error(
            `${site.name} ${route} ${viewport.name} returned ${response?.status() ?? "no response"}`,
          );
        }

        await waitForAppReady(page);
        await page.waitForLoadState("load", { timeout: DEFAULT_TIMEOUT_MS });
        await checkResponsiveLayout(page, site.name, route, viewport.name);
        await checkImages(page, site.name, route);

        if (viewport.name === "desktop") {
          const warnings = await checkSeo(page, site, route);
          if (warnings.length > 0) {
            summaries.push(
              `${site.name} ${route} ${viewport.name} SEO warnings: ${warnings.join(
                "; ",
              )}`,
            );
          }
        }

        if (viewport.name === "desktop") {
          const { metrics, attempts } = await checkPerformanceWithRetry(
            page,
            site.name,
            route,
            pageErrors,
          );
          const linkCount = await checkInternalLinks(page, site);
          const retryLabel =
            attempts > 1 ? ` after ${attempts} performance attempts` : "";
          summaries.push(
            `${site.name} ${route} desktop ok (${metrics.loadMs}ms load, ${linkCount} links${retryLabel})`,
          );
        }

        if (pageErrors.length > 0) {
          throw new Error("runtime errors");
        }
      } catch (error) {
        const details = [error.message, ...pageErrors];
        if (pendingRequests.size > 0) {
          details.push(
            `pending requests: ${[...pendingRequests.values()].slice(0, 8).join("; ")}`,
          );
        }
        failures.push(
          `${site.name} ${route} ${viewport.name}:\n${summarizeErrors(details)}`,
        );
      } finally {
        await context.close();
      }
    }
  }

  return { failures, summaries };
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const request = await playwrightRequest.newContext();
  const allFailures = [];
  const allSummaries = [];

  try {
    const sites = process.env.WEB_E2E_SITE
      ? SITES.filter((site) => site.name === process.env.WEB_E2E_SITE)
      : SITES;
    assert(sites.length > 0, "WEB_E2E_SITE must be docs or iapkit");
    for (const site of sites) {
      const result = await checkSite(browser, request, site);
      allFailures.push(...result.failures);
      allSummaries.push(...result.summaries);
    }
  } finally {
    await request.dispose();
    await browser.close();
  }

  for (const summary of allSummaries) {
    console.log(`web-e2e: ${summary}`);
  }

  if (allFailures.length > 0) {
    console.error("web-e2e: FAILED");
    console.error(summarizeErrors(allFailures));
    process.exitCode = 1;
    return;
  }

  console.log("web-e2e: selected sites passed");
}

export async function checkDocsInitialHtml(request, baseUrl) {
  const sitemap = await request.get(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemap.status(), 200, "Sitemap must be served");
  const urls = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => match[1],
  );
  assert(urls.length > 0, "Sitemap has no canonical pages");
  for (const name of [
    "expo",
    "react-native",
    "flutter",
    "godot",
    "kmp",
    "maui",
  ]) {
    assert(
      urls.includes(`https://openiap.dev/docs/setup/framework/${name}`),
      `${name} setup missing from sitemap`,
    );
  }
  for (const url of urls) {
    const route = new URL(url).pathname;
    const response = await request.get(new URL(route, baseUrl).href);
    assert.equal(response.status(), 200, `${route}: HTTP status`);
    const html = await response.text();
    const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? "";
    assert.equal(
      (head.match(/rel="canonical"/g) ?? []).length,
      1,
      `${route}: one canonical`,
    );
    assert(head.includes(`href="${url}"`), `${route}: incorrect canonical`);
    assert(
      /<title\b[^>]*>[^<]+<\/title>/.test(head),
      `${route}: missing title`,
    );
    assert(
      /name="description" content="[^"]+"/.test(head),
      `${route}: missing description`,
    );
    assert(
      /<h1\b[^>]*>[\s\S]*?<\/h1>/.test(html),
      `${route}: empty client-only page`,
    );
    if (route === "/protocols/commerce/getting-started") {
      assert(
        html.includes("<noscript>"),
        "Purchase steps need a readable fallback",
      );
      for (const topic of ["buy", "verify", "bind", "access", "events"]) {
        assert(
          html.includes(`data-topic="${topic}"`),
          `${topic}: missing initial-HTML example comparison`,
        );
      }
    }
  }
  return urls.length;
}

export async function checkCommerceJourney(browser, baseUrl) {
  for (const width of [1280, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${baseUrl}/protocols/commerce/getting-started`);
      for (const [index, topic] of [
        "buy",
        "verify",
        "bind",
        "access",
        "events",
        "erase",
      ].entries()) {
        const pair = page.locator(
          `.commerce-journey-content [data-topic="${topic}"]`,
        );
        await pair.waitFor();
        assert.equal(
          await pair.locator(".commerce-implementation-source").count(),
          2,
        );
        const links = await pair
          .locator(".commerce-implementation-source")
          .evaluateAll((anchors) => anchors.map((a) => a.href));
        assert(links.some((url) => url.includes("/commerce-source/example/")));
        assert(links.some((url) => url.includes("/commerce-source/kit/")));
        await pair.locator("summary").click();
        assert.equal(await pair.locator("details a:visible").count(), 2);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        for (const url of links) {
          const source = await page.request.get(url);
          assert.equal(source.status(), 200);
          assert((await source.text()).includes("Source snapshot"));
        }
        if (index < 5) {
          await page.getByRole("link", { name: /^Next:/ }).click();
          await page.waitForFunction(() =>
            document.activeElement?.matches(".commerce-journey h2"),
          );
        }
      }
      await page.reload();
      await page
        .locator('.commerce-journey-content [data-topic="erase"]')
        .waitFor();
      await page.getByRole("link", { name: "Build this for your app" }).click();
      await page.getByText("Open the brief to copy", { exact: true }).click();
      await page.getByRole("button", { name: "Copy", exact: true }).click();
      const brief = await page.evaluate(() => navigator.clipboard.readText());
      assert(
        brief.includes(
          "https://github.com/hyodotdev/openiap-commerce-protocol-example",
        ),
      );
      assert(
        brief.includes(
          "https://github.com/hyodotdev/openiap/tree/main/packages/kit",
        ),
      );
      await page.waitForFunction(
        () =>
          document.head
            .querySelector('link[rel="canonical"]')
            ?.getAttribute("href") ===
          "https://openiap.dev/protocols/commerce/implementation",
      );
      assert.equal(await page.locator('head link[rel="canonical"]').count(), 1);
      assert.equal(
        await page.locator('head meta[name="description"]').count(),
        1,
      );
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
}

const isMain =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isMain) {
  main().catch((error) => {
    console.error("web-e2e: unexpected failure");
    console.error(error);
    process.exitCode = 1;
  });
}
