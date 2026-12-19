import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AnchorLink from '../../components/AnchorLink';
import Callout from '../../components/Callout';
import CodeBlock from '../../components/CodeBlock';
import DataTable, { type DataTableColumn } from '../../components/DataTable';
import SEO from '../../components/SEO';
import { useScrollToHash } from '../../hooks/useScrollToHash';

const REPO = 'https://github.com/hyodotdev/openiap/tree/main/packages';

interface Channel {
  channel: string;
  ui: string;
  next: ReactNode;
}

const CHANNELS: Channel[] = [
  {
    channel: 'Web page',
    ui: 'Checkout page in the same tab',
    next: <a href="#client">Buy from a web page</a>,
  },
  {
    channel: 'Windows app you distribute yourself',
    ui: 'System browser, which returns to a loopback address',
    next: <Link to="/docs/windows-setup#direct">Windows Setup</Link>,
  },
  {
    channel: 'Linux app',
    ui: 'System browser, which returns to a loopback address',
    next: <Link to="/docs/linux-setup">Linux Setup</Link>,
  },
];

const CHANNEL_COLUMNS: DataTableColumn<Channel>[] = [
  { header: 'Where the app runs', cell: (row) => row.channel },
  { header: 'Payment UI', cell: (row) => row.ui },
  { header: 'Continue with', cell: (row) => row.next },
];

interface PaddleDifference {
  topic: string;
  paddle: string;
}

const PADDLE_DIFFERENCES: PaddleDifference[] = [
  {
    topic: 'Checkout page',
    paddle: 'Your server’s own page, which opens Paddle’s overlay',
  },
  {
    topic: 'Downgrade at renewal',
    paddle:
      'Paddle lists the new plan at once and bills it at the renewal. Your server grants the paid plan until then. It is refused while a cancel is scheduled',
  },
  {
    topic: 'Cancel while a downgrade waits',
    paddle:
      'The downgrade is dropped, and turning renewal back on renews the current plan',
  },
  {
    topic: 'Management page',
    paddle: 'Paddle’s customer portal, which has no link back to your app',
  },
  {
    topic: 'Unpaid checkout',
    paddle:
      'Stays open until it is paid or cancelled; Stripe’s ends after a day',
  },
];

const PADDLE_COLUMNS: DataTableColumn<PaddleDifference>[] = [
  { header: 'Topic', cell: (row) => row.topic },
  { header: 'With Paddle', cell: (row) => row.paddle },
];

interface Evidence {
  part: string;
  status: string;
}

const EVIDENCE: Evidence[] = [
  {
    part: 'Web client and checkout server',
    status:
      'Unit tests pass on Windows 11 and Ubuntu 24.04 (WSL2); the type check and format check ran on Windows 11',
  },
  {
    part: 'Hosted checkout with Stripe (experimental)',
    status:
      'Run end to end in the Stripe sandbox. On the web: one-time purchases, subscriptions with upgrade, downgrade, and renewal, refunds, and disputes. In the Windows example app: a non-consumable, a checkout the buyer left, and a subscription with an upgrade. In the Linux example app: one-time purchases and a subscription with upgrade, downgrade, and renewal. The checkout server refuses live keys, so no live payment has been taken',
  },
  {
    part: 'Hosted checkout with Paddle (experimental)',
    status:
      'Run in Paddle’s sandbox on the web and in the Windows and Linux example apps: one-time purchases and subscriptions with upgrade and downgrade; cancel, renewal, and a refund on the web, with webhooks Paddle sent. The checkout server refuses live keys. Its sandbox cannot make a chargeback, so that ran with a simulated event',
  },
  {
    part: 'React Native, Expo, Flutter, Godot, KMP, and MAUI SDKs',
    status:
      'Carry the web and Windows types from Client Protocol 2.0.0, which is not released; none returns a Stripe, Paddle, or Microsoft Store purchase',
  },
];

const EVIDENCE_COLUMNS: DataTableColumn<Evidence>[] = [
  { header: 'Part', cell: (row) => row.part },
  { header: 'Status', cell: (row) => row.status },
];

const SERVER_EXAMPLE = `import {
  CheckoutServer,
  StripeCheckoutProvider,
  fileLedgerStore,
  listen,
  type CatalogProduct,
} from '@hyodotdev/openiap-web/server';

const catalog: CatalogProduct[] = [
  {
    id: 'coins_10',
    title: '10 Coins',
    description: 'A pack of 10 coins.',
    type: 'consumable',
    displayPrice: '$0.99',
    currency: 'USD',
    priceMinor: 99,
  },
  {
    id: 'premium_monthly',
    title: 'Premium',
    description: 'Premium features, billed every month.',
    type: 'subscription',
    displayPrice: '$4.99',
    currency: 'USD',
    priceMinor: 499,
    subscriptionPeriod: 'month',
    subscriptionTier: 1,
  },
  {
    id: 'premium_yearly',
    title: 'Premium (yearly)',
    description: 'Premium features, billed every year.',
    type: 'subscription',
    displayPrice: '$49.99',
    currency: 'USD',
    priceMinor: 4999,
    subscriptionPeriod: 'year',
    subscriptionTier: 2,
  },
];

const app = new CheckoutServer({
  publicUrl: 'https://shop.example.com',
  store: fileLedgerStore('./data'),
  catalog,
  provider: new StripeCheckoutProvider({
    secretKey: process.env.STRIPE_SECRET_KEY ?? '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
    catalog,
  }),
  // Name the account from your own session; null refuses the request.
  authenticate: (headers) => accountFromSession(headers.authorization),
  // One-time purchases only. A failed hook runs again, so key your records by purchase.id.
  // productIds is what the account is still entitled to: another purchase may cover the same product.
  onPurchaseRevoked: (purchase, { productIds }) => takeBack(purchase, productIds), // refund or dispute
  onPurchaseRestored: (purchase) => giveBack(purchase), // dispute won
});

// Listens on 127.0.0.1 unless you pass a host.
await listen(app, 8787);`;

const PADDLE_EXAMPLE = `import {
  CheckoutServer,
  PADDLE_CHECKOUT_PATH,
  PaddleCheckoutProvider,
  fileLedgerStore,
  listen,
} from '@hyodotdev/openiap-web/server';

const publicUrl = 'https://shop.example.com';

const paddle = new PaddleCheckoutProvider({
  apiKey: process.env.PADDLE_API_KEY ?? '',
  webhookSecret: process.env.PADDLE_WEBHOOK_SECRET ?? '',
  clientToken: process.env.PADDLE_CLIENT_TOKEN ?? '',
  checkoutUrl: new URL(PADDLE_CHECKOUT_PATH, publicUrl).href,
  catalog,
});

const app = new CheckoutServer({
  publicUrl,
  store: fileLedgerStore('./data-paddle'), // each provider keeps its own ledger
  catalog,
  provider: paddle,
  authenticate: (headers) => accountFromSession(headers.authorization),
  assets: new Map([[PADDLE_CHECKOUT_PATH, paddle.checkoutPage()]]),
});

await listen(app, 8787);`;

const BUILD_EXAMPLE = `git clone https://github.com/hyodotdev/openiap.git
cd openiap
bun install
cd packages/web
bun run build:package`;

const VERIFY_EXAMPLE = `import type { PurchaseWeb } from '@hyodotdev/openiap-client-protocol';
import { verifyPurchaseWithProvider } from '@hyodotdev/openiap-web';

const iapkitPayloadFor = (purchase: PurchaseWeb) =>
  purchase.store === 'stripe'
    ? { stripe: { checkoutSessionId: purchase.purchaseToken ?? '' } } // cs_…
    : { paddle: { transactionId: purchase.purchaseToken ?? '' } }; // txn_…

const { iapkit } = await verifyPurchaseWithProvider({
  provider: 'iapkit',
  iapkit: {
    apiKey: 'openiap-kit_pk_…', // a publishable key; a secret key is refused
    ...iapkitPayloadFor(purchase),
  },
});

const verified =
  iapkit?.isValid === true &&
  iapkit.store === purchase.store &&
  iapkit.productId === purchase.productId;`;

const CLIENT_EXAMPLE = `import { HostedCheckoutClient } from '@hyodotdev/openiap-web';

const { client, products } = await HostedCheckoutClient.connect({
  serverUrl: location.origin,
  headers: () => ({ authorization: \`Bearer \${sessionToken}\` }),
  channel: 'web',
  openUrl: (url) => location.assign(url),
});

// Leaves the page for the provider's checkout.
await client.requestPurchase('coins_10', {
  returnUrl: \`\${location.origin}/shop\`,
  idempotencyKey: crypto.randomUUID(),
});`;

const RETURN_EXAMPLE = `const params = new URLSearchParams(location.search);
const attemptId = params.get('attempt');

if (attemptId) {
  // The result parameter is a hint, not proof: the server answers either way.
  const attempt =
    params.get('result') === 'cancel'
      ? await client.cancelAttempt(attemptId)
      : await client.waitForAttempt(attemptId);

  if (attempt.status === 'succeeded') {
    const purchases = await client.getAvailablePurchases();
    const purchase = purchases.find((item) => item.id === attempt.id);
    if (purchase) {
      // Records purchase.id with the credit, so a second call adds nothing.
      await deliverOnce(purchase.id, purchase.productId);
      // Consumes a consumable; acknowledges anything else.
      await client.finishTransaction({ purchase });
    }
  }
}`;

const DESKTOP_EXAMPLE = `import { HostedCheckoutClient, Wake } from '@hyodotdev/openiap-web';

const { client } = await HostedCheckoutClient.connect({
  serverUrl: 'https://shop.example.com',
  headers: () => ({ authorization: \`Bearer \${sessionToken}\` }),
  channel: 'desktop-direct',
  openUrl: (url) => openInSystemBrowser(url),
});

// Your shell listens once on 127.0.0.1 and calls wake.wake() when the browser arrives.
const wake = new Wake();
const returnUrl = await startLoopbackListener(() => wake.wake());

const attempt = await client.requestPurchase('premium_monthly', { returnUrl });
const settled = await client.waitForAttempt(attempt.id, {
  wake,
  timeoutMs: 30 * 60_000,
});

if (settled.status === 'succeeded') {
  // Deliver and finish the purchase, as on the web.
} else if (settled.status === 'pending' || settled.status === 'processing') {
  // Not final when the time ran out: keep attempt.id and wait again later.
}`;

const SUBSCRIPTION_EXAMPLE = `const [subscription] = await client.getActiveSubscriptions();
subscription?.expirationDateWeb; // paid through, in Unix milliseconds
subscription?.willRenewWeb; // false after a cancel at period end
subscription?.pendingProductIdWeb; // a downgrade waiting for the renewal

await client.changeSubscription('premium_yearly'); // upgrade now, downgrade at renewal
await client.setAutoRenew(false); // cancel at period end; true reactivates
await client.deepLinkToSubscriptions(); // the provider's management page`;

const NARROW_EXAMPLE = `import type { Purchase } from '@hyodotdev/openiap-client-protocol';

function routeOf(purchase: Purchase): string {
  if ('isFinishedWeb' in purchase) return \`hosted checkout (\${purchase.storeId})\`;
  if ('isFinishedWindows' in purchase) return 'Microsoft Store';
  return purchase.store; // apple, google, horizon, amazon, or unknown
}`;

export default function WebSetup() {
  useScrollToHash();
  return (
    <div className="doc-page">
      <SEO
        title="Web Setup"
        description="Experimental: sell consumables, non-consumables, and subscriptions on the web with OpenIAP hosted checkout (Stripe, Paddle). Windows and Linux apps you distribute yourself use the same checkout server."
        path="/docs/web-setup"
        keywords="OpenIAP web, hosted checkout, Stripe, Paddle, checkout server, web in-app purchase, desktop app payments, PurchaseWeb, ProductWeb"
      />
      <h1>Web Setup Guide</h1>
      <p>
        The mobile stores bill through their own SDKs. On the web there is no
        app store, so the app sells through its own hosted checkout, and the
        store on each purchase is the payment provider (Stripe or Paddle). The
        checkout returns Client Protocol products and purchases, next to the iOS
        and Android ones.
      </p>
      <Callout kind="important" title="Experimental, not published yet">
        Web, Windows, and Linux support is experimental.{' '}
        <code>@hyodotdev/openiap-web</code> is not on npm yet. It will start as
        an alpha on npm’s <code>next</code> tag; until then,{' '}
        <a href="#install">build it from the repository</a>. Its{' '}
        <a href={`${REPO}/web/CONTRACT.md`}>HTTP contract</a> can change before
        and between alpha releases. The checkout server in{' '}
        <code>@hyodotdev/openiap-web</code> runs Stripe and Paddle in test mode
        only and refuses live keys, so no live payment has been taken.{' '}
        <a href="#status">What is verified</a> lists the evidence for each part.
      </Callout>
      <p>This page builds one purchase from start to finish. Beside it:</p>
      <ul>
        <li>
          <Link to="/docs/guides/hosted-checkout-reference">
            Hosted checkout reference
          </Link>
          : every option, call, status, error code, and webhook event
        </li>
        <li>
          <Link to="/docs/guides/testing#web-desktop-testing">
            Testing web and desktop
          </Link>
          : sandbox accounts, test cards, and the example apps
        </li>
      </ul>

      <section>
        <AnchorLink id="routes" level="h2">
          Where hosted checkout runs
        </AnchorLink>
        <p>
          One checkout server sells to a web page and to desktop apps you
          distribute yourself. Every one of them gets <code>ProductWeb</code>,{' '}
          <code>ProductSubscriptionWeb</code>, and <code>PurchaseWeb</code>{' '}
          values from <code>@hyodotdev/openiap-web</code>.
        </p>
        <DataTable
          columns={CHANNEL_COLUMNS}
          rows={CHANNELS}
          rowKey={(row) => row.channel}
        />
        <p>
          The store is who takes the payment, the platform (<code>web</code>) is
          the purchase API the app calls, and neither names the operating
          system: a Windows or Linux app sold directly uses the <code>web</code>{' '}
          platform with Stripe or Paddle. A Windows app installed from the
          Microsoft Store sells through the Store instead; see{' '}
          <Link to="/docs/windows-setup">Windows Setup</Link>. None of the six
          framework SDKs (React Native, Expo, Flutter, Godot, KMP, MAUI) serves
          the web, Windows, or Linux target of its framework yet.
        </p>
        <p>
          iOS and Android apps keep using the store SDKs through the{' '}
          <Link to="/docs/setup">framework setup guides</Link>. The types are
          described on the <Link to="/docs/types/product">Product</Link>,{' '}
          <Link to="/docs/types/subscription-product">
            Subscription product
          </Link>
          , <Link to="/docs/types/purchase">Purchase</Link>, and{' '}
          <Link to="/docs/types/active-subscription">Active subscription</Link>{' '}
          pages.
        </p>
      </section>

      <section>
        <AnchorLink id="trust" level="h2">
          How a hosted-checkout purchase is trusted
        </AnchorLink>
        <ol>
          <li>
            The client asks your server for a purchase attempt. The server binds
            it to the signed-in account and the product, and creates the
            provider’s checkout with that binding.
          </li>
          <li>
            The client opens the checkout URL: the page itself on the web, the
            system browser on desktop.
          </li>
          <li>
            Only the server grants, and only after the provider confirms the
            payment, through a signed webhook or by reading the checkout from
            the provider’s API. It checks the account, product, amount, and
            currency against the attempt, and grants once.
          </li>
          <li>
            The browser’s return proves nothing. It tells the client to read the
            attempt again, which it does with backoff until the status is final.
          </li>
          <li>
            The client finishes the purchase. A finished consumable can be
            bought again; anything else is acknowledged.
          </li>
        </ol>
      </section>

      <section>
        <AnchorLink id="install" level="h2">
          Install
        </AnchorLink>
        <p>
          The package is not published yet; when it is, the first alpha goes to
          npm’s <code>next</code> tag. Until then, build it from{' '}
          <a href={`${REPO}/web`}>
            <code>packages/web</code>
          </a>{' '}
          and use it from a workspace in the repository:
        </p>
        <CodeBlock language="bash" children={BUILD_EXAMPLE} />
        <p>
          The package has two entries. <code>@hyodotdev/openiap-web</code> is
          the client and runs in a browser and in Node.{' '}
          <code>@hyodotdev/openiap-web/server</code> is the checkout server and
          runs in Node only.
        </p>
      </section>

      <section>
        <AnchorLink id="server" level="h2">
          Run the checkout server
        </AnchorLink>
        <p>
          The server owns the catalog, the ledger of purchases, and every grant.
          You supply the catalog, the provider keys, where the ledger is stored,
          and an <code>authenticate</code> hook that turns a request’s headers
          into an account id from your own session.
        </p>
        <CodeBlock language="typescript" children={SERVER_EXAMPLE} />
        <ul>
          <li>
            <code>listen(app, port, host)</code> binds <code>127.0.0.1</code>{' '}
            when you leave out <code>host</code>, which suits a reverse proxy on
            the same machine. A deployed server that takes requests directly
            passes the interface to listen on, such as{' '}
            <code>listen(app, 8787, &apos;0.0.0.0&apos;)</code>.
          </li>
          <li>
            Point the provider’s webhook at <code>/v1/webhooks/stripe</code> or{' '}
            <code>/v1/webhooks/paddle</code> on your server, with{' '}
            <Link to="/docs/guides/hosted-checkout-reference#webhook-events">
              these events
            </Link>
            . A purchase is confirmed without them, but refunds and disputes
            reach the server no other way.
          </li>
          <li>
            Pass a <code>log</code> function and watch it for{' '}
            <code>REFUND NEEDED</code>. That line names a payment the server
            took but refused to grant, such as one with the wrong amount. Refund
            it at the provider.
          </li>
          <li>
            <code>fileLedgerStore</code> writes one JSON file and suits one
            server process. Several instances need a <code>LedgerStore</code>{' '}
            with its own locking. On Windows a power loss may bring back the
            previous file; use a database where that must not happen.
          </li>
          <li>
            <code>onPurchaseRevoked</code> and <code>onPurchaseRestored</code>{' '}
            can run more than once for one change, because a failed hook makes
            the provider deliver the event again. Make both idempotent. Their
            second argument is the account’s entitlements once the change is
            recorded; until the hook returns, <code>GET /v1/entitlements</code>{' '}
            still answers without it.
          </li>
          <li>
            Both hooks cover one-time purchases only. A subscription that ends,
            or whose payment is refunded or disputed, calls neither: read{' '}
            <code>getActiveSubscriptions</code> when the app starts and before
            you grant access, and turn access off when the plan is no longer
            listed.
          </li>
        </ul>

        <AnchorLink id="paddle" level="h3">
          Use Paddle instead of Stripe
        </AnchorLink>
        <p>
          Paddle has no hosted page of its own. Your server serves one, and it
          opens Paddle’s overlay for the buyer:
        </p>
        <CodeBlock language="typescript" children={PADDLE_EXAMPLE} />
        <p>The client code does not change. These things differ from Stripe:</p>
        <DataTable
          columns={PADDLE_COLUMNS}
          rows={PADDLE_DIFFERENCES}
          rowKey={(row) => row.topic}
        />
      </section>

      <section>
        <AnchorLink id="client" level="h2">
          Buy from a web page
        </AnchorLink>
        <p>
          <code>connect</code> reads the catalog and returns a client for the
          server’s provider. <code>products</code> are <code>ProductWeb</code>{' '}
          and <code>ProductSubscriptionWeb</code> values. The return URL must be
          on the server’s own origin.
        </p>
        <CodeBlock language="typescript" children={CLIENT_EXAMPLE} />
        <p>
          After checkout the browser lands on the return URL with two query
          parameters: <code>attempt</code>, the attempt’s id, and{' '}
          <code>result</code>, which is <code>success</code> or{' '}
          <code>cancel</code>. A succeeded attempt’s id is its purchase’s id.
        </p>
        <CodeBlock language="typescript" children={RETURN_EXAMPLE} />
        <p>
          <code>deliverOnce</code> is your own call. If finishing fails, the
          purchase stays unfinished and this code runs again on the next load,
          so save <code>purchase.id</code> and the credit in one database
          transaction. Do not key it by product id: a consumable can be bought
          again.
        </p>
        <p>
          After a reload or on another device,{' '}
          <code>getAvailablePurchases</code> reads the account’s purchases from
          the server again: owned non-consumables, unfinished consumables, and
          the purchases of live subscriptions.
        </p>
        <p>
          A request that fails rejects with a <code>PurchaseError</code>. The{' '}
          <Link to="/docs/guides/hosted-checkout-reference#errors">
            error table
          </Link>{' '}
          says what to do for each code.
        </p>
      </section>

      <section>
        <AnchorLink id="desktop" level="h2">
          Buy from a desktop app
        </AnchorLink>
        <p>
          A desktop app you distribute yourself uses the same client and server.
          It opens checkout in the system browser and listens on a loopback
          address for the browser’s return, which only wakes the client’s next
          read. Start the server with <code>allowLoopbackReturn: true</code> so
          it accepts an <code>http://127.0.0.1</code> return URL; a server that
          only serves a web page should leave it off.
        </p>
        <CodeBlock language="typescript" children={DESKTOP_EXAMPLE} />
        <p>
          <code>waitForAttempt</code> returns the last status it read when the
          time runs out, which may not be final. Deliver only on{' '}
          <code>succeeded</code>; for a status that can still change, call{' '}
          <code>waitForAttempt</code> again with the same id.
        </p>
        <p>
          The repository has a Tauri example app for{' '}
          <a href={`${REPO}/win`}>Windows</a> and for{' '}
          <a href={`${REPO}/linux`}>Linux</a>, each with the loopback listener
          and the browser launch in Rust. When you write your own:
        </p>
        <ul>
          <li>
            Bind the listener to <code>127.0.0.1</code> on a free port, and put
            a random token in the path so no other page can fake the return.
          </li>
          <li>
            Close the listener after the return, or when the checkout fails to
            start.
          </li>
          <li>
            Open only <code>https</code> pages of your provider and pages of
            your own server in the system browser.
          </li>
          <li>
            On return, read <code>result</code> from the query: for{' '}
            <code>cancel</code>, call <code>cancelAttempt</code> instead of
            waiting.
          </li>
        </ul>
        <p>
          <Link to="/docs/windows-setup#direct">Windows Setup</Link> and{' '}
          <Link to="/docs/linux-setup">Linux Setup</Link> add what is specific
          to each system.
        </p>
      </section>

      <section>
        <AnchorLink id="subscriptions" level="h2">
          Subscriptions
        </AnchorLink>
        <p>
          A subscription is bought like any product. Afterwards the account’s
          subscription is an{' '}
          <Link to="/docs/types/active-subscription">
            <code>ActiveSubscription</code>
          </Link>{' '}
          whose <code>*Web</code> fields carry the expiry, the renewal state,
          and a scheduled plan change.
        </p>
        <CodeBlock language="typescript" children={SUBSCRIPTION_EXAMPLE} />
        <p>
          <code>subscriptionTier</code> in the catalog orders the plans: moving
          to a higher tier switches now with a prorated charge, and moving to a
          lower tier takes effect at the renewal.
        </p>
        <p>
          When a renewal payment fails, the subscription stays active while the
          provider retries, and <code>entitlements()</code> reports its state as{' '}
          <code>InGracePeriod</code>. Ask the buyer to update the payment method
          on the management page. Once the retries end, or the subscription is
          paused, it no longer grants access and is no longer listed.
        </p>
      </section>

      <section>
        <AnchorLink id="verify-with-iapkit" level="h2">
          Verify with IAPKit
        </AnchorLink>
        <p>
          <code>verifyPurchaseWithProvider</code> from{' '}
          <code>@hyodotdev/openiap-web</code> sends one purchase to IAPKit’s{' '}
          <code>/v1/purchase/verify</code> with a publishable key, as the mobile
          SDKs do for their stores, and returns the same{' '}
          <Link to="/docs/types/verify-purchase-with-provider-result">
            result
          </Link>
          . Your server can make the same request with IAPKit’s REST API
          instead. In the React Native, Expo, Flutter, Godot, KMP, and MAUI
          SDKs, <code>confirmWithIapkit</code> refuses these purchases with{' '}
          <code>FeatureNotSupported</code>, and a direct{' '}
          <code>verifyPurchaseWithProvider</code> call with these payloads is
          not supported and fails; the error code depends on the SDK and
          platform.
        </p>
        <p>
          This is in alpha on IAPKit too, and its deployment needs each store’s
          credentials. IAPKit has a setup page for{' '}
          <a href="https://kit.openiap.dev/docs/verification/stripe">Stripe</a>{' '}
          and{' '}
          <a href="https://kit.openiap.dev/docs/verification/paddle">Paddle</a>.
        </p>
        <p>
          A hosted-checkout purchase’s <code>purchaseToken</code> is the
          provider’s checkout reference: a Stripe Checkout Session id (
          <code>cs_…</code>) or a Paddle transaction id (<code>txn_…</code>).
          The checkout server has already confirmed the payment; IAPKit checks
          it again.
        </p>
        <CodeBlock language="typescript" children={VERIFY_EXAMPLE} />
        <p>
          A Stripe or Paddle purchase grants from <code>entitled</code>. The
          fields are listed on{' '}
          <Link to="/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-stripe-props">
            VerifyPurchaseWithProviderProps
          </Link>
          . A Microsoft Store purchase has no token and is verified with Store
          ID keys instead; see{' '}
          <Link to="/docs/windows-setup#verify">Windows Setup</Link>.
        </p>
        <p>
          The answer says that the purchase is real, not whose it is. Before you
          grant from it, your server has to match the purchase to the account
          that asks, and grant it once.
        </p>
        <p>
          A server can also use the{' '}
          <Link to="/commerce-protocol/client#evidence">Commerce Protocol</Link>
          : it verifies a Stripe or Paddle purchase and links it to your user,
          so that each entitlements read checks it again.
        </p>
      </section>

      <section>
        <AnchorLink id="narrowing" level="h2">
          Tell the stores apart
        </AnchorLink>
        <p>
          <code>store</code> is <code>stripe</code>, <code>paddle</code>, or{' '}
          <code>microsoft</code> with the matching <code>storeId</code>. A
          hosted-checkout server with another payment provider reports{' '}
          <code>unknown</code> with that provider’s own <code>storeId</code>. In
          TypeScript, narrow the union by a field only one member has:
        </p>
        <CodeBlock language="typescript" children={NARROW_EXAMPLE} />
      </section>

      <section>
        <AnchorLink id="status" level="h2">
          What is verified
        </AnchorLink>
        <DataTable
          columns={EVIDENCE_COLUMNS}
          rows={EVIDENCE}
          rowKey={(row) => row.part}
        />
        <p>
          <Link to="/docs/windows-setup#status">Windows Setup</Link> and{' '}
          <Link to="/docs/linux-setup#status">Linux Setup</Link> say where each
          example app was built and run.
        </p>
        <p>Not covered in this alpha:</p>
        <ul>
          <li>Live payments: both providers refuse live keys</li>
          <li>Partial refunds: only a full refund revokes a purchase</li>
          <li>Offers, trials, and offer codes</li>
          <li>A ledger store for more than one server process</li>
          <li>macOS direct distribution</li>
        </ul>
        <p>
          The <a href={`${REPO}/web`}>package README</a> has the full test list
          and the sandbox setup, and the{' '}
          <Link to="/docs/updates/releases#web-platform-types-2026-12-07">
            release notes
          </Link>{' '}
          describe the Client Protocol change.
        </p>
      </section>
    </div>
  );
}
