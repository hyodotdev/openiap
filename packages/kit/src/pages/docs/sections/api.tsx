import { Link } from "react-router-dom";

import { AlphaCallout } from "../components/AlphaCallout";
import { Callout } from "../components/Callout";
import { CodeBlock } from "../components/CodeBlock";
import { DocsPage } from "../components/DocsPage";
import { VerificationJobsReference } from "./api-verification-jobs";

export default function ApiReferencePage() {
  return (
    <DocsPage
      slug="api"
      title="API reference"
      description="Purchase verification and user-scoped subscription snapshots — requests, responses, errors, headers."
    >
      <p>
        IAPKit exposes one core purchase-verification endpoint for your app:{" "}
        <code> POST /v1/purchase/verify</code>. Webhooks, subscription state,
        and{" "}
        <Link to="/docs/products" className="text-primary underline">
          product-catalog operations
        </Link>{" "}
        live on separate project-scoped surfaces. The v1 OpenAPI spec is served
        at{" "}
        <a
          href="/v1"
          className="text-primary underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          /v1
        </a>{" "}
        (Redoc UI on this deployment) and{" "}
        <a
          href="/v1/openapi"
          className="text-primary underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          /v1/openapi
        </a>{" "}
        (raw JSON). The secret-only, tokenless account API is documented at{" "}
        <a
          href="/v2/openapi"
          className="text-primary underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          /v2/openapi
        </a>
        .
      </p>

      <h2 className="mt-8 text-2xl font-semibold">Authentication</h2>
      <p>
        Every purchase-verification request must include a publishable Bearer
        API key:
      </p>
      <CodeBlock title="Authorization header" language="http">
        {`Authorization: Bearer openiap-kit_pk_<your-publishable-key>`}
      </CodeBlock>
      <p>
        Missing header → <code>401 MISSING_API_KEY</code>. Wrong scheme or
        malformed key → <code>403 INVALID_API_KEY</code>.
      </p>
      <p>
        In the default mobile-direct flow, your app sends the restricted
        publishable key to IAPKit as the managed validation service. A secret
        key is unnecessary for verification and must never be embedded in a
        mobile app. If you proxy calls through your own backend, that backend
        can still use a publishable key unless it also performs administrative
        operations.
      </p>
      <p>
        Account-level status, entitlement, and erasure operations live under
        <code> /v2/subscriptions/*</code>. They require a secret admin key and
        must be called by your authenticated backend, never by a mobile app.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">
        POST <span className="font-mono">/v1/purchase/verify</span>
      </h2>
      <p>
        The body is a tagged union discriminated on <code>store</code>. IAPKit
        dispatches to the matching verification pipeline based on that tag.
      </p>

      <h3 className="mt-6 text-lg font-semibold">Apple variant</h3>
      {/* These blocks use `language="javascript"` because the // line
          notes (size caps) aren't legal JSON — Prism's JSON lexer
          chokes on them. JavaScript happily parses the same tokens
          and still highlights strings / numbers / keywords. */}
      <CodeBlock language="javascript">
        {`{
  "store": "apple",
  "jws": "eyJhbGciOi...",      // JWS token from StoreKit 2 (≤ 16,000 chars)
  "expectedProductId": "premium_monthly" // optional match guard
}`}
      </CodeBlock>

      <h3 className="mt-6 text-lg font-semibold">Google variant</h3>
      <CodeBlock language="javascript">
        {`{
  "store": "google",
  "purchaseToken": "ljhjpg...", // Play purchase token (≤ 2,000 chars)
  "expectedProductId": "premium_monthly" // optional match guard
}`}
      </CodeBlock>

      <h3 className="mt-6 text-lg font-semibold">Meta Horizon variant</h3>
      <CodeBlock language="javascript">
        {`{
  "store": "horizon",
  "userId": "1234567890",       // Oculus user id  (≤ 256 chars)
  "sku": "coin_pack_100",       // add-on SKU      (≤ 256 chars)
  "sandbox": true               // optional label: true shows Sandbox, false clears it
}`}
      </CodeBlock>

      <h3 className="mt-6 text-lg font-semibold">Amazon Appstore variant</h3>
      <CodeBlock language="javascript">
        {`{
  "store": "amazon",
  "userId": "amzn1.account.ABC123",        // Amazon user id   (≤ 512 chars)
  "receiptId": "amzn1.receipt.ABC123",     // Amazon receipt id (≤ 4,096 chars)
  "sandbox": true,                         // requires project opt-in
  "expectedProductId": "premium_monthly"  // optional match guard
}`}
      </CodeBlock>

      <Callout kind="warning" title="Amazon sandbox is an explicit opt-in">
        <p>
          Enable <strong>Allow Amazon App Tester / RVS Cloud Sandbox</strong> in
          project settings before sending <code>sandbox: true</code>. Amazon
          accepts any non-empty shared secret in Cloud Sandbox, so IAPKit keeps
          it disabled by default and never sends your production shared secret
          to the sandbox endpoint.
        </p>
      </Callout>

      <h3 className="mt-6 text-lg font-semibold">
        Stripe, Paddle and Microsoft Store variants
      </h3>
      <AlphaCallout />
      <p>
        Setup, states and error codes per store:{" "}
        <Link to="/docs/verification/stripe" className="text-primary underline">
          Stripe
        </Link>
        ,{" "}
        <Link to="/docs/verification/paddle" className="text-primary underline">
          Paddle
        </Link>
        ,{" "}
        <Link
          to="/docs/verification/microsoft"
          className="text-primary underline"
        >
          Microsoft Store
        </Link>
        .
      </p>
      <CodeBlock language="javascript">
        {`{ "store": "stripe", "checkoutSessionId": "cs_test_..." }
{ "store": "paddle", "transactionId": "txn_..." }
{
  "store": "microsoft",
  "productId": "premium_monthly",   // your add-on's product id
  "storeProductId": "9ABCDEFGHJKL", // the add-on's 12-character Store ID
  "collectionsKey": "eyJ...",       // Store ID key from GetCustomerCollectionsIdAsync
  "purchaseKey": "eyJ..."           // subscriptions: from GetCustomerPurchaseIdAsync
}`}
      </CodeBlock>
      <p>
        The app sends the product ids from its own catalog and leaves out a
        field it does not have rather than sending <code>null</code>. IAPKit
        reads the purchase with the project&apos;s own Stripe, Paddle or
        Microsoft Store credentials, so the id only points at it. A purchase of
        another product than <code>expectedProductId</code> (Stripe, Paddle) or{" "}
        <code>productId</code> (Microsoft Store) is <code>INAUTHENTIC</code>. A
        Stripe or Paddle purchase that names no product is too, but only when
        the request has <code>expectedProductId</code>; without it the verdict
        carries no <code>productId</code>, so send it. The Microsoft Store lists
        a subscription only by its Store ID, so that verdict is bound to{" "}
        <code>storeProductId</code> and carries no <code>productId</code>. A
        Microsoft Store ID key is made on the device from the tickets{" "}
        <code>POST /v1/microsoft/service-tickets</code> returns, and IAPKit
        never saves it with a purchase. The Microsoft Store has no sandbox, so
        its <code>environment</code> is always <code>Production</code>. Grant
        once per <code>transactionId</code> (sent with{" "}
        <code>includeTransactionDetails: true</code>), and only to the account{" "}
        <code>appAccountToken</code> names. Re-verifying answers the current
        state, which changes on a renewal, expiry, refund, revocation or
        restore, so apply the current state and <code>expiresAt</code> every
        time. Paddle&apos;s <code>appAccountToken</code> is buyer-editable and
        can only rule a purchase out, so grant a Paddle purchase from your own
        record of which account started the transaction (see Transaction
        identifiers below). A lost chargeback or Stripe dispute, like a full
        refund, makes a payment <code>CANCELED</code>; an open dispute leaves it
        as it is. These stores send no notifications yet, so they get no
        subscription rows or commerce events. Both routes answer browsers (CORS,
        any origin, no credentials), so a web or WebView app can call them with
        a publishable key; a secret key sent with an <code>Origin</code> header
        is refused with <code>403 SECRET_KEY_NOT_ALLOWED</code>, and the tickets
        route takes a publishable key only.
      </p>

      <Callout kind="note" title="Malformed inputs stop at the edge">
        <p>
          The JSON body is capped at 32 KB before parsing. Every string field is
          then validated server-side for non-empty + per-field length bounds.
          Oversized fields return <code>400 INVALID_INPUT</code>; oversized
          request bodies return <code>413 PAYLOAD_TOO_LARGE</code>. Neither path
          calls Apple / Google / Horizon / Amazon, so malformed clients don't
          burn your upstream quota.
        </p>
      </Callout>

      <h2 className="mt-10 text-2xl font-semibold">Success response</h2>
      <CodeBlock title="200 OK" language="json">
        {`{
  "store": "amazon",
  "isValid": true,
  "state": "ENTITLED",
  "productId": "premium_monthly",
  "environment": "Sandbox"
}`}
      </CodeBlock>

      <p>
        Grant or fulfill only when <code>isValid === true</code>, the harmonized{" "}
        <code>state</code> permits that operation, and the store-verified{" "}
        <code>productId</code> is present and matches the product your app
        expected. A Microsoft Store subscription is the one exception: its
        verdict carries no <code>productId</code> and is bound to the{" "}
        <code>storeProductId</code> you sent, so grant the product that Store ID
        belongs to. For Meta Horizon, <code>productId</code> is the SKU IAPKit
        checked. Apple, Google and Amazon responses also carry{" "}
        <code>environment</code> as <code>Sandbox</code> or{" "}
        <code>Production</code> when it is known. A Meta Horizon response
        carries <code>environment: &quot;Sandbox&quot;</code> only when that
        request set <code>sandbox: true</code>; it is{" "}
        <Link
          to="/docs/verification/horizon#sandbox-purchases"
          className="text-primary underline"
        >
          the app&apos;s own label, not a store verdict
        </Link>
        . A caller-supplied Amazon <code>expectedProductId</code> mismatch
        returns <code>INAUTHENTIC</code> without changing the persisted RVS
        verdict.
      </p>
      <p>
        Active Amazon purchase rows become due for another RVS check after 48
        hours. This is a scheduling cadence, not a completion guarantee: the
        worker handles at most 20 rows per five-minute tick (5,760/day, or
        17,280 over 72 hours before failures), and backlog or retries add delay.
        Request starts remain below Amazon&apos;s 10 TPS polling ceiling. A
        non-null <code>cancelDate</code> is authoritative loss of access; a past{" "}
        <code>renewalDate</code> alone is not treated as expiry. These checks
        refresh purchase snapshots and canonical Amazon subscription state
        together. Signed RTN adds lifecycle context after a fresh RVS check; see
        the <Link to="/docs/verification/amazon">Amazon setup guide</Link>.
      </p>
      <p>
        Apple and Google requests that explicitly send{" "}
        <code>includeClientPayload: true</code> may also receive a top-level{" "}
        <code>clientPayload</code>. IAPKit adds it only when the receipt is
        valid, the store returns a verified product ID, and that exact
        platform/product has a payload. Default requests, invalid responses,
        missing payloads, Horizon, and Amazon omit the field.
      </p>
      <CodeBlock title="Optional Apple payload request" language="json">
        {`{
  "store": "apple",
  "jws": "eyJhbGciOi...",
  "includeClientPayload": true
}`}
      </CodeBlock>
      <CodeBlock title="Opt-in enriched response" language="json">
        {`{
  "store": "apple",
  "isValid": true,
  "state": "ENTITLED",
  "productId": "premium_monthly",
  "clientPayload": {
    "format": "toml",
    "body": "[access]\\nmax_items = 10",
    "version": 3,
    "updatedAt": 1784160000000
  }
}`}
      </CodeBlock>
      <Callout kind="warning" title="Payloads are not secrets or entitlements">
        <p>
          Client payloads are public app-readable data. Never place credentials
          or server-only rules in them, and never grant access from payload
          contents alone. Check <code>isValid</code>, the purchase{" "}
          <code>state</code>, and the store-verified <code>productId</code>, and
          require that ID to match the product your app expected.
        </p>
      </Callout>
      <h3 className="mt-6 text-lg font-semibold">Transaction identifiers</h3>
      <p>
        Send <code>includeTransactionDetails: true</code> to match a
        verification with the{" "}
        <Link to="/docs/webhooks" className="text-primary underline">
          commerce events
        </Link>{" "}
        your backend receives. The response then adds these fields. A field the
        store does not supply is absent; without the flag the response is
        unchanged. Horizon and Amazon return only{" "}
        <code>commerceEnvironment</code> (Amazon), <code>correlationId</code>{" "}
        and, on a rejection, <code>finalVerdict</code>.
      </p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <code>transactionId</code> — Apple <code>transactionId</code> or the
          Google Play order id. A Play purchase token is never returned here.
          Stripe: the PaymentIntent, or the Checkout Session for a subscription.
          Paddle: the transaction. Microsoft Store: the collection item&apos;s
          transaction, or the recurrence for a subscription.
        </li>
        <li>
          <code>originalTransactionId</code> — Apple: the first transaction of
          the purchase or subscription chain. Stripe and Paddle: the
          subscription id, for a subscription only. Microsoft Store: the
          collection item id of a durable, or the recurrence id of a
          subscription; a consumable has none.
        </li>
        <li>
          <code>expiresAt</code> — epoch milliseconds when the verified
          subscription period ends: Apple, Google, the Stripe or Paddle
          subscription&apos;s current period, or the Microsoft Store
          recurrence&apos;s expiration (or an add-on&apos;s real end date).
          During an Apple grace period, events report the later grace deadline
          instead.
        </li>
        <li>
          <code>appAccountToken</code> — the account the app tied to the
          purchase. Apple: the <code>appAccountToken</code> the app set when it
          started the purchase, read from the verified transaction. Stripe: the
          Checkout Session&apos;s <code>metadata.accountId</code>, else its{" "}
          <code>client_reference_id</code>; set it when your server creates the
          session, since a Payment Link takes <code>client_reference_id</code>{" "}
          from its URL. Paddle: <code>custom_data.accountId</code> on the
          transaction, else its subscription; the buyer can edit{" "}
          <code>custom_data</code> in Paddle.js, so it can only rule a purchase
          out, and your server needs its own record of which account started the
          transaction. Microsoft Store: the <code>publisherUserId</code> the app
          passed to <code>GetCustomerCollectionsIdAsync</code>, read from the
          collections key the Store just accepted.
        </li>
        <li>
          <code>obfuscatedAccountId</code> — Google Play only: the{" "}
          <code>obfuscatedAccountId</code> the app set when it started the
          purchase, as Play returns it. Compare either one with the account your
          backend expects before granting, so a receipt naming another of your
          users is refused. This matters most for Stripe and Microsoft: a
          Checkout Session id appears in success URLs and history, and a Store
          ID key works for whoever holds it for 30 days, so the verdict alone
          does not say whose purchase it is. Grant once per{" "}
          <code>transactionId</code>.
        </li>
        <li>
          <code>commerceEnvironment</code> — <code>production</code> or{" "}
          <code>sandbox</code>, the event spelling. <code>environment</code>{" "}
          keeps its <code>Production</code> / <code>Sandbox</code> spelling.
        </li>
        <li>
          <code>correlationId</code> — this request&apos;s{" "}
          <code>X-Correlation-Id</code>.
        </li>
        <li>
          <code>finalVerdict</code> — only when <code>isValid</code> is{" "}
          <code>false</code>. <code>true</code> when the rejection is settled
          and a retry of the same evidence returns the same answer:{" "}
          <code>EXPIRED</code>, <code>CANCELED</code>, <code>INAUTHENTIC</code>{" "}
          (including an <code>expectedProductId</code> mismatch),{" "}
          <code>CONSUMED</code>, or a Google token reported revoked. Stop
          retrying those. <code>false</code> when it may still change, such as a
          transient <code>UNKNOWN</code> or <code>PENDING</code>; a Google
          subscription on hold, paused, or in grace, which is{" "}
          <code>EXPIRED</code> once its period ends but returns on the same
          token when the user fixes payment or resumes; a Stripe or Paddle
          subscription that has not ended, a Paddle chargeback, which Paddle can
          reverse, and a Microsoft Store add-on, which the user can buy again;
          and every Horizon rejection: Meta checks current ownership, so the
          user can buy right after. Apple can still reverse a refund: the same
          transaction then verifies as valid, and a subscription also gets a
          commerce event.
        </li>
      </ul>
      <CodeBlock title="Opt-in transaction identifiers" language="json">
        {`{
  "store": "apple",
  "isValid": true,
  "state": "ENTITLED",
  "productId": "premium_monthly",
  "environment": "Production",
  "transactionId": "2000000912345678",
  "originalTransactionId": "2000000900000001",
  "expiresAt": 1784160000000,
  "commerceEnvironment": "production",
  "correlationId": "6ebb9c9e-2e6e-4f9a-9bf2-4a6a9d5f9d20"
}`}
      </CodeBlock>

      <Callout kind="note" title="Purchase rows are verification snapshots">
        <p>
          Calling <code>finishTransaction</code> updates the app and store; it
          does not mutate an earlier IAPKit response. On Android, verify first,
          finish the valid purchase, then verify the token again if the
          Purchases log must reflect <code>ENTITLED</code> instead of{" "}
          <code>PENDING_ACKNOWLEDGMENT</code>. Use subscription status,
          entitlements, and store webhooks for current subscription lifecycle
          state. Periodically reverify purchases when their latest store state
          matters.
        </p>
      </Callout>
      <p>
        If your own backend keeps an entitlement ledger, do not trust a
        client-provided product id. Send <code>expectedProductId</code> with the
        Apple, Google, or Amazon request. IAPKit compares it against the
        store-verified <code>productId</code> and returns{" "}
        <code>isValid: false</code> with <code>state: "INAUTHENTIC"</code> on
        mismatch.
      </p>

      <VerificationJobsReference />

      <h2 className="mt-10 text-2xl font-semibold">
        Read account access through your backend
      </h2>
      <p>
        Apple and Google lifecycle webhooks update IAPKit&apos;s canonical
        subscription snapshot. IAPKit signs lifecycle events and sends them only
        to backends you register (see{" "}
        <Link to="/docs/webhooks" className="text-primary underline">
          Webhooks
        </Link>
        ); it keeps no SSE, WebSocket, or long-poll connection to apps. Your
        authenticated backend reads the tokenless v2 snapshot when the app needs
        an access decision.
      </p>
      <ol className="list-decimal space-y-1 pl-6">
        <li>Authenticate the app user on your backend.</li>
        <li>
          Resolve the opaque IAPKit <code>userId</code> from that session. Do
          not trust a user ID supplied independently by the client.
        </li>
        <li>
          Call <code>GET /v2/subscriptions/entitlements</code> with a secret key
          stored only on the backend.
        </li>
        <li>
          Return only the access decision or tokenless fields the app needs.
          Coalesce concurrent reads and use a bounded, project-and-user-scoped
          cache if necessary.
        </li>
      </ol>
      <CodeBlock
        title="Authenticated backend entitlement read"
        language="typescript"
      >
        {`async function entitlementsForSession(sessionToken: string) {
  const user = await authenticateSession(sessionToken);
  if (!user) throw new Error("Unauthenticated");

  const response = await fetch(
    \`https://kit.openiap.dev/v2/subscriptions/entitlements?userId=\${encodeURIComponent(user.iapkitUserId)}&environment=production\`,
    {
      headers: {
        Authorization: \`Bearer \${process.env.IAPKIT_SECRET_KEY}\`,
      },
    },
  );
  if (!response.ok) throw new Error("Entitlement lookup failed");

  const snapshot = await response.json();
  if (snapshot.environmentScope !== "production") {
    throw new Error("IAPKit did not acknowledge production-only access");
  }
  return {
    productIds: snapshot.productIds,
    subscriptions: snapshot.subscriptions.map(
      ({ productId, state, expiresAt }: {
        productId: string;
        state: string;
        expiresAt?: number;
      }) => ({ productId, state, expiresAt }),
    ),
  };
}`}
      </CodeBlock>
      <Callout kind="note" title="Legacy account helpers require migration">
        <p>
          Account paths used by shipped mobile helpers now return{" "}
          <code>410 LEGACY_ACCOUNT_ROUTE_RETIRED</code>. Move them to your
          authenticated backend using tokenless v2 reads. Canonical v1 server
          responses remain available with a secret admin key; publishable keys
          receive <code>403 INSUFFICIENT_SCOPE</code>. Their{" "}
          <code>/v1/subscriptions/status</code> and{" "}
          <code>/v1/subscriptions/entitlements</code> rows include Sandbox
          (TestFlight) purchases, which carry{" "}
          <code>environment: &quot;Sandbox&quot;</code> so a backend can exclude
          them.
        </p>
        <p>
          A user snapshot supports up to 200 subscription rows. IAPKit reads one
          additional indexed row only to detect overflow and returns{" "}
          <code>400 ENTITLEMENT_SNAPSHOT_TOO_LARGE</code> instead of exposing a
          partial entitlement set.
        </p>
      </Callout>
      <p>
        Both v2 account reads accept an optional server-selected{" "}
        <code>environment=production|sandbox|all</code>. Explicit scopes filter
        before access selection: production excludes test rows; sandbox selects
        Sandbox or Xcode; all includes known environments. Unknown historical
        environments are excluded until store verification records one.
        Responses acknowledge an explicit scope as <code>environmentScope</code>
        ; check it before trusting results from an older server. Omitting the
        parameter preserves legacy mixed reads. Choose test access from your
        authenticated account policy, including approved App Review accounts.
      </p>
      <h3 id="entitlements-and-grants" className="mt-8 text-xl font-semibold">
        Entitlements and promotional grants
      </h3>
      <p>
        An entitlement names access, such as <code>pro</code>, and lists the
        products that unlock it, so an app asks one question instead of tracking
        product ids. A user holds it while a subscription to any listed product
        is active; one-time purchases do not count yet. Define one with{" "}
        <code>PUT /v2/entitlements/pro</code> and the body{" "}
        <code>{`{ "productIds": ["pro.monthly", "pro.yearly"] }`}</code>. The
        entitlements read then adds <code>entitlements</code>, the identifiers
        the user holds, and <code>grants</code>, their active promotional
        grants.
      </p>
      <p>
        A promotional grant gives one user a defined entitlement without a
        purchase until <code>expiresAt</code>, for a support credit, a tester,
        or access you owe after a store outage.{" "}
        <code>POST /v2/entitlements/grants</code> takes <code>userId</code>,{" "}
        <code>entitlement</code>, <code>expiresAt</code> (epoch milliseconds, at
        most 100 years ahead) and an optional <code>reason</code>. Pass a{" "}
        <code>requestId</code> of your own and reuse it when retrying: a retry
        returns the grant already made, even one revoked since, instead of
        giving access again. Revoking a grant ends its access at once. Grants
        apply in every <code>environment</code> scope, send no webhook, stay out
        of the Commerce Protocol endpoint and revenue analytics, and are deleted
        by user erasure. The CLI (<code>openiap kit entitlements</code>,{" "}
        <code>openiap kit grants</code>) and the MCP tools do the same.
      </p>
      <h3 id="offerings" className="mt-8 text-xl font-semibold">
        Offerings
      </h3>
      <p>
        An offering is a named list of packages an app shows, such as a
        paywall&apos;s <code>monthly</code> and <code>annual</code>, and each
        package names the iOS and Android product to sell. The app reads{" "}
        <code>GET /v1/offerings</code> with the publishable key it ships and
        shows <code>current</code>, so you can change what it sells without a
        release. Save one with <code>PUT /v2/offerings/default</code> and{" "}
        <code>{`{ "packages": [{ "identifier": "monthly", "ios": "pro.monthly", "android": "pro_monthly" }], "current": true }`}</code>
        . The first offering is current; current moves only when you choose
        another, so an app always has one to show while any exist. IAPKit stores
        the list only: which offering a user sees, and the paywall itself, stay
        in your app.
      </p>
      <Callout
        kind="warning"
        title="Backend-protected content stays server-authoritative"
      >
        <p>
          Authenticate the user before selecting the IAPKit user ID. Paid
          content and APIs should use the backend&apos;s entitlement decision,
          and the developer-owned backend also owns any optional APNs or FCM
          push.
        </p>
        <p>
          Persist only the tokenless fields the UI needs. Never forward the
          IAPKit secret key or an unrestricted account lookup to the app.
        </p>
      </Callout>

      <h2 className="mt-10 text-2xl font-semibold">
        Subscription identity fields
      </h2>
      <p>
        Subscription state endpoints under v1 keep the legacy{" "}
        <code>purchaseToken</code> field for the stable store identity. On
        Google this is the Play purchase token. On iOS this is the StoreKit{" "}
        <code>originalTransactionId</code> (falling back to{" "}
        <code>transactionId</code>), not the raw JWS. iOS rows also expose{" "}
        <code>originalTransactionId</code> explicitly.
      </p>
      <p>
        The v2 status and entitlement responses omit both store-identity fields.
        Use v1 administrative listings only for store reconciliation that
        actually requires a token.
      </p>
      <p>
        Administrative subscription endpoints require{" "}
        <code>Authorization: Bearer openiap-kit_sk_...</code>. IAPKit never
        accepts a secret key in a URL — a secret key in a path returns{" "}
        <code>410 SECRET_API_KEY_IN_URL</code>. Account lookup and binding URLs
        containing a publishable key are retired too. Verification, catalog and
        public payload reads keep their documented mobile transports.
      </p>
      <CodeBlock title="iOS subscription row" language="json">
        {`{
  "platform": "IOS",
  "purchaseToken": "2000001177054625",
  "originalTransactionId": "2000001177054625"
}`}
      </CodeBlock>
      <p>
        Send the raw StoreKit JWS only to verification or user-binding endpoints
        that explicitly ask for a JWS. Do not log or publish JWS values.
      </p>

      <p>
        <code>state</code> has two distinct vocabularies. The table below is the
        verification vocabulary returned by <code>/v1/purchase/verify</code>.
        The subscription snapshot endpoints use a lifecycle vocabulary instead —{" "}
        <code>Active</code>, <code>InGracePeriod</code>,{" "}
        <code>InBillingRetry</code>, <code>Expired</code>, <code>Revoked</code>,{" "}
        <code>Refunded</code>, <code>Paused</code>, <code>Unknown</code> — so
        gating a snapshot on <code>state === &quot;ENTITLED&quot;</code> never
        matches.
      </p>

      <div className="my-4 overflow-x-auto rounded-lg border border-border">
        <table className="min-w-2xl w-full text-sm">
          <thead className="bg-muted/40">
            <tr>
              <th className="px-3 py-2 text-left font-medium">State</th>
              <th className="px-3 py-2 text-left font-medium">Meaning</th>
              <th className="px-3 py-2 text-center font-medium">isValid</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-sm">
            <tr>
              <td className="px-3 py-2 font-mono text-xs">ENTITLED</td>
              <td className="px-3 py-2">Paid, not refunded, access granted.</td>
              <td className="px-3 py-2 text-center">true</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                PENDING_ACKNOWLEDGMENT
              </td>
              <td className="px-3 py-2">
                Valid Google Play purchase still awaiting acknowledgment or
                consumption.
              </td>
              <td className="px-3 py-2 text-center">true</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">READY_TO_CONSUME</td>
              <td className="px-3 py-2">
                Apple, Amazon, or catalog-known Google consumable ready for
                durable fulfillment, or a developer-managed Microsoft Store
                consumable until the app reports it fulfilled. Store-managed
                Microsoft consumables are not verified.
              </td>
              <td className="px-3 py-2 text-center">true</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">PENDING</td>
              <td className="px-3 py-2">
                In progress or awaiting confirmation.
              </td>
              <td className="px-3 py-2 text-center">false</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">CONSUMED</td>
              <td className="px-3 py-2">
                Consumable already fulfilled (Google Play).
              </td>
              <td className="px-3 py-2 text-center">false</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">CANCELED</td>
              <td className="px-3 py-2">Refunded, revoked, or cancelled.</td>
              <td className="px-3 py-2 text-center">false</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">EXPIRED</td>
              <td className="px-3 py-2">Subscription past its expiry date.</td>
              <td className="px-3 py-2 text-center">false</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">INAUTHENTIC</td>
              <td className="px-3 py-2">
                Receipt not recognized by the store.
              </td>
              <td className="px-3 py-2 text-center">false</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">UNKNOWN</td>
              <td className="px-3 py-2">State could not be determined.</td>
              <td className="px-3 py-2 text-center">false</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 text-2xl font-semibold">Subscription endpoints</h2>
      <p>
        Bind first, then read. <code>POST /v1/subscriptions/bind-user</code>{" "}
        associates a store transaction with your own user id; until a purchase
        is bound, the read endpoints resolve <code>userId</code> against rows
        that were never linked and return an empty snapshot. All account reads
        and binding run on your authenticated backend with a secret admin key.
        Mobile publishable keys receive <code>403 INSUFFICIENT_SCOPE</code>.
        Legacy account URLs containing a key return{" "}
        <code>410 LEGACY_ACCOUNT_ROUTE_RETIRED</code>; move those calls to the
        backend and tokenless v2 reads. Never embed a secret key in an app to
        restore an old helper.
      </p>
      <div className="my-4 overflow-x-auto rounded-lg border border-border">
        <table className="min-w-2xl w-full text-sm">
          <thead className="bg-muted/40">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Endpoint</th>
              <th className="px-3 py-2 text-left font-medium">Key</th>
              <th className="px-3 py-2 text-left font-medium">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                POST /v1/subscriptions/bind-user
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Links a verified purchase to the authenticated app user id. Body
                up to 32 KB. Apple and Google one-time purchases also link; each
                result includes <code>reason</code>.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                GET /v2/subscriptions/status
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Tokenless current snapshot for one authenticated backend user
                mapping (<code>userId</code> ≤256 chars).
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                GET /v2/subscriptions/entitlements
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Tokenless entitled product ids for one backend-authenticated
                user, plus held <code>entitlements</code> and active{" "}
                <code>grants</code>. Already filtered to non-expired rows.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">GET /v1/offerings</td>
              <td className="px-3 py-2">Publishable or secret</td>
              <td className="px-3 py-2">
                The project&apos;s offerings and the <code>current</code> one.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                PUT · DELETE /v2/offerings/&#123;identifier&#125;
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Saves or removes an offering: up to 50, each with 1 to 20
                packages.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                GET /v2/entitlements
                <br />
                PUT · DELETE /v2/entitlements/&#123;identifier&#125;
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Lists, saves or removes the project&apos;s entitlements: up to
                50, each covering 1 to 100 product ids.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                GET · POST /v2/entitlements/grants
                <br />
                DELETE /v2/entitlements/grants/&#123;grantId&#125;
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Lists one user&apos;s promotional grants (<code>?userId=</code>
                ): <code>active</code> holds every grant giving access now and{" "}
                <code>grants</code> the history, paged by <code>cursor</code>.
                Also gives one (a retry with the same <code>requestId</code>
                returns the same grant; without one, the same entitlement and
                expiry does) or revokes one. A user holds at most 50 active
                grants.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                POST /v2/subscriptions/user-erasure
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Schedules durable removal of an app user id from subscription
                and commerce-event rows and deletes their promotional grants.
                Poll the returned job id. Your backend must separately erase any
                event copies it already received.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                GET /v2/subscriptions/user-erasure/&#123;jobId&#125;
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Returns the job&apos;s <code>status</code> (<code>queued</code>,{" "}
                <code>running</code>, <code>completed</code>) and the{" "}
                <code>subscriptionsErased</code> and{" "}
                <code>commerceEventsErased</code> counts. A completed job stays
                readable for seven days; after that the read returns{" "}
                <code>404 NOT_FOUND</code>.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">
                GET /v1/subscriptions/list
              </td>
              <td className="px-3 py-2">Secret</td>
              <td className="px-3 py-2">
                Project-wide administrative listing. <code>limit</code> capped
                at 200.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3 className="mt-6 text-lg font-semibold">Binding from your backend</h3>
      <p>
        Binding never moves an owner. Receipt possession does not authenticate
        an app account. Call bind-user with{" "}
        <code>Authorization: Bearer openiap-kit_sk_...</code> from your
        authenticated backend to get <code>reason</code> and decide what your
        app does:
      </p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <code>bound</code> — newly linked to this user.
        </li>
        <li>
          <code>already_bound</code> — already linked to this user.
        </li>
        <li>
          <code>bound_to_other_user</code> — linked to another user. Resolve it
          under your own policy; a bind never moves it.
        </li>
        <li>
          <code>not_found</code> — no verified subscription or one-time purchase
          matches this token. Verify the purchase first.
        </li>
        <li>
          <code>not_bindable</code> — known but not linkable: a one-time
          purchase verify did not call valid (refunded, pending, consumed), an
          Amazon subscription token, a user under erasure, or, for Amazon, a
          user already holding 20 linked Amazon, Horizon, Stripe and Paddle
          purchases.
        </li>
      </ul>
      <p>
        A secret key also links an Apple or Google one-time purchase that verify
        called valid, including a Google purchase still awaiting acknowledgment,
        so bind before <code>finishTransaction</code> (send the JWS or purchase
        token). The link records who owns the purchase in IAPKit; it does not
        add the product to subscription status or entitlement reads, so your
        backend grants it from the verify response.
      </p>
      <CodeBlock title="Secret-key bind-user response" language="json">
        {`{ "ok": true, "bound": false, "reason": "bound_to_other_user" }`}
      </CodeBlock>

      <h2 id="external-checkouts" className="mt-10 text-2xl font-semibold">
        External checkouts
      </h2>
      <p>
        Your backend can register a Stripe checkout paid outside the stores.
        IAPKit verifies the payment from Stripe&apos;s signed webhook, grants
        the entitlement, and reports it to Apple or Google when the checkout
        names a store. The routes work only for a project whose deployment has
        enabled a Stripe integration, with a reporting profile for each store it
        reports to, and take a secret key. The{" "}
        <a
          href="https://github.com/hyodotdev/openiap/blob/main/packages/kit/README.md#external-checkouts"
          className="text-primary underline"
        >
          IAPKit README
        </a>{" "}
        covers the request bodies, plan changes, and profile setup.
      </p>
      <CodeBlock language="text">{`POST /v1/external-purchase-tokens                {profileId, userId, token} → 201 {tokenId}
POST /v1/external-checkouts                      Idempotency-Key header → 201 {checkoutId}
POST /v1/external-checkouts/{checkoutId}/verify  → 202 {checkoutId}
GET  /v1/external-checkouts/{checkoutId}         → {paymentStatus, reportingStatus, entitlement, unverified?}
POST /v1/webhooks/stripe/{integrationId}         Stripe's signed events; no API key`}</CodeBlock>
      <p>
        <code>entitlement</code> is <code>{"{ active, expiresAt? }"}</code>; use
        it to gate access while <code>reportingStatus</code> is still{" "}
        <code>queued</code> or <code>retrying</code>. A repeated{" "}
        <code>Idempotency-Key</code> or order with a different body returns{" "}
        <code>409 IDEMPOTENCY_CONFLICT</code>, an unknown profile, integration,
        or checkout <code>404 NOT_FOUND</code>, and an unavailable service{" "}
        <code>503 SERVICE_BUSY</code>.
      </p>
      <p>
        Experimental: a web, Linux, or directly distributed desktop app has no
        app store to report to. It leaves out <code>reporting</code> and sends
        the Stripe <code>integrationId</code> instead. IAPKit verifies, grants,
        and refunds the checkout the same way, sends no store report, and
        returns <code>reportingStatus: &quot;not_required&quot;</code>. Such a
        project needs no reporting profile or app ID. When IAPKit cannot verify
        a later invoice, refund or dispute of such a checkout, the read lists
        its Stripe ID in <code>unverified</code>, and <code>paymentStatus</code>{" "}
        and <code>entitlement</code> may miss it; fix the cause, such as a key
        permission, and call <code>verify</code> to retry.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Response headers</h2>
      <p>
        Verification requests that pass bearer-token shape validation carry a
        correlation ID, and so do bind-user requests that reach the handler.
        Requests that reach the multi-axis rate limiter also carry its limit and
        remaining-token headers:
      </p>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <code>X-Correlation-Id</code> — UUID for this request. Quote it in
          support tickets so we can locate the matching log line, purchase, and
          purchase issue.
        </li>
        <li>
          <code>X-RateLimit-Limit</code> — bucket size for this API key.
        </li>
        <li>
          <code>X-RateLimit-Remaining</code> — tokens left in the bucket.
          Reaches 0 just before a 429.
        </li>
      </ul>
      <p>
        Verification responses that reach the in-flight guard also carry{" "}
        <code>X-Concurrency-Limit</code> and{" "}
        <code>X-Concurrency-Remaining</code>. <code>X-Concurrency-Scope</code>{" "}
        identifies the reported API-key, trusted source-IP, or process-global
        axis. A <code>RATE_LIMITED</code> response names its key, IP, or process
        bucket in <code>X-RateLimit-Scope</code>. A 429 or application-generated
        503 response carries <code>Retry-After</code> in seconds.
      </p>
      <p>
        401 / 403 responses from the auth layer run before the rate-limit
        middleware and <em>don't</em> carry these headers.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">Status codes</h2>
      <div className="my-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Code</th>
              <th className="px-3 py-2 text-left font-medium">Body</th>
              <th className="px-3 py-2 text-left font-medium">Meaning</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-sm">
            <tr>
              <td className="px-3 py-2 font-mono text-xs">200</td>
              <td className="px-3 py-2">
                <code>{`{ store, isValid, state, productId?, environment?, clientPayload?, …transaction details? }`}</code>
              </td>
              <td className="px-3 py-2">Verification completed.</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">400</td>
              <td className="px-3 py-2 font-mono text-xs">INVALID_INPUT</td>
              <td className="px-3 py-2">
                Malformed body / unknown store / oversized field.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">400</td>
              <td className="px-3 py-2 font-mono text-xs">INVALID_API_KEY</td>
              <td className="px-3 py-2">
                Well-formed key that fails project lookup (unknown or rotated),
                on verification, product, and subscription routes.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">404</td>
              <td className="px-3 py-2 font-mono text-xs">NOT_FOUND</td>
              <td className="px-3 py-2">
                Product sync job read or cancel for a job the key&apos;s project
                does not have.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">413</td>
              <td className="px-3 py-2 font-mono text-xs">PAYLOAD_TOO_LARGE</td>
              <td className="px-3 py-2">
                Request body exceeds the 32 KB edge cap.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">401</td>
              <td className="px-3 py-2 font-mono text-xs">MISSING_API_KEY</td>
              <td className="px-3 py-2">No Authorization header.</td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">403</td>
              <td className="px-3 py-2 font-mono text-xs">
                INSUFFICIENT_SCOPE
              </td>
              <td className="px-3 py-2">
                Publishable key used for an administrative operation.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">403</td>
              <td className="px-3 py-2 font-mono text-xs">INVALID_API_KEY</td>
              <td className="px-3 py-2">
                Wrong scheme or malformed key, on every route. The
                verification-job, external-checkout, webhook-delivery,
                purchase-issue, and subscription resync and timeline routes also
                return it for a well-formed key that fails project lookup.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">429</td>
              <td className="px-3 py-2 font-mono text-xs">
                RATE_LIMITED
                <br />
                DUPLICATE_PAYLOAD
                <br />
                REPEATED_FAILURE
              </td>
              <td className="px-3 py-2">
                RATE_LIMITED names the rejecting API-key, source-IP, or process
                bucket in X-RateLimit-Scope; the per-project verification budget
                returns it without that header. DUPLICATE_PAYLOAD and
                REPEATED_FAILURE are per-(key, payload) replay guards; check
                Retry-After. A receipt with a final rejection in the last 5
                minutes gets the same verdict again instead of REPEATED_FAILURE.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">503</td>
              <td className="px-3 py-2 font-mono text-xs">SERVICE_BUSY</td>
              <td className="px-3 py-2">
                The API-key, trusted source-IP, or process share has no
                verification slot available; inspect X-Concurrency-Scope and
                retry with jittered backoff after Retry-After.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">503</td>
              <td className="px-3 py-2 font-mono text-xs">Store error code</td>
              <td className="px-3 py-2">
                The store did not answer, so no verdict was recorded. The body
                keeps the store&apos;s error code and adds retryAfterSec; retry
                after Retry-After.
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-mono text-xs">500</td>
              <td className="px-3 py-2 font-mono text-xs">UNKNOWN_ERROR</td>
              <td className="px-3 py-2">
                Something went wrong on the server; include the correlation id
                in support tickets.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 text-2xl font-semibold">Error body shape</h2>
      <CodeBlock title="Error response" language="json">
        {`{
  "errors": [
    {
      "code": "META_HORIZON_APP_SECRET_NOT_CONFIGURED",
      "message": "Meta Horizon App Secret is not set for this project."
    }
  ]
}`}
      </CodeBlock>

      <p>
        <code>path</code> is present on validation errors (400) and points at
        the offending field. Store-specific failure codes carry details in the
        message — see the per-store pages for the full list.
      </p>

      <h2 className="mt-10 text-2xl font-semibold">See also</h2>
      <ul className="my-3 list-disc space-y-1 pl-6">
        <li>
          <Link to="/docs/products" className="text-primary underline">
            Products & client payloads
          </Link>{" "}
          — catalog sync, public payload editing, and retrieval contracts.
        </li>
        <li>
          <Link to="/docs/operations" className="text-primary underline">
            Operations
          </Link>{" "}
          — rate limit tuning, correlation ids, structured logs.
        </li>
        <li>
          <Link
            to="/docs/verification/apple"
            className="text-primary underline"
          >
            Apple
          </Link>
          ,{" "}
          <Link
            to="/docs/verification/google"
            className="text-primary underline"
          >
            Google
          </Link>
          ,{" "}
          <Link
            to="/docs/verification/horizon"
            className="text-primary underline"
          >
            Horizon
          </Link>
          ,{" "}
          <Link
            to="/docs/verification/amazon"
            className="text-primary underline"
          >
            Amazon
          </Link>
          , and in alpha{" "}
          <Link
            to="/docs/verification/stripe"
            className="text-primary underline"
          >
            Stripe
          </Link>
          ,{" "}
          <Link
            to="/docs/verification/paddle"
            className="text-primary underline"
          >
            Paddle
          </Link>{" "}
          and{" "}
          <Link
            to="/docs/verification/microsoft"
            className="text-primary underline"
          >
            Microsoft Store
          </Link>{" "}
          — per-store error codes and edge cases.
        </li>
      </ul>
    </DocsPage>
  );
}
