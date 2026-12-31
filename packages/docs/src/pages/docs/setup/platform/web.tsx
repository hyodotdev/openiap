import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import Callout from '../../../../components/Callout';
import CodeBlock from '../../../../components/CodeBlock';
import DataTable, {
  type DataTableColumn,
} from '../../../../components/DataTable';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';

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
    next: (
      <Link to="/docs/features/purchase#hosted-checkout-web">
        Buy from a web page
      </Link>
    ),
  },
  {
    channel: 'Windows app you distribute yourself',
    ui: 'System browser, which returns to a loopback address',
    next: <Link to="/docs/setup/platform/windows#direct">Windows Setup</Link>,
  },
  {
    channel: 'Linux app',
    ui: 'System browser, which returns to a loopback address',
    next: <a href="#linux">Linux</a>,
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
      'Paddle lists the new plan at once and bills it at the renewal. Your server grants the paid plan until then',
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
      'Run in the Stripe sandbox on the web and in the Windows and Linux example apps: one-time purchases, a checkout the buyer left, and subscriptions with upgrade, downgrade, cancel, reactivate, and the billing portal. Renewals ran on the web and on Linux; refunds and disputes ran on the web',
  },
  {
    part: 'Hosted checkout with Paddle (experimental)',
    status:
      'Run in Paddle’s sandbox in the same three places: one-time purchases, a checkout the buyer left, and subscriptions with upgrade, downgrade, cancel, reactivate, and the customer portal. Renewals and refunds ran on the web. The sandbox cannot make a chargeback, so that ran with a simulated event',
  },
  {
    part: 'Example apps',
    status:
      'Windows: built and run on Windows 11 (WebView2). Linux: on Ubuntu 24.04 under WSLg (WebKitGTK), not on a native Linux machine',
  },
  {
    part: 'React Native, Expo, Flutter, Godot, KMP, and MAUI SDKs',
    status:
      'Carry the web and Windows types from Client Protocol 2.0.0; none returns a Stripe, Paddle, or Microsoft Store purchase',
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
    id: 'coins_100',
    title: '100 Coins',
    description: 'A pack of 100 coins.',
    type: 'consumable',
    displayPrice: '$0.99',
    currency: 'USD',
    priceMinor: 99,
  },
  {
    id: 'remove_ads',
    title: 'Remove Ads',
    description: 'No ads, forever.',
    type: 'non-consumable',
    displayPrice: '$2.99',
    currency: 'USD',
    priceMinor: 299,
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
  log: (line) => console.log(line),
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
  log: (line) => console.log(line),
});

await listen(app, 8787);`;

const INSTALL_EXAMPLE = `npm install @hyodotdev/openiap-web`;

export default function WebSetup() {
  useScrollToHash();
  return (
    <div className="doc-page">
      <SEO
        title="Web and Linux Setup"
        description="Experimental: set up OpenIAP hosted checkout (Stripe, Paddle) to sell consumables, non-consumables, and subscriptions on the web or in a Linux desktop app: the package, the checkout server, and the Linux notes. A Windows app you distribute yourself uses the same checkout server."
        path="/docs/setup/platform/web"
        keywords="OpenIAP web, hosted checkout, Stripe, Paddle, checkout server, web in-app purchase, Linux in-app purchase, Linux desktop app payments, desktop app payments, Tauri, WebKitGTK, xdg-open, loopback return, PurchaseWeb, ProductWeb"
      />
      <h1>Web and Linux Setup Guide</h1>
      <p>
        The mobile stores bill through their own SDKs. On the web there is no
        app store, so the app sells through its own hosted checkout, and the
        store on each purchase is the payment provider (Stripe or Paddle). The
        checkout returns Client Protocol products and purchases, next to the iOS
        and Android ones.
      </p>
      <p>
        A Linux desktop app sells the same way, with the same package:{' '}
        <a href="#linux">Linux</a> has the few things it adds.
      </p>
      <Callout kind="important" title="Experimental">
        Web, Windows, and Linux support is experimental.{' '}
        <code>@hyodotdev/openiap-web</code> is an alpha, versioned{' '}
        <code>0.0.x</code>, and its{' '}
        <a href={`${REPO}/web/CONTRACT.md`}>HTTP contract</a> can change between
        releases. Its checkout server runs Stripe and Paddle in test mode only
        and refuses live keys, so no live payment has been taken.{' '}
        <a href="#status">What is verified</a> lists the evidence for each part.
      </Callout>
      <p>
        This page sets up the package and the checkout server.{' '}
        <a href="#next">Next: sell a product</a> links to the purchase,
        subscription, and verification pages. Two more pages help:
      </p>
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
          All three report the <code>web</code> platform, which names the{' '}
          <Link to="/docs/setup#terms">purchase system</Link> and not the
          operating system. A Windows app installed from the Microsoft Store
          sells through the Store instead; see{' '}
          <Link to="/docs/setup/platform/windows">Windows Setup</Link>. None of
          the framework SDKs (React Native, Expo, Crosstive, Flutter, Godot,
          KMP, MAUI) serves the web, Windows, or Linux target of its framework
          yet.
        </p>
        <p>
          iOS and Android apps keep using the store SDKs through the{' '}
          <Link to="/docs/setup/framework">framework setup guides</Link>. The
          types are described on the{' '}
          <Link to="/docs/types/product">Product</Link>,{' '}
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
        <p>Install the package from npm:</p>
        <CodeBlock language="bash" children={INSTALL_EXAMPLE} />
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
            Serve a web page and this server from one origin: the server sends
            no CORS headers, so the browser blocks a page on another host or
            port with <code>Failed to fetch</code>. In development, set{' '}
            <code>publicUrl</code> to the page’s own address and let its dev
            server proxy <code>/v1</code> and <code>/checkout</code> here (
            <code>/paddle</code> too with Paddle).{' '}
            <code>
              stripe listen --forward-to localhost:8787/v1/webhooks/stripe
            </code>{' '}
            brings Stripe’s webhooks to it and prints the signing secret to use.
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
            Keep the <code>log</code> function: only it says why the provider
            refused a request, such as a mistyped key, which the client sees as{' '}
            <code>service-error</code>. Watch it for <code>REFUND NEEDED</code>,
            which names a payment the server took but refused to grant, such as
            one with the wrong amount. Refund it at the provider.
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
          First set a default payment link in Paddle’s dashboard: Paddle creates
          no transaction without one. Paddle has no hosted page of its own, so
          your server serves one that opens Paddle’s overlay for the buyer:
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
        <AnchorLink id="linux" level="h2">
          Linux
        </AnchorLink>
        <p>
          OpenIAP has no app-store adapter for Linux and no separate Linux
          package, so a Linux app always sells through hosted checkout with{' '}
          <code>@hyodotdev/openiap-web</code>. Run the{' '}
          <a href="#server">checkout server</a>, then{' '}
          <Link to="/docs/features/purchase#hosted-checkout-desktop">
            buy from a desktop app
          </Link>
          ;{' '}
          <Link to="/docs/features/subscription#hosted-checkout-subscriptions">
            subscriptions
          </Link>{' '}
          and{' '}
          <Link to="/docs/features/validation#hosted-checkout">
            verification with IAPKit
          </Link>{' '}
          work as they do on the web.
        </p>
        <p>
          The <a href={`${REPO}/linux`}>Linux example app</a> runs on WebKitGTK
          and opens checkout with <code>xdg-open</code>. Its README lists what
          to install and how to run it.
        </p>
      </section>

      <section>
        <AnchorLink id="next" level="h2">
          Next: sell a product
        </AnchorLink>
        <p>
          The server is running. How the client buys, on the web and in a
          desktop app, is on these pages:
        </p>
        <ul>
          <li>
            <Link to="/docs/features/purchase#hosted-checkout-web">
              Buy from a web page
            </Link>{' '}
            and{' '}
            <Link to="/docs/features/purchase#hosted-checkout-desktop">
              buy from a desktop app
            </Link>
          </li>
          <li>
            <Link to="/docs/features/subscription#hosted-checkout-subscriptions">
              Subscriptions
            </Link>
          </li>
          <li>
            <Link to="/docs/features/validation#hosted-checkout">
              Verify with IAPKit
            </Link>
          </li>
          <li>
            <Link to="/docs/types/purchase#purchase">
              Tell the stores apart
            </Link>{' '}
            on a purchase
          </li>
        </ul>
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
          <Link to="/docs/setup/platform/windows#status">Windows Setup</Link>{' '}
          lists the Microsoft Store runs.
        </p>
        <p>Not covered in this alpha:</p>
        <ul>
          <li>Live payments: both providers refuse live keys</li>
          <li>Partial refunds: only a full refund revokes a purchase</li>
          <li>Offers, trials, and offer codes</li>
          <li>A ledger store for more than one server process</li>
          <li>A macOS app you distribute yourself</li>
        </ul>
        <p>
          The <a href={`${REPO}/web`}>package README</a> has the full test list
          and the sandbox setup, and the{' '}
          <Link to="/docs/updates/releases#web-platform-types-2026-12-31">
            release notes
          </Link>{' '}
          describe the Client Protocol change.
        </p>
      </section>
    </div>
  );
}
