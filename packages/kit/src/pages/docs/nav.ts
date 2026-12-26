// Single source of truth for docs navigation. Each entry is a
// section with optional children; the router + sidebar both read from
// here, so adding a page is one object in this tree plus the matching
// route component.

export interface DocsNavEntry {
  /** URL slug under `/docs` (empty string = index/introduction). */
  slug: string;
  /** Short label for the sidebar. */
  title: string;
  /** One-line description for sub-section hover / landing tiles. */
  summary?: string;
  /** Release stage shown next to the title; omit for a stable page. */
  badge?: "Alpha";
  /** Child entries — nested once; deeper nesting would be a smell. */
  children?: DocsNavEntry[];
}

export const DOCS_NAV: DocsNavEntry[] = [
  {
    slug: "",
    title: "Introduction",
    summary: "What IAPKit is and when to use it.",
  },
  {
    slug: "quickstart",
    title: "Quickstart",
    summary: "From sign-up to a purchase verified in your app.",
  },
  {
    slug: "projects",
    title: "Projects & API keys",
    summary: "Managing projects, issuing keys, scoping access.",
  },
  {
    slug: "products",
    title: "Products & client payloads",
    summary: "Store catalog sync and public app-readable product rules.",
  },
  {
    slug: "orders",
    title: "Order lookup",
    summary: "Read-only Apple and Google order support tooling.",
  },
  {
    slug: "verification",
    title: "Store setup",
    summary: "Per-store configuration for managed receipt validation.",
    children: [
      {
        slug: "verification/apple",
        title: "Apple App Store",
        summary: "Bundle ID, Apple ID, Issuer/Key ID, .p8 upload.",
      },
      {
        slug: "verification/google",
        title: "Google Play",
        summary: "Package name, service account JSON, permissions.",
      },
      {
        slug: "verification/horizon",
        title: "Meta Horizon",
        summary: "App ID + App Secret for Quest entitlement checks.",
      },
      {
        slug: "verification/amazon",
        title: "Amazon Appstore",
        summary: "RVS, signed SNS lifecycle delivery, and testing limits.",
      },
      {
        slug: "verification/stripe",
        title: "Stripe",
        summary: "Restricted key and product metadata for Checkout Sessions.",
        badge: "Alpha",
      },
      {
        slug: "verification/paddle",
        title: "Paddle",
        summary: "API key and price custom data for Paddle transactions.",
        badge: "Alpha",
      },
      {
        slug: "verification/microsoft",
        title: "Microsoft Store",
        summary: "Entra credentials and Store ID keys for Windows add-ons.",
        badge: "Alpha",
      },
    ],
  },
  {
    slug: "api",
    title: "API reference",
    summary:
      "Purchase verification, user-scoped subscription snapshots, responses, and errors.",
  },
  {
    slug: "purchase-flow",
    title: "Purchase flow",
    summary:
      "Backend-confirmed purchases: verify, link, grant once, then finish.",
  },
  {
    slug: "compatibility",
    title: "Version compatibility",
    summary: "How hosted /v1 responses remain safe for older app builds.",
  },
  {
    slug: "analytics",
    title: "Analytics",
    summary: "Revenue / MRR / churn dashboard — requires webhook integration.",
  },
  {
    slug: "webhooks",
    title: "Webhooks",
    summary: "Store notifications in, signed events out to your backend.",
  },
  {
    slug: "commerce-protocol",
    title: "Commerce Protocol endpoint",
    summary:
      "/commerce/v1: the open protocol surface, its keys, and when to use it.",
  },
  {
    slug: "operations",
    title: "Operations",
    summary: "Rate limits, correlation IDs, /health, structured logs.",
  },
  {
    slug: "ai-assistants",
    title: "AI assistants",
    summary: "llms.txt, MCP, and AI agent plugin setup.",
    children: [
      {
        slug: "ai-assistants/codex-plugin",
        title: "Codex plugin",
        summary:
          "Kit endpoint and key reference; full MCP guide lives in OpenIAP docs.",
      },
      {
        slug: "ai-assistants/claude-plugin",
        title: "Claude Code plugin",
        summary:
          "Kit endpoint and key reference; full MCP guide lives in OpenIAP docs.",
      },
    ],
  },
  {
    slug: "release-notes",
    title: "Release notes",
    summary: "Weekly hosted changes, with related updates grouped together.",
  },
];

/** Flatten the tree so the router can enumerate all renderable pages. */
export function flattenDocsNav(
  entries: DocsNavEntry[] = DOCS_NAV,
): DocsNavEntry[] {
  const flat: DocsNavEntry[] = [];
  for (const entry of entries) {
    flat.push(entry);
    if (entry.children) {
      flat.push(...flattenDocsNav(entry.children));
    }
  }
  return flat;
}
