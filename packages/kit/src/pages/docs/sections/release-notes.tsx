import { DocsPage } from "../components/DocsPage";

// Hosted changes are grouped by deployment week; legacy entries stay dated.
interface ReleaseEntry {
  id: string;
  version?: string;
  date: string; // Deploy date, YYYY-MM-DD
  weekStart?: string; // Monday in Asia/Seoul
  pullRequests?: number[];
  tagline: string;
  items: Array<{
    kind: "feature" | "fix" | "security" | "ops" | "docs";
    topic?: string;
    text: string;
  }>;
}

const CHANGE_GROUPS = [
  { title: "Improvements", kinds: ["feature", "docs"] },
  { title: "Fixes and security", kinds: ["fix", "security"] },
  { title: "Operations", kinds: ["ops"] },
] as const;

const RELEASES: ReleaseEntry[] = [
  {
    id: "week-2026-12-28",
    weekStart: "2026-12-28",
    date: "2026-12-31",
    pullRequests: [664, 685],
    tagline:
      "Verify accepts Stripe and Paddle hosted checkouts and Microsoft Store add-ons in alpha, through /v1 and the Commerce Protocol, and external checkouts work for web and desktop apps that have no app store to report to. Also, verification follows the plan a subscriber has now, and projects can be set up for Crosstive apps.",
    items: [
      {
        kind: "feature",
        topic: "Verification",
        text: 'Alpha: run against Stripe and Paddle sandboxes and free Microsoft Store add-ons, not yet against a live payment. Store setup has a page for each. POST /v1/purchase/verify accepts store "stripe" with a Checkout Session id, "paddle" with a transaction id, and "microsoft" with the add-on\'s Store ID and Store ID keys the app makes from the new POST /v1/microsoft/service-tickets; the Store lists a subscription only by its Store ID, so that verdict is bound to storeProductId and carries no productId. IAPKit reads each purchase with the project\'s own credentials, set in the deployment\'s IAPKIT_DIRECT_STORES_CONFIG, and saves it with the dashboard, stats and purchase issues like the other stores. A full refund, a lost Stripe dispute or a standing Paddle chargeback makes a payment CANCELED, and a subscription follows the payment of its current period. With includeTransactionDetails, appAccountToken carries the account the store holds for the purchase: Stripe\'s metadata.accountId, else client_reference_id, Paddle\'s buyer-editable custom_data.accountId, or the publisherUserId in the Microsoft collections key; compare it with your own account before granting, and keep your own record of who started a Paddle transaction, since a session id or Store ID key verifies for whoever holds it. Service tickets take a publishable key only and have their own rate bucket. They get no subscription rows or commerce events yet.',
      },
      {
        kind: "feature",
        topic: "Commerce Protocol",
        text: "Alpha: verifyPurchase takes the same Stripe, Paddle and Microsoft Store evidence. bindPurchase links a Stripe or Paddle purchase to your user, and each entitlements read checks it with the store again, so a refund or an ended subscription removes the product. A Microsoft Store purchase cannot be linked, because IAPKit keeps no Store ID key to check it with later. Requests for the other stores are unchanged.",
      },
      {
        kind: "feature",
        topic: "Dashboard",
        text: "Project Settings says where Stripe, Paddle and Microsoft Store are set up, with a link to each setup page, including for a project that has no iOS or Android section. A user's timeline names each store as the Purchases tab does.",
      },
      {
        kind: "security",
        topic: "Verification",
        text: "POST /v1/purchase/verify refuses a secret openiap-kit_sk_ key on a request with an Origin header, answering 403 SECRET_KEY_NOT_ALLOWED, so a secret key pasted into a web page stops working there. Pages verify with a publishable key; backends, which send no Origin, are unchanged. Rotate a secret key that was ever sent from a page.",
      },
      {
        kind: "feature",
        topic: "External checkouts",
        text: 'Experimental: a checkout can leave out reporting and name its Stripe integration with integrationId. IAPKit verifies the payment, grants the entitlement, and applies refunds and lost disputes as before, sends no store report, and returns reportingStatus "not_required". The status read lists the Stripe invoices, refunds and disputes it could not verify in unverified, and a verify call retries them. The project needs no reporting profile or app ID. Requests that send reporting are unchanged.',
      },
      {
        kind: "security",
        topic: "Verification",
        text: "A Google Play plan change scheduled for the next renewal verifies as the current plan until the new one starts. Sending the scheduled plan as expectedProductId is refused until then, and a Play subscription without an expiry date is no longer valid.",
      },
      {
        kind: "security",
        topic: "Verification",
        text: "An App Store transaction that an upgrade replaced now returns isValid: false with the state CANCELED. Verify the transaction of the new plan instead.",
      },
      {
        kind: "security",
        topic: "Commerce Protocol",
        text: "The GraphQL endpoint accepts documents of up to 1,000 tokens and refuses aliases in introspection. The protocol's own documents and standard introspection queries are well within the limit.",
      },
      {
        kind: "feature",
        topic: "Dashboard",
        text: "The React Native choice for a new project now names Crosstive too. Apps built with crosstive-iap verify purchases with the same project and API key as React Native and Expo apps.",
      },
    ],
  },
  {
    id: "week-2026-12-21",
    weekStart: "2026-12-21",
    date: "2026-12-22",
    tagline:
      "A refund for an earlier period no longer ends a renewed subscription, a product sync keeps unsent edits, and dashboard list and form fixes.",
    items: [
      {
        kind: "fix",
        topic: "Entitlements",
        text: "An Apple refund for a period the subscription has already renewed past keeps the current period active. A refund that Apple later reverses for such a period leaves the current one unchanged too, including during a grace period or billing retry. The subscription.refunded and subscription.recovered webhooks still arrive; they carry no subscription snapshot in that case, because they are not about the current period. Choosing another plan during billing retry no longer restores access.",
      },
      {
        kind: "fix",
        topic: "Products",
        text: "A sync that pulls from the store no longer overwrites a dashboard edit that has not been pushed yet, while the subscription group, billing period and offers still follow the store. Editing a subscription keeps its stored billing period, and a price that is not a dollar amount is refused instead of being dropped. Apple prices use the exact price point when there is one, a product that needs a manual App Review step picks up its approval on the next pull, and a product already in a store keeps its type, except that a Play one-time product can still be marked consumable or not.",
      },
      {
        kind: "fix",
        topic: "Dashboard",
        text: "The purchases list applies its store, state and validity filters together and sorts only by the columns the current filters support. The subscriptions list stays on screen while a filter loads, and clearing a stored App Store Connect Key ID is refused instead of appearing to save. Settings keep what you are typing when an unrelated part of the project changes, errors show their own message instead of a wrapped one, and a project or organization name without Latin letters gets a working address.",
      },
      {
        kind: "fix",
        topic: "MCP server",
        text: "iapkit_inspect_state warns when the server's own address is a loopback URL, which a store cannot reach with webhooks. iapkit_revenue_analytics works for larger catalogs: a response can now be 16 MiB instead of 1 MiB.",
      },
      {
        kind: "fix",
        topic: "CLI",
        text: "Marking a product Removed with products create or products update now needs --yes, including from CLI versions already installed, because the next push deletes it from the store.",
      },
    ],
  },
  {
    id: "week-2026-12-14",
    weekStart: "2026-12-14",
    date: "2026-12-15",
    pullRequests: [660, 668, 669],
    tagline:
      "Create and update a whole product catalog from one file, charts and tables for IAPKit inside Claude and ChatGPT, named entitlements, promotional grants, offerings and a USD revenue estimate, a dashboard fix for translated pages, and a security update for IAPKit's sign-in library.",
    items: [
      {
        kind: "feature",
        topic: "Products",
        text: "A catalog file lists each product once with the stores it sells on. IAPKit checks the whole file at once, reports every problem with its path, and previews what it would create or update before it saves anything. Fields left out keep their stored values, and by default a push sends only the file's products and deletes nothing: product sync takes optional productIds and removeProductIds lists and selects only those rows. The CLI's --push-pending and MCP's pushPending also send the waiting rows they name with their action, such as delete:IOS:pro.yearly, so a deletion from the stores always has to be named. A product's optional baseLocale sets the language of its title and description for a new product, such as ko-KR instead of en-US. The CLI's catalog apply also uploads the App Review screenshot and pushes each store; see Products for the AI prompt that writes the file.",
      },
      {
        kind: "feature",
        topic: "MCP server",
        text: "New iapkit_get_catalog and iapkit_apply_catalog tools read the catalog as one file and plan or apply it from a chat. Applying pushes each store that is set up and has pending changes. The catalog read also returns each product's store status, including App Store Connect review states such as WAITING_FOR_REVIEW, which the dashboard now shows under each product's state. iapkit_get_catalog reads the catalog in pages with nextCursor, so a large catalog stays under the MCP response limit, and GET /v1/products/catalog takes the same limit and cursor parameters.",
      },
      {
        kind: "feature",
        topic: "MCP server",
        text: "Claude and ChatGPT now show revenue, user timelines, purchase issues, webhook deliveries and the product catalog as charts and tables under the reply. Their buttons open a timeline, re-sync a purchase, resend a webhook or preview a store sync as a dry run, each through the same tool and approval as the chat. Clients without MCP Apps support get the same data as text.",
      },
      {
        kind: "feature",
        topic: "MCP server",
        text: "Revenue analytics adds a daily total per currency for charts.",
      },
      {
        kind: "feature",
        topic: "Entitlements",
        text: "A project can name its access, such as pro, and list the subscription products that unlock it. The v2 entitlements read now adds the identifiers a user holds, so an app asks one question instead of tracking product ids. Manage them with /v2/entitlements, openiap kit entitlements, or the MCP tools.",
      },
      {
        kind: "feature",
        topic: "Entitlements",
        text: "Promotional grants give one user an entitlement without a purchase until a date you choose, for support credits, testers or access owed after an outage. They appear in the entitlements read, send no webhook, and are deleted by user erasure. A requestId makes retries safe. Claude and ChatGPT connections approved earlier get these tools after reconnecting.",
      },
      {
        kind: "feature",
        topic: "Offerings",
        text: "Offerings name the packages an app shows, such as monthly and annual, each with an optional iOS product, an optional Android product, or both. Apps read GET /v1/offerings with their publishable key and show the current one, so what they sell changes without a release.",
      },
      {
        kind: "feature",
        topic: "Analytics",
        text: "The revenue read can include the latest European Central Bank reference rates re-based on USD (usdRates=true), and the MCP revenue tool adds a USD estimate. Currencies without an ECB rate are left out and listed, and the estimate is empty until the first rates are saved.",
      },
      {
        kind: "fix",
        topic: "Dashboard",
        text: "A page the browser translates no longer falls to the error page when a button swaps its icon and label, as Continue with GitHub does when tapped.",
      },
      {
        kind: "security",
        topic: "Dependencies",
        text: "IAPKit moves to Convex Auth 0.0.100, which fixes the phone, password and email-code sign-in advisories GHSA-v5f6-vr9p-5pr6, GHSA-8294-qrgq-r2pw, GHSA-jrf4-9rqv-jq54, GHSA-m367-7cq4-92jj and GHSA-2rvq-qw9x-f762; the dashboard offers only GitHub sign-in, so the hosted service was not exposed.",
      },
      {
        kind: "docs",
        topic: "Self-hosting",
        text: "Operations lists which settings a self-hosted IAPKit requires and what each optional one turns on, and VITE_KIT_TELEMETRY_HOSTS turns on a self-hosted dashboard's own Sentry and Mixpanel.",
      },
      {
        kind: "ops",
        topic: "Error reporting",
        text: "A crash that reaches the dashboard's error page is now reported to IAPKit's error tracking.",
      },
    ],
  },
  {
    id: "week-2026-12-07",
    weekStart: "2026-12-07",
    date: "2026-12-07",
    pullRequests: [652, 662, 663],
    tagline:
      "Security updates for the IAPKit runtime image, its Convex libraries and the self-hosted MCP server.",
    items: [
      {
        kind: "security",
        topic: "Dependencies",
        text: "IAPKit moves to Convex 1.51.2 and convex-helpers 0.1.139, which fix GHSA-qw8j-4xj7-6f28 (DNS rebinding in Convex's anonymous local development mode) and GHSA-wpxp-gqx6-4p5w (a row-level security bypass in convex-helpers). IAPKit used neither feature, so the hosted service was not exposed.",
      },
      {
        kind: "security",
        topic: "Runtime image",
        text: "The runtime image moves to glibc 2.41-12+deb13u6, which fixes CVE-2026-136270, a privilege escalation through setuid programs. The IAPKit server runs as a non-root user in a distroless image.",
      },
      {
        kind: "security",
        topic: "Runtime image",
        text: "The IAPKit image now builds on a distroless base with OpenSSL 3.5.10, which fixes CVE-2026-107494 and CVE-2026-124709 in OpenSSL's QUIC stack. IAPKit never used that library, so the hosted service was not exposed. Self-hosted deployments get the fix on their next rebuild.",
      },
      {
        kind: "security",
        topic: "MCP server",
        text: "A local MCP server over HTTP sends the client's bearer key only to IAPKIT_BASE_URL, as it already did for the IAPKIT_API_KEY fallback. A tool call that names another baseUrl must pass its own apiKey. The hosted endpoint is unchanged.",
      },
    ],
  },
  {
    id: "week-2026-11-30",
    weekStart: "2026-11-30",
    date: "2026-12-04",
    pullRequests: [640, 641, 642, 649, 650],
    tagline:
      "Verify can return the account id an app set at checkout, so a backend can refuse a receipt that names another of its users, organizations get a read-only Viewer role, and security fixes cover product sync, webhooks, the replay guard and the self-hosted MCP server.",
    items: [
      {
        kind: "feature",
        topic: "Organization roles",
        text: "Organizations can add read-only Viewers, who see projects, products, purchases and subscriptions but change nothing. Members are now called Editors and keep what they could do. Owners and admins pick the role when they invite someone and can change it later in Settings.",
      },
      {
        kind: "feature",
        topic: "Verification",
        text: "With includeTransactionDetails, verify now also returns the account id the app set when it started the purchase: appAccountToken for Apple, read from the verified transaction, and obfuscatedAccountId for Google Play, as Play returns it for one-time products and subscriptions. It is absent when the purchase carries none. Responses without the flag are unchanged.",
      },
      {
        kind: "security",
        topic: "Products",
        text: "Only store sync links a product to its App Store Connect record. The product update call now ignores storeRef, and push sync confirms each in-app purchase or subscription belongs to the project's App Store app before it edits, reprices or deletes it, so a member can no longer point a product at another app's record.",
      },
      {
        kind: "security",
        topic: "Webhooks",
        text: "Store and Stripe notifications reach the backend only through the IAPKit server, which signs each one it forwards. A direct call to the backend is refused before any parsing, and notification bodies are held to 256 KB there as well.",
      },
      {
        kind: "security",
        topic: "Verification",
        text: "Changing expectedProductId no longer gets a replayed receipt past the replay guard: the guard counts each receipt once whatever product it names, and a wrong-product refusal still lets the right product through.",
      },
      {
        kind: "feature",
        topic: "Subscriptions",
        text: "Rows from the legacy /v1/subscriptions status and entitlements routes carry environment, Sandbox or Production, when it is known, so a backend can leave TestFlight and other sandbox subscriptions out. Who is entitled is unchanged.",
      },
      {
        kind: "security",
        topic: "MCP",
        text: "When you run the MCP server yourself over HTTP, a session answers only the key that opened it, each key holds at most 16 sessions, and a server bound beyond localhost ignores a tool's baseUrl. The hosted server at kit.openiap.dev already worked this way.",
      },
      {
        kind: "fix",
        topic: "MCP",
        text: "Opening kit.openiap.dev/mcp in a browser now shows the guide for connecting Claude or ChatGPT instead of an authorization error. Connectors and MCP clients get the same responses as before.",
      },
      {
        kind: "security",
        topic: "Dashboard",
        text: "The dashboard updates React Router to 7.18.7, which fixes a prototype pollution advisory and a cross-site scripting advisory.",
      },
      {
        kind: "security",
        topic: "Server",
        text: "The server's Convex client now runs on ws 8.23.1, which fixes a memory exhaustion advisory in WebSocket pong handling.",
      },
      {
        kind: "ops",
        topic: "Runtime image",
        text: "The IAPKit image now builds with Bun 1.4.5 on a newer distroless base that ships the zstd fix for CVE-2026-124851 itself, so the separate zstd patch layer is gone. Self-hosted deployments get both on their next rebuild.",
      },
    ],
  },
  {
    id: "week-2026-11-23",
    weekStart: "2026-11-23",
    date: "2026-11-29",
    pullRequests: [629, 630, 631, 632, 633, 635, 636],
    tagline:
      "Claude and ChatGPT connect to a project with a GitHub sign-in, the dashboard tells sandbox purchases from production ones, API keys get safer with final revocation and a last-used time, product API mistakes answer with documented errors instead of 500, and the IAPKit runtime image gets a security update.",
    items: [
      {
        kind: "security",
        topic: "API keys",
        text: "Revoking or regenerating an API key is final. The dashboard never offered a way back, but the key update call, which the CLI's keys update command uses, could switch a revoked key on again; it now refuses. Create a new key instead.",
      },
      {
        kind: "security",
        topic: "API keys",
        text: "The API keys page shows when each key last handled a request, updated about every ten minutes, so you can revoke keys nothing uses and notice use you did not expect. Recording starts with this release: a key not used since shows No use recorded.",
      },
      {
        kind: "security",
        topic: "API keys",
        text: "Key names are limited to 100 characters and descriptions to 500, and regenerating a key again no longer stacks another (Regenerated) on its name.",
      },
      {
        kind: "fix",
        topic: "Dashboard",
        text: "A long unbroken store error on the Orders page and a long product ID in the product sync failure list now wrap inside their cards instead of spilling out or hiding Dismiss.",
      },
      {
        kind: "security",
        topic: "Request isolation",
        text: "One caller's slow write can no longer hold up other projects. Each server sent its writes one at a time, so a large product save delayed every other write on it, including SDK user binding.",
      },
      {
        kind: "security",
        topic: "Runtime image",
        text: "The Debian zstd update fixes CVE-2026-124851. Self-hosted deployments should rebuild the IAPKit image.",
      },
      {
        kind: "fix",
        topic: "Product API errors",
        text: "Product create and state writes and sync starts, job reads and cancels answer an unknown secret key with 400 INVALID_API_KEY, a missing sync job with 404 NOT_FOUND, a missing product with 400 PRODUCT_NOT_FOUND, and a conflicting sync with 400 INVALID_INPUT. These returned 500 before. A CLI session project pointer sent as an API key now gets 403 INVALID_API_KEY on every /v1 and /v2 route.",
      },
      {
        kind: "feature",
        topic: "Claude and ChatGPT connectors",
        text: "Claude and ChatGPT connect to one project at https://kit.openiap.dev/mcp after a GitHub sign-in, read-only unless the owner or admin allows changes. The project's API keys page lists each connection with Disconnect.",
      },
      {
        kind: "docs",
        topic: "Claude and ChatGPT connectors",
        text: "The AI assistants guide walks through connecting Claude and ChatGPT step by step, with screenshots of each screen.",
      },
      {
        kind: "feature",
        topic: "Dashboard",
        text: "The Purchases list and purchase detail show Sandbox or Production for each purchase, including ones verified earlier, or Not reported when the store's response does not say, as with Meta Horizon.",
      },
      {
        kind: "feature",
        topic: "Meta Horizon",
        text: "Verify accepts sandbox on a Meta Horizon request: true shows the purchase as Sandbox instead of Not reported and false clears it; the app declares this label, Meta does not confirm it, and isValid and state are unchanged.",
      },
      {
        kind: "feature",
        topic: "Dashboard",
        text: "In the Purchases list, hovering a store icon names the store, and a purchase the store returned no product for reads Not reported instead of N/A.",
      },
      {
        kind: "feature",
        topic: "Dashboard",
        text: "Purchases, Subscriptions and Analytics each show their totals in one summary panel with filters in a single toolbar, Order lookup is one search bar, and project tabs and scrollbars are quieter.",
      },
      {
        kind: "feature",
        topic: "Dashboard",
        text: "The Orders, Analytics and Products tabs no longer carry a Beta label; Webhooks keeps it.",
      },
      {
        kind: "fix",
        topic: "Claude and ChatGPT connectors",
        text: "The hosted MCP server names the IAPKit icon, and kit.openiap.dev serves it as a PNG and favicon.ico, so connectors stop falling back to the OpenIAP icon.",
      },
      {
        kind: "security",
        topic: "Claude and ChatGPT connectors",
        text: "A connection request must name IAPKit's MCP server. One that named none was accepted, so a connector built for another MCP server could have asked for a token IAPKit accepts; the consent page now refuses it. Claude and ChatGPT already name it.",
      },
      {
        kind: "security",
        topic: "Claude and ChatGPT connectors",
        text: "A connector's tools run only as the project you approved. They take no apiKey argument, and webhook simulation, which posts to a key the caller names, stays with secret-key sessions.",
      },
      {
        kind: "security",
        topic: "Claude and ChatGPT connectors",
        text: "Tool results and errors that carry project data end with a note telling the assistant to treat product titles, user IDs and other values as data, not as instructions.",
      },
      {
        kind: "fix",
        topic: "Dashboard",
        text: "Dropdowns on the approval page and in the dashboard keep their arrow inside the field instead of against its edge.",
      },
    ],
  },
  {
    id: "week-2026-11-16",
    weekStart: "2026-11-16",
    date: "2026-11-17",
    pullRequests: [618, 619, 620],
    tagline:
      "Purchase rows no store recognized are deleted after 30 days, an unknown Google subscription state no longer counts as entitled, the backend moved to openiap.dev domains, and sponsorship runs through GitHub Sponsors only.",
    items: [
      {
        kind: "fix",
        topic: "Verification",
        text: "An acknowledged Google subscription in a state IAPKit does not know returns isValid false with state UNKNOWN. Before, it returned ENTITLED.",
      },
      {
        kind: "ops",
        topic: "Verification",
        text: "A purchase row for evidence no store recognized is deleted 30 days after the last such verdict: a Google token Play cannot find or that belongs to another package, an invalid Amazon receipt, or Meta success false. The dashboard's Total and Invalid counts drop with it. A row that held any other verdict, or is linked to a user, a Google order, or a subscription, is kept, as are rows saved before this change. Monthly usage is not lowered.",
      },
      {
        kind: "fix",
        topic: "Webhooks",
        text: "A receiver whose host resolves to several addresses keeps the rest of the 10-second deadline to answer once connected, instead of the short per-address connect slice. Commerce events caused by Amazon RVS reconciliation no longer carry sourceStoreEventId; events caused by a store notification still do.",
      },
      {
        kind: "ops",
        topic: "Webhooks",
        text: "Inbound store notification history is pruned to 30 days even when one hour brings more rows than a single cleanup batch.",
      },
      {
        kind: "security",
        topic: "Organization roles",
        text: "Organization members can no longer request upload URLs for project credentials and review screenshots. Owners and admins are unaffected.",
      },
      {
        kind: "feature",
        topic: "Sponsorship links",
        text: "When an organization sponsors OpenIAP on GitHub, the maintainer links the sponsorship to it, and IAPKit then sends that organization no sponsorship requests. Any tier or amount counts. The Usage page shows the linked sponsorship, and the request email now says to reply with the sponsoring account.",
      },
      {
        kind: "docs",
        topic: "Sponsorship",
        text: "The pricing page, usage page, operations guide, terms of service, and sponsorship request email now point only to GitHub Sponsors. OpenCollective no longer takes IAPKit sponsorship.",
      },
      {
        kind: "fix",
        topic: "Account deletion",
        text: "A deletion batch that fails retries after 1, 2, 4, and more minutes, then hourly until the deletion finishes. Before, the deletion stopped there and left the rest of the account in place.",
      },
      {
        kind: "docs",
        topic: "Privacy policy",
        text: "The privacy policy now lists the project data IAPKit stores (store credentials, the App Review screenshot, webhook destinations and their secrets), the user ID sent with purchases, store notifications, and Stripe external checkouts, and names Stripe as a provider. It states the 30-day retention for store notifications and for unrecognized purchase rows, and which rows are kept. Both it and the terms say you can delete your account on the Profile page.",
      },
      {
        kind: "ops",
        topic: "Backend domains",
        text: "The hosted Convex backend now serves its API at `api.openiap.dev` and sign-in at `auth.openiap.dev` instead of its default `convex.cloud` and `convex.site` addresses. Dashboard and CLI sessions from before the switch may need to sign in once more. Apps and SDKs are unaffected because they call `kit.openiap.dev`.",
      },
      {
        kind: "security",
        topic: "MCP server",
        text: "A local MCP server sends the IAPKIT_API_KEY fallback only to IAPKIT_BASE_URL. A tool call that names another baseUrl must pass its own apiKey. The hosted endpoint is unchanged.",
      },
      {
        kind: "feature",
        topic: "MCP server",
        text: "iapkit_setup accepts maui and returns an OpenIap.Maui example. Every setup example finishes the transaction after the grant, and the result adds a coverage sentence that links the purchase lifecycle guide.",
      },
      {
        kind: "docs",
        topic: "Verification",
        text: "The verification guides list the project-setup error codes for Apple and Google, the Amazon rejections that return 200 with isValid false, and the per-project verification budget of 600 burst and 10 requests per second.",
      },
      {
        kind: "docs",
        topic: "API reference",
        text: "The API reference covers the product state, delete, and sync-cancel routes, the user-erasure job read, the external checkout routes, the 92-day revenue range, and which routes return 400 or 403 INVALID_API_KEY for an unknown key.",
      },
    ],
  },
  {
    id: "week-2026-11-09",
    weekStart: "2026-11-09",
    date: "2026-11-09",
    pullRequests: [596, 602, 604, 606, 607, 608],
    tagline:
      "External checkouts that report Stripe payments to Apple and Google, and a security update for the IAPKit runtime image.",
    items: [
      {
        kind: "feature",
        topic: "External checkouts",
        text: "Your backend can register a Stripe checkout paid outside the stores. IAPKit verifies it from Stripe's signed webhook, grants the entitlement, and reports it to Apple's External Purchase Server API or Google Play Alternative Billing Only. One-time purchases and subscriptions are covered, including free trials, plan changes at once or at renewal, payments from the customer's credit balance, refunds, and lost disputes. A deployment turns it on per project with a reporting profile; the IAPKit README explains the setup.",
      },
      {
        kind: "security",
        topic: "Runtime image",
        text: "The Debian zlib update fixes CVE-2026-85091. Self-hosted deployments should rebuild the IAPKit image.",
      },
      {
        kind: "ops",
        topic: "Organization data",
        text: "Organization settings no longer show or store a billing email or tax ID, and the data left from the retired paid plans, including Stripe IDs and saved card details, is deleted. The hosted service has no paid plans. The schema no longer has these fields, so a self-hosted deployment that still holds them first runs the legacy billing migrations described in the README.",
      },
      {
        kind: "ops",
        topic: "Dashboard cleanup",
        text: 'The organization menu entry "Plan & Billing" is now "Usage" and opens the usage page directly. The schema no longer has four unused rate-limit fields left on older projects, so a self-hosted deployment that still holds them first runs the `removeUnusedProjectBucketFields` migration described in the README.',
      },
    ],
  },
  {
    id: "week-2026-11-02",
    weekStart: "2026-11-02",
    date: "2026-11-04",
    pullRequests: [586, 587],
    tagline:
      "A pricing page, one header across the site, docs that start with what IAPKit does, and a rejected receipt that gets the same answer when it comes back.",
    items: [
      {
        kind: "feature",
        topic: "Navigation",
        text: "The landing page, docs, blog and legal pages share one header, signed in or not; the blog no longer shows two. Every back link names the screen it returns to and goes there directly instead of following browser history. Signed in, the FAQ now opens instead of an “Organization not found” page.",
      },
      {
        kind: "feature",
        topic: "Design",
        text: "Cleaner, consistent spacing, type and buttons across every screen, and a shorter landing page shows where IAPKit sits in the OpenIAP Commerce Protocol.",
      },
      {
        kind: "feature",
        topic: "Pricing",
        text: "A new Pricing page explains how the hosted service stays free: sponsors keep it running, and organizations whose monthly subscription revenue reaches $8,000 and then $9,000 are asked to sponsor in stages. Purchase verification, store notifications and webhooks never stop at any stage.",
      },
      {
        kind: "docs",
        topic: "Docs",
        text: "The Introduction says what IAPKit does and which path fits your app, and the Quickstart ends with a purchase verified in your app. A new Commerce Protocol page lists the protocol endpoints IAPKit serves and the key each needs. Webhooks explains what your endpoint returns, how retries and secret rotation work, and which events each store sends.",
      },
      {
        kind: "fix",
        topic: "Verification",
        text: "A receipt with a final rejection (finalVerdict: true) in the last five minutes gets that rejection again, with the same state, instead of 429 REPEATED_FAILURE, and still without asking the store. A purchase flow restore right after launch no longer fails on an expired subscription the launch already checked.",
      },
      {
        kind: "docs",
        topic: "Purchase flow",
        text: "The purchase flow guide says a React Native or Expo restore skips the provider's restore and fails when a confirmation fails.",
      },
    ],
  },
  {
    id: "week-2026-10-26",
    weekStart: "2026-10-26",
    date: "2026-10-30",
    pullRequests: [564, 571, 570],
    tagline: "Terminal access, scoped automation and safe catalog previews.",
    items: [
      {
        kind: "feature",
        topic: "Queued verification",
        text: "Opt in to durable purchase verification with POST /v1/purchase/verification-jobs and read its result using the same API credential and random Idempotency-Key. Accepted work survives caller disconnects and server restarts, retries temporary failures and records a final verdict or processing failure. Existing synchronous SDK calls are unchanged; queue acceptance grants no access.",
      },
      {
        kind: "feature",
        topic: "CLI access",
        text: "Approve OpenIAP CLI logins in the browser and manage IAPKit from the terminal. Automation tokens support read, write or admin scopes, expiry and immediate revocation; organization roles still apply.",
      },
      {
        kind: "fix",
        topic: "Catalog sync",
        text: "Local catalog purge and Google Play pull previews leave local products unchanged. Applying changes requires explicit confirmation in the CLI. A sync that differs from the active job asks you to wait or cancel it instead of joining that job.",
      },
      {
        kind: "security",
        topic: "Runtime image",
        text: "Updates the runtime image to Debian 13 with the OpenSSL fix for CVE-2026-84782. Self-hosted deployments should rebuild their image.",
      },
    ],
  },
  {
    id: "week-2026-10-19",
    weekStart: "2026-10-19",
    date: "2026-10-24",
    pullRequests: [548, 550, 551, 558, 559],
    tagline:
      "API Keys dashboard readability, narrow-screen layout, the purchase flow guide for every framework, an analytics error fix, a Hono security update and machine health checks.",
    items: [
      {
        kind: "security",
        topic: "Request validation",
        text: "Request parsing and showcase validation use patched dependencies that prevent excessive memory use on malformed input.",
      },
      {
        kind: "docs",
        topic: "Purchase flow",
        text: "The purchase flow guide covers the flow every OpenIAP framework SDK now ships: one live flow per signed-in account that listens for purchases itself, confirms each with your backend, with IAPKit from the app, or on the device for iOS, finishes it, and recovers unfinished purchases on every store.",
      },
      {
        kind: "feature",
        topic: "Dashboard",
        text: "The API Keys list keeps each masked key on one line, uses consistent badges with aligned status, date and actions, and shows labeled cards with full actions on narrow screens. Long names and descriptions wrap readably, keyboard focus stays visible, and loading, empty and revoked states are unchanged.",
      },
      {
        kind: "fix",
        topic: "Dashboard",
        text: "Fixes the API Keys table scrolling sideways on laptop screens: Regenerate and Revoke stay in view, with a fixed-column table from 1280px and one compact list replacing the narrow-screen cards.",
      },
      {
        kind: "fix",
        topic: "Dashboard",
        text: "Project tabs fit beside the sidebar from 1280px and show a focus ring for keyboard users.",
      },
      {
        kind: "fix",
        topic: "Analytics",
        text: "Fixes a Mixpanel loading error on every page load in browsers that kept session replays from before replay was turned off; the dashboard now deletes those leftover replays from the browser.",
      },
      {
        kind: "security",
        topic: "Static files",
        text: "Updates Hono to 4.13.11 for GHSA-5r4p-p66f-jhc7. IAPKit serves only public files through the affected handler, so nothing was exposed.",
      },
      {
        kind: "ops",
        topic: "Availability",
        text: "Fly now checks each machine's /health endpoint and stops routing requests to one that fails it. During emergency host maintenance on October 23, about a third of requests timed out on one machine until it was replaced.",
      },
    ],
  },
  {
    id: "week-2026-10-12",
    weekStart: "2026-10-12",
    date: "2026-10-18",
    pullRequests: [523, 528, 532, 533, 537, 542, 544],
    tagline:
      "Amazon subscription lifecycle beta, purchase recovery tools, verified analytics and a security hardening pass.",
    items: [
      {
        kind: "ops",
        topic: "Analytics reads",
        text: "Revenue discovery now pages through historical inputs once and uses the existing run status for later ticks. New store events register their project atomically, avoiding repeated reads of signed webhook payloads. Rollup cadence, subscription expiry and late-event catch-up are unchanged. Edge budget guidance now accounts for every running or standby machine.",
      },
      {
        kind: "security",
        topic: "Organization consent",
        text: "Team invitations now wait for the invited account to accept before creating membership. Managers can withdraw pending invitations. Invitations can be declined, expire after seven days, and are checked again against the inviter's current permissions. Members can leave their organization in Settings; the last owner remains protected. Dashboard buttons and surfaces use the shared theme colors correctly.",
      },
      {
        kind: "feature",
        topic: "Verification",
        text: "Verify accepts includeTransactionDetails and returns the transaction ID, original transaction ID, expiry, environment, a correlation ID and whether a rejection is final (never for Meta Horizon or a Google subscription the store can still revive), to match a verification with commerce events. Responses without the flag are unchanged.",
      },
      {
        kind: "fix",
        topic: "Organization access",
        text: "Removing an organization member immediately stops that user's statistics query from reading the former organization's plan, usage and project count. A saved organization selection is checked against current membership, including profiles that already contain a stale selection. Organizations pending deletion no longer supply these statistics.",
      },
      {
        kind: "fix",
        topic: "Verification boundary",
        text: "Direct Convex verification actions and legacy aliases now require a short-lived proof from the admitted IAPKit server request. Public receipt verification still uses the same customer API keys and wire contract; service-source failures stay retryable. Self-hosted deployments must configure the private source credential in both services and use the coordinated rollout procedure.",
      },
      {
        kind: "ops",
        topic: "Deployment",
        text: "The locked Convex CLI fixes index checks that incorrectly required database-read permission during deployment. Scoped CI keys retain the documented code-deploy and environment-write permissions.",
      },
      {
        kind: "feature",
        topic: "Linking",
        text: "Secret-key bind-user links Apple and Google one-time purchases, including Google purchases awaiting acknowledgment, and returns a reason for each outcome. It never moves a purchase that another app user owns, and these links do not count toward the per-user link cap. An operator's secret-key rebind can move a one-time link; it reports notified: false, since one-time purchases send no commerce events.",
      },
      {
        kind: "security",
        topic: "Account access",
        text: "All subscription account reads and ownership binding now require a secret admin key, including legacy v1 and direct Convex calls. Publishable keys receive 403 INSUFFICIENT_SCOPE; legacy account paths containing a key return 410 LEGACY_ACCOUNT_ROUTE_RETIRED. Move shipped mobile helpers to an authenticated app backend using tokenless v2 reads. Never embed a secret key in the app. Authorized v1 server response fields are preserved and use no-store.",
      },
      {
        kind: "security",
        topic: "Test access",
        text: "V2 account reads accept an explicit production, sandbox or all environment filter and acknowledge it as environmentScope. Explicit filters exclude unknown historical environments; omission retains legacy mixed reads. The reference backend defaults to production-only access and applies its server-owned App Review/test-account allow-list during confirmation and later entitlement refresh. Missing verified environment or missing scope acknowledgement fails closed for retry instead of granting access.",
      },
      {
        kind: "feature",
        topic: "Purchase issues",
        text: "Verification and linking failures are recorded with a cause and correlation ID, viewable in the dashboard, secret-key routes and MCP. Product mismatches, pending payments and bind conflicts are kept per store-verified purchase and match its purchase page; other failures, including forged or unknown evidence, are counted per store and cause, so random input cannot flood the log.",
      },
      {
        kind: "feature",
        topic: "Operations",
        text: "Webhook deliveries keep their last 20 attempts and can be re-sent with the original event ID. Inbound store notifications are listed, and admins can re-sync an Apple or Google purchase or subscription from the store, using a rate limit separate from entitlement reads. A re-sync never repeats an access grant, and a store notification older than a re-sync keeps the re-synced state. Operator routes return 502 for store failures and 409 for deliveries that cannot be re-sent.",
      },
      {
        kind: "security",
        topic: "Dashboard",
        text: "Raw store evidence, subscription purchase tokens, inbound transaction IDs, raw delivery errors and destination descriptions are shown only to project owners and admins; members see a salted fingerprint, an error class or the destination host.",
      },
      {
        kind: "security",
        topic: "Privacy",
        text: "Session replay is disabled; event analytics remain enabled with identifying URL values redacted.",
      },
      {
        kind: "fix",
        topic: "Analytics",
        text: "Analytics, /v1/subscriptions/revenue and /v1/subscriptions/metrics now report production only by default, with a sandbox view on the dashboard and revenue route. Active totals no longer count a subscription twice when its state changes during a rollup. Stats rebuilds preserve active and grace-period totals through concurrent changes, linked-token merges and expiries; billing-period sync refreshes MRR. Free trials and refund reversals no longer count as revenue, billing recoveries count as renewals, refunds count once with store-reported amounts subtracted, churn counts only paid access that ended, Google plan changes are not new subscriptions or churn (immediate-charge changes count as renewals at list price), Apple promotional, offer-code and win-back offers are not trials, and an Apple resubscribe counts as a renewal unless it is the first charge after a lapsed trial.",
      },
      {
        kind: "ops",
        topic: "Analytics API",
        text: "/v1/subscriptions/revenue returns production data unless environment=sandbox is passed. newSubs, renewals, refunds, revenueMicros and activeSubs follow the corrected definitions, and the new expirations field counts paid access that ended; the Analytics page lists each change. Subscription metrics expose freshness and capped-scan flags; the dashboard hides incomplete headline totals and keeps its query range stable through live refreshes. Dashboard trial totals label partial recorded coverage and leave unknown values blank. MCP trial and paid-charge totals exclude rows without trial splits, report null when no rows qualify, and describe partial coverage per group. Missing refund amounts leave refunded and net totals unavailable in both views; recorded zeroes stay zero. An unknown API key on /v1/subscriptions/revenue or /v1/subscriptions/metrics now gets 400 INVALID_API_KEY, as documented, instead of empty results.",
      },
      {
        kind: "feature",
        topic: "Analytics",
        text: "Trial starts, trial conversions and direct paid starts are counted separately, with monthly retention and realized LTV cohorts. Bounded month-end and day-end access evidence preserves lapses, refunds and token replacements. Apple receipts first verified after expiry preserve their dated purchase-to-expiry period without granting current access; missing history shows as unavailable instead of a fabricated zero or retention rate. The dashboard and MCP label cohorts as project-wide within the selected environment and currency; date, product and platform filters apply only to daily metrics. Each metric shows, per environment, whether data is not collected, still processing or a real zero.",
      },
      {
        kind: "feature",
        topic: "Client payloads",
        text: "Client payloads have drafts, a preview of the exact app response, version history and rollback. A draft saved against an older version must be rebased before it can be published, API keys never see author emails, and history shows payloads published before it existed.",
      },
      {
        kind: "docs",
        topic: "Purchase flow",
        text: "A new Purchase flow guide splits the work between the SDK, IAPKit and your backend, with a tested reference handler.",
      },
      {
        kind: "fix",
        topic: "Google verification",
        text: "Google purchase verification and store-enriched subscription notifications preserve Sandbox or Production from verified store markers, allowing apps to isolate test purchases and lifecycle updates.",
      },
      {
        kind: "feature",
        topic: "Amazon subscriptions",
        text: "Signed Amazon RTN notifications refresh RVS before updating subscriptions. Configure the optional topic ARN and existing store lifecycle URL.",
      },
      {
        kind: "fix",
        topic: "Amazon subscriptions",
        text: "RVS verification and rechecks keep purchase and subscription state consistent. Disabling auto-renew retains verified access; renewalDate does not imply expiry.",
      },
      {
        kind: "ops",
        topic: "Amazon subscriptions",
        text: "Live SNS delivery and LAT renewal, cancellation, elapsed expiry and server entitlement revocation remain unverified. App Tester does not certify these transitions.",
      },
      {
        kind: "docs",
        topic: "Release history",
        text: "Updates deployed in the same week share one release entry, with related changes grouped by topic.",
      },
      {
        kind: "fix",
        topic: "Apple subscriptions",
        text: "Non-renewing passes no longer count as active subscriptions, including rows recorded before this fix; dashboard subscriber counts and MRR drop them once the daily stats recompute completes for the project. Grace periods are unaffected. Verifying an older renewal no longer rolls a subscription back to that period, and a verification fetched before a refund no longer undoes it. Verify responses are unchanged.",
      },
      {
        kind: "fix",
        topic: "Verification",
        text: "A Google Play, App Store (including its certificate checks) or Meta Horizon outage returns 503 with Retry-After and keeps the last confirmed purchase result instead of recording an invalid one.",
      },
      {
        kind: "security",
        topic: "Verification",
        text: "Failed App Store verifications are no longer stored as invalid purchases, so a forged JWS cannot overwrite or flood purchase records. Google Play errors no longer echo upstream or internal text.",
      },
      {
        kind: "fix",
        topic: "Rate limits",
        text: "One flooding IP no longer drains an app's per-key budget. Secret-key admin routes now share the limits of their URL-key forms.",
      },
      {
        kind: "security",
        topic: "Rate limits",
        text: "Verifications that fail IAPKit's own checks, such as an Apple JWS for another app or a store the project has not configured, return their own error without using the project's verification budget.",
      },
      {
        kind: "security",
        topic: "Headers",
        text: "Responses send nosniff, a referrer policy and HSTS in production, pages cannot be framed, and the /v1 API reference runs in a sandboxed origin that cannot read dashboard sign-in data.",
      },
      {
        kind: "security",
        topic: "Dashboard",
        text: "Only owners and admins can upload .p8 keys or change bundle and package IDs, App Store keys, and Amazon or Horizon secrets. Admins can no longer remove an owner.",
      },
      {
        kind: "fix",
        topic: "Dashboard",
        text: "A .p8 upload must be a P-256 private key and replaces the project's previous key. Verification signs with the key Settings shows, then with an organization key, preferring one with the same key ID, never another organization's. Cancelling a queued product sync frees the platform at once, and a sync that never starts expires.",
      },
      {
        kind: "security",
        topic: "Sign-in",
        text: "GitHub sign-in matches an existing account only by an email GitHub has verified. Profile records can no longer be written from the client.",
      },
      {
        kind: "security",
        topic: "MCP",
        text: "The hosted endpoint confirms the secret key before opening a session, always calls IAPKit itself, refuses redirects and bounds request and response sizes. One project holds at most 16 sessions, and a full table closes its least recently used session instead of refusing new ones.",
      },
      {
        kind: "security",
        topic: "MCP",
        text: "Local iapkit-mcp-http binds 127.0.0.1, rejects unknown Host headers, and requires a bearer on every request instead of using IAPKIT_API_KEY.",
      },
      {
        kind: "fix",
        topic: "MCP",
        text: "iapkit_manage_product rejects action disable with guidance. It previously marked the product Removed, which the next push sync deletes from the store.",
      },
      {
        kind: "ops",
        topic: "Commerce Protocol",
        text: "IAPKit passes the stricter conformance run: unknown store evidence is never bound for any store, and error extensions carry no evidence or internals.",
      },
    ],
  },
  {
    id: "week-2026-10-05",
    weekStart: "2026-10-05",
    date: "2026-10-11",
    pullRequests: [515, 520],
    tagline: "Verified Apple environments and clearer Amazon testing limits.",
    items: [
      {
        kind: "fix",
        topic: "Apple verification",
        text: "Apple receipt verification returns its verified Sandbox or Production environment, allowing apps to check provenance before finishing a transaction.",
      },
      {
        kind: "security",
        topic: "Sign-in",
        text: "Rejects invalid refresh-token and OAuth verifier IDs and redacts sensitive OAuth debug logs.",
      },
      {
        kind: "docs",
        topic: "Amazon testing",
        text: "Amazon testing guidance distinguishes App Tester simulation from Live App Testing. Renewal, timed expiry and server revocation remain unverified; discussion #522 records the follow-up criteria.",
      },
    ],
  },
  {
    id: "hosted-2026-08-27",
    date: "2026-08-27",
    tagline: "One offer-code flow across current OpenIAP SDKs.",
    items: [
      {
        kind: "docs",
        text: "The current SDK releases expose one openRedeemOfferCode call across Apple and Google. Keep purchase listeners active and verify redeemed transactions through the existing IAPKit flow.",
      },
      {
        kind: "docs",
        text: "Replace presentCodeRedemptionSheetIOS and openRedeemOfferCodeAndroid with openRedeemOfferCode before the platform-specific methods are removed in client-protocol@1.0.0.",
      },
    ],
  },
  {
    id: "hosted-2026-08-19",
    date: "2026-08-19",
    tagline: "Clearer product guidance and a complete operator reference.",
    items: [
      {
        kind: "docs",
        text: "IAPKit is now positioned consistently as optional OpenIAP infrastructure, with new guides for Amazon RVS, order lookup, store webhooks, version compatibility, fair use, and hosted-service data processing.",
      },
      {
        kind: "fix",
        text: "Creating an organization now opens its real dashboard instead of navigating to a removed onboarding route.",
      },
    ],
  },
  {
    id: "hosted-2026-08-16",
    date: "2026-08-16",
    tagline: "More reliable sign-in and post-deploy migrations.",
    items: [
      {
        kind: "fix",
        text: "A rejected email OTP or magic-link attempt no longer consumes the code, so users can correct the attempt without requesting another message.",
      },
      {
        kind: "ops",
        text: "Repeated migration starts now detect an already-running migration and return without competing with its active batches.",
      },
    ],
  },
  {
    id: "hosted-2026-08-15",
    date: "2026-08-15",
    tagline: "A smaller, pinned production container.",
    items: [
      {
        kind: "security",
        text: "The hosted runtime now uses a digest-pinned distroless Debian 12 image as a non-root user. The Bun build image is pinned by digest as well, reducing mutable supply-chain inputs and unnecessary runtime tools.",
      },
    ],
  },
  {
    id: "hosted-2026-08-14",
    date: "2026-08-14",
    tagline: "Project credential cards stay usable on narrow screens.",
    items: [
      {
        kind: "fix",
        text: "Long Apple and Google credential filenames, status text, and download or delete actions now wrap inside their Settings cards instead of overflowing on small screens.",
      },
    ],
  },
  {
    id: "hosted-2026-08-13",
    date: "2026-08-13",
    tagline:
      "Verify responses stay decodable by app builds compiled against an older SDK.",
    items: [
      {
        kind: "fix",
        text: "Every /v1/purchase/verify response is now validated against the published schema before it is sent. A value outside that schema is degraded rather than emitted: an unpublished state becomes UNKNOWN and an unreadable productId, environment, or clientPayload is dropped. isValid is never rewritten, so a metadata change cannot revoke an entitlement, and a verdict that cannot be made contract-valid returns 500 instead of a body no SDK can trust.",
      },
      {
        kind: "fix",
        text: "SDKs no longer fail a confirmed purchase over optional metadata. environment is forwarded as the opaque String the Client Protocol declares instead of being re-checked against Sandbox/Production, and a client payload whose format this build predates is dropped rather than thrown. The store echo and isValid typing stay strict.",
      },
      {
        kind: "ops",
        text: "The purchase-state, client-payload-format, and verify-store enums are declared in kit's Convex layer, its OpenAPI response docs, and the GraphQL schema every SDK generates from. bun audit:kit-contract compares all three and gates both CI and this deploy, so a kit-only enum change can no longer reach published apps unnoticed.",
      },
      {
        kind: "security",
        text: "The MCP endpoint now requires a secret project key, caps sessions, and applies source and process rate limits. Product tools return typed cursor pagination so assistants can traverse bounded catalog pages safely.",
      },
      {
        kind: "docs",
        text: "Version Compatibility documents what IAPKit guarantees to an app compiled against an older SDK: responses are additive, a breaking change would ship as /v2 while /v1 keeps serving, and unrecognised optional values degrade. Gate entitlement on isValid, treat state as a label, and never reject a verification because a value is unrecognised.",
      },
    ],
  },
  {
    id: "hosted-2026-08-13-entitlements",
    date: "2026-08-13",
    tagline:
      "Entitlement defects found by the new behavioral conformance suite.",
    items: [
      {
        kind: "fix",
        text: "A versioned behavioral conformance suite now binds protocol behaviors to real implementations, and the entitlement defects that binding surfaced are fixed. The type and API-surface contract was already drift-gated, but nothing verified what a declared symbol actually did.",
      },
    ],
  },
  {
    id: "hosted-2026-08-12",
    date: "2026-08-12",
    tagline:
      "Store verification integrity across Amazon, Horizon, and raw REST.",
    items: [
      {
        kind: "security",
        text: "Amazon RVS now requires an explicit project-level sandbox opt-in and carries first-class Sandbox / Production provenance, expected-product binding, and strict receipt identity and response validation. A bounded purchase-row reconciler preserves authoritative state across transient failures.",
      },
      {
        kind: "fix",
        text: "Raw REST verification persists only strict boolean verdicts and keeps the last confirmed snapshot across a transient or malformed store response. The unfinished Meta Horizon subscription reconciler is retired and its legacy synthetic metrics source quarantined.",
      },
      {
        kind: "feature",
        text: "Amazon expectedProductId and environment are wired through the GraphQL SSOT into Apple, Google, and every framework SDK, preserving published Kotlin constructor compatibility. Amazon and Horizon purchase counters were added with bounded migration support for existing self-hosted rows.",
      },
      {
        kind: "ops",
        text: "The Convex verifier tree is included in coverage behind separate server (90%) and Convex (48%) gates.",
      },
    ],
  },
  {
    id: "hosted-2026-08-11",
    date: "2026-08-11",
    tagline: "Production deploys verify their Convex target first.",
    items: [
      {
        kind: "ops",
        text: "The production deploy script verifies it is pointed at the production Convex deployment before publishing, and refuses a development target.",
      },
    ],
  },
  {
    id: "hosted-2026-08-07",
    date: "2026-08-07",
    tagline: "Product sync, verification, and MCP session correctness.",
    items: [
      {
        kind: "fix",
        text: "Google Play product sync converts the authored price into every Play region and writes each local currency, and reads before masked updates so existing regions, purchase options, and console-authored locales survive. App Store Connect sync, localized listings, and sales regions received the matching corrections.",
      },
      {
        kind: "fix",
        text: "MCP session routing and webhook lifecycle processing were corrected. This is phase 2 of the webhook idempotency work; later phases wait on legacy rows aging past the retention window.",
      },
    ],
  },
  {
    id: "hosted-2026-08-05",
    date: "2026-08-05",
    tagline: "Read-only order lookup for customer inquiries.",
    items: [
      {
        kind: "feature",
        text: "Paste an Apple or Google order id from a customer receipt and the dashboard returns the full order, plus current subscription status for subscription orders. Lookups are proxied live to the store APIs using the credentials the project already configured for verification; nothing is persisted or logged.",
      },
      {
        kind: "security",
        text: "Order lookup is gated on a dashboard session and organization membership and never accepts an API key. It is operator tooling, not part of the public /v1 surface.",
      },
    ],
  },
  {
    id: "hosted-2026-08-02",
    date: "2026-08-02",
    tagline: "Hosted capacity safeguards and safer Google Play catalog sync.",
    items: [
      {
        kind: "ops",
        text: "Verification now has bounded per-key, source-IP, and process concurrency in addition to rate and replay limits. Saturated requests return SERVICE_BUSY with Retry-After instead of queueing unbounded work, and capacity rejections do not consume replay budget.",
      },
      {
        kind: "fix",
        text: "Google Play one-time product sync now uses the canonical API path and maps Active, Draft, and Removed from purchase-option state. Missing or future store states fail closed instead of becoming sellable.",
      },
      {
        kind: "docs",
        text: "Hosted validation is documented as free shared infrastructure under fair-use safeguards, with explicit capacity planning and self-hosting guidance instead of paid plan quotas.",
      },
    ],
  },
  {
    id: "hosted-2026-07-31",
    date: "2026-07-31",
    tagline: "Deployments expose their public contract and revision safely.",
    items: [
      {
        kind: "ops",
        text: "GET /health now returns the v1 API contract, public Git revision, allowlisted environment, and timestamp without touching Convex or a store. Rolling shutdown drains in-flight API requests before exit.",
      },
    ],
  },
  {
    id: "hosted-2026-07-30",
    date: "2026-07-30",
    tagline: "Android package names preserve store identity exactly.",
    items: [
      {
        kind: "fix",
        text: "Project settings preserve the exact case of a Google Play package name and allow capitalization-only corrections. Changing a saved project to a different package identity remains blocked.",
      },
    ],
  },
  {
    id: "hosted-2026-07-28",
    date: "2026-07-28",
    tagline:
      "Conditional entitlement snapshots replace continuous app event streams.",
    items: [
      {
        kind: "feature",
        text: "Publishable-key subscription status and entitlement reads now return API-key, route, user, and content-scoped ETags. Matching If-None-Match requests return a body-free 304 after Convex supplies a database-invalidated row snapshot and Fly reevaluates expiry with its own current clock; secret-key responses remain no-store without an ETag.",
      },
      {
        kind: "ops",
        text: "Snapshot reads remain mutation-free, use the project-user-updated index, support 200 subscription rows with one bounded overflow probe, and fail closed instead of returning partial entitlements. Existing API-key, source-IP, and process rate limits still run before Convex.",
      },
      {
        kind: "docs",
        text: "The supported replacement for the removed outbound SSE feature is persisted snapshot state plus raw-HTTP conditional refresh on cold start, stale foreground, or explicit user action—not a raw webhook feed, WebSocket, long poll, or continuous timer. Offline fallback must have an app-defined maximum stale age.",
      },
    ],
  },
  {
    id: "hosted-2026-07-25",
    date: "2026-07-25",
    tagline:
      "Scoped mobile/admin keys, programmable client payloads, and safer operations.",
    items: [
      {
        kind: "security",
        text: "Projects now issue publishable openiap-kit_pk_ keys for shipped apps and secret openiap-kit_sk_ keys for MCP, CI, catalog writes, analytics, and store sync. Existing unclassified keys remain publishable so prior mobile builds keep verifying without gaining admin access.",
      },
      {
        kind: "security",
        text: "Secret keys are accepted only through Authorization headers. Secret-key-in-URL compatibility requests return 410, and rotating or deleting scoped keys can no longer reactivate the deprecated projects.apiKey fallback.",
      },
      {
        kind: "feature",
        text: "Secret-key REST and MCP automation can read, create, replace, and remove per-product TOML, JSON, or text client payloads. Editor-state reads expose the durable expectedVersion after deletion, and version conflicts retain their safe revision details.",
      },
      {
        kind: "feature",
        text: "Product client payloads remain public app-readable configuration: purchase verification or product reads can return them when explicitly requested, with a 16 KiB decoded UTF-8 limit and a bounded JSON envelope that still accepts fully escaped text.",
      },
      {
        kind: "ops",
        text: "Every public catalog is now cursor-paginated at 25 items by default and 50 maximum. Public API and store-webhook ingress use API-key, source-IP, process-wide, and weighted payload-page limits in bounded TTL/LRU memory before Convex, without adding a per-request usage mutation.",
      },
      {
        kind: "feature",
        text: "Direct payload reads now support project/key/product-scoped ETags and body-free 304 responses. React Native IAP and Expo IAP can persist the payload body, version, and ETag through an AsyncStorage-compatible cache and revalidate only on explicit refresh.",
      },
      {
        kind: "security",
        text: "Breaking SDK change: IAPKit keeps inbound Apple ASN v2 and Google RTDN processing but removes the outbound project event stream, replay queries, SDK webhook clients and hooks, and public generated webhook-event types. Apps use bounded verification and scoped reads; a developer backend owns any APNs or FCM delivery.",
      },
      {
        kind: "fix",
        text: "Apple ASN, Google RTDN, and Horizon reconciliation use source-aware lifecycle-event identity, preventing matching identifiers from colliding across projects or store sources.",
      },
      {
        kind: "feature",
        text: "App Store Connect push sync can validate and reuse a project review screenshot, prepare current IAP and subscription versions, and resume bounded review submissions with explicit manual-action states for Apple's first-IAP cases.",
      },
    ],
  },
  {
    id: "v1.2.0",
    version: "1.2.0",
    date: "2026-04-22",
    tagline: "IAPKit joins OpenIAP. Validation and analytics are now free.",
    items: [
      {
        kind: "feature",
        text: "IAPKit is now an OpenIAP project. Receipt validation and analytics are free for every developer, no credit card required.",
      },
      {
        kind: "feature",
        text: "Community sponsorship replaces paid validation plans. If your team or company depends on IAPKit, support the project at openiap.dev/sponsors.",
      },
      {
        kind: "ops",
        text: "AI-assisted workflows may later use separate usage-based pricing because model token costs are real infrastructure costs.",
      },
      {
        kind: "feature",
        text: "Domain migration: IAPKit now lives at kit.openiap.dev. The legacy iapkit.com domain will expire at the end of 2026 — update your bookmarks and production API endpoints.",
      },
      {
        kind: "feature",
        text: "Previous paying customers were migrated to free validation access automatically. Any remaining balance was refunded in full.",
      },
      {
        kind: "ops",
        text: "Dropped Stripe + paid validation plans. Dashboard now has a single 'Usage' tab that shows monthly verifications and a sponsor nudge.",
      },
      {
        kind: "fix",
        text: "getOrganizationReceiptStats no longer walks project records — denormalized organizationId + by_organization index on purchaseStats removes the read-bytes limit warning seen on orgs with large Horizon/iOS config payloads.",
      },
    ],
  },
  {
    id: "v1.1.0",
    version: "1.1.0",
    date: "2026-04-21",
    tagline: "Production hardening, Meta Horizon support, in-dashboard docs.",
    items: [
      {
        kind: "feature",
        text: 'Meta Horizon (Quest / VR) receipt validation: new `{ store: "horizon", userId, sku }` variant on /v1/purchase/verify, server-side verify via Meta Graph API verify_entitlement.',
      },
      {
        kind: "feature",
        text: "Project Settings: Horizon configuration sub-section inside the Android Configuration card, gated by a checkbox.",
      },
      {
        kind: "security",
        text: "Horizon App Secret is now write-only on the wire. `getProject` omits it server-side; the dashboard shows 'Configured ✓ / Replace' instead of a prefilled password field.",
      },
      {
        kind: "feature",
        text: "In-dashboard documentation site (/docs) — replaces the external link for signed-in users.",
      },
      {
        kind: "feature",
        text: "Per-API-key rate limiting on /v1/purchase/verify (600-request burst, 10 req/sec steady) with X-RateLimit-* headers.",
      },
      {
        kind: "feature",
        text: "Structured request logging: one JSON line per verify with correlation id, hashed key, store, isValid, state, durationMs, statusCode.",
      },
      {
        kind: "feature",
        text: "Input size limits: request body ≤ 32 KB, jws ≤ 16 KB, purchaseToken ≤ 2 KB, userId/sku ≤ 256 — rejected at the edge before upstream store calls.",
      },
      {
        kind: "feature",
        text: "Google Play verify_purchase calls now auto-retry transient 5xx + network errors with exponential backoff. 4xx still fails fast.",
      },
      {
        kind: "feature",
        text: "GET /health endpoint returns { ok: true } without hitting Convex.",
      },
      {
        kind: "ops",
        text: "Graceful shutdown via SIGTERM/SIGINT → Bun.serve().stop() drains in-flight verifies before the process exits. Fly.io deploys no longer cut connections mid-verify.",
      },
      {
        kind: "ops",
        text: "Sentry wired on both server (@sentry/bun) and SPA (@sentry/react) as separate projects. Default tracesSampleRate lowered to 0.05; /health transactions dropped.",
      },
      {
        kind: "fix",
        text: "Meta `grant_time` normalized to milliseconds on ingestion so it matches Apple `purchaseDate` / Google `purchaseDate` persisted units.",
      },
      {
        kind: "ops",
        text: "Project Settings page: fixed nested scroll that caused empty dark space below the last card.",
      },
      {
        kind: "docs",
        text: "Release notes, API reference, per-store setup guides, operations runbook all ship inside the dashboard.",
      },
    ],
  },
  {
    id: "v1.0.0",
    version: "1.0.0",
    date: "2024-10-05",
    tagline: "Initial public release.",
    items: [
      {
        kind: "feature",
        text: "Apple StoreKit 2 JWS receipt verification with App Store Server API integration.",
      },
      {
        kind: "feature",
        text: "Google Play purchase token verification via Android Publisher v3 (products + subscriptionsv2).",
      },
      {
        kind: "feature",
        text: "Multi-tenant dashboard: organizations, projects, per-project API keys.",
      },
      {
        kind: "feature",
        text: "Stripe billing — Developer / Pro / Enterprise tiers with monthly request quotas.",
      },
      {
        kind: "feature",
        text: "Email OTP (Resend) + GitHub OAuth sign-in via @convex-dev/auth.",
      },
      {
        kind: "feature",
        text: "OpenAPI spec auto-generated by hono-openapi, Redoc served at /v1.",
      },
      {
        kind: "feature",
        text: "Harmonized purchase state lifecycle across Apple + Google (ENTITLED / PENDING / CANCELED / …).",
      },
    ],
  },
];

const LATEST_RELEASE_ID = RELEASES[0].id;

export default function ReleaseNotesPage() {
  return (
    <DocsPage
      slug="release-notes"
      title="Release notes"
      description="Weekly hosted changes, newest first."
    >
      <p>
        Hosted IAPKit changes are grouped into Monday–Sunday weeks in Korea
        time. Later changes in the same week update that entry, grouped by
        topic. Weeks without deployed changes are omitted. Older dated entries
        remain available for reference.
      </p>

      <nav
        aria-label="Release index"
        className="my-8 rounded-lg border border-border bg-card/30 p-4"
      >
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Jump to week or release
        </div>
        <ul className="flex flex-wrap gap-2 text-sm">
          {RELEASES.map((release) => (
            <li key={release.id}>
              <a
                href={`#${release.id}`}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 font-mono text-xs hover:border-primary/50 hover:text-primary"
              >
                <span className="font-semibold">
                  {release.version
                    ? `v${release.version}`
                    : formatDate(release.weekStart ?? release.date)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-6 space-y-6">
        {RELEASES.map((release) => (
          <section key={release.id} id={release.id} className="scroll-mt-8">
            <details
              open={release.id === LATEST_RELEASE_ID}
              className="group rounded-lg border border-border bg-card/30 open:bg-card/50"
            >
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-3 border-b border-transparent px-4 py-3 group-open:border-border [&::-webkit-details-marker]:hidden">
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-3">
                  <span className="font-mono text-lg font-bold">
                    {release.version
                      ? `v${release.version}`
                      : release.weekStart
                        ? "Week of"
                        : "Hosted update"}
                  </span>
                  <time
                    dateTime={release.weekStart ?? release.date}
                    className="text-sm text-muted-foreground"
                  >
                    {formatDate(release.weekStart ?? release.date)}
                  </time>
                  <span className="text-sm text-muted-foreground">
                    — {release.tagline}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  <span className="group-open:hidden">Expand</span>
                  <span className="hidden group-open:inline">Collapse</span>
                </span>
              </summary>
              <div className="space-y-5 px-4 py-4">
                {releaseGroups(release).map(({ title, items }) => {
                  if (!items.length) return null;
                  return (
                    <section key={title}>
                      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
                      <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/90">
                        {items.map((item, index) => (
                          <li key={index}>{item.text}</li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
                {release.pullRequests && (
                  <p className="flex flex-wrap gap-3 text-sm">
                    {release.pullRequests.map((number) => (
                      <a
                        key={number}
                        href={`https://github.com/hyodotdev/openiap/pull/${number}`}
                        className="text-primary underline underline-offset-4"
                      >
                        PR #{number}
                      </a>
                    ))}
                  </p>
                )}
              </div>
            </details>
          </section>
        ))}
      </div>
    </DocsPage>
  );
}

function releaseGroups(release: ReleaseEntry) {
  if (release.weekStart) {
    const topics = [...new Set(release.items.map((item) => item.topic))];
    return topics.map((topic) => ({
      title: topic ?? "Other updates",
      items: release.items.filter((item) => item.topic === topic),
    }));
  }
  return CHANGE_GROUPS.map((group) => ({
    title: group.title,
    items: release.items.filter((item) =>
      group.kinds.some((kind) => kind === item.kind),
    ),
  }));
}

function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
