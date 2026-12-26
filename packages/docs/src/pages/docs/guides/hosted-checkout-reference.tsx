import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import DataTable, { type DataTableColumn } from '../../../components/DataTable';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';

const REPO = 'https://github.com/hyodotdev/openiap/tree/main/packages';

interface Option {
  name: string;
  required?: boolean;
  description: ReactNode;
}

const OPTION_COLUMNS: DataTableColumn<Option>[] = [
  { header: 'Option', cell: (row) => <code>{row.name}</code> },
  { header: 'Required', cell: (row) => (row.required ? 'Yes' : 'No') },
  { header: 'What it does', cell: (row) => row.description },
];

const CLIENT_OPTIONS: Option[] = [
  {
    name: 'serverUrl',
    required: true,
    description:
      'The checkout server’s origin with no path, query, or fragment: https, or http on localhost, 127.0.0.1, or [::1]. A page must be on this origin too, because the server sends no CORS headers: serve both behind one reverse proxy, or pass the page in the server’s assets.',
  },
  {
    name: 'headers',
    required: true,
    description:
      'Returns your app’s session headers. It runs for every request, so a refreshed token is picked up.',
  },
  {
    name: 'channel',
    required: true,
    description: (
      <>
        <code>web</code> or <code>desktop-direct</code>: how the app is
        distributed, not its operating system or its store. It describes the app
        in <code>client.descriptor</code> and changes no request.
      </>
    ),
  },
  {
    name: 'openUrl',
    required: true,
    description:
      'Opens the checkout and the management page: the page itself on the web, the system browser on desktop.',
  },
  {
    name: 'fetch',
    description: 'Replaces the global fetch, for example in tests.',
  },
];

interface Method {
  call: string;
  answers: string;
  openiap: ReactNode;
}

const METHODS: Method[] = [
  {
    call: 'HostedCheckoutClient.connect(options)',
    answers:
      'Reads the catalog and returns { client, products }; the calls below can be destructured from client',
    openiap: (
      <>
        Replaces{' '}
        <Link to="/docs/apis/init-connection">
          <code>initConnection</code>
        </Link>
      </>
    ),
  },
  {
    call: 'fetchProducts({ skus, type })',
    answers:
      'The catalog of one type, narrowed by product id when given: in-app products when type is unset, as in the Client Protocol, and everything for all',
    openiap: (
      <Link to="/docs/apis/fetch-products">
        <code>fetchProducts</code>
      </Link>
    ),
  },
  {
    call: 'requestPurchase(productId, { returnUrl, idempotencyKey })',
    answers: 'Creates a purchase attempt, opens its checkout, and returns it',
    openiap: (
      <>
        Differs from{' '}
        <Link to="/docs/apis/request-purchase">
          <code>requestPurchase</code>
        </Link>
        : one product id, and an attempt instead of a purchase
      </>
    ),
  },
  {
    call: 'waitForAttempt(attemptId, options)',
    answers: 'Reads the attempt with backoff until its status is final',
    openiap: 'Replaces the purchase listeners',
  },
  {
    call: 'getAttempt(attemptId, { signal })',
    answers: 'Reads the attempt once',
    openiap: 'None',
  },
  {
    call: 'cancelAttempt(attemptId)',
    answers:
      'Closes an unpaid checkout; answers succeeded when it was paid after all',
    openiap: 'None',
  },
  {
    call: 'finishTransaction({ purchase })',
    answers:
      'Consumes a consumable or acknowledges anything else; safe to call again',
    openiap: (
      <Link to="/docs/apis/finish-transaction">
        <code>finishTransaction</code>
      </Link>
    ),
  },
  {
    call: 'getAvailablePurchases()',
    answers:
      'Owned non-consumables, unfinished consumables, and the purchases of live subscriptions',
    openiap: (
      <Link to="/docs/apis/get-available-purchases">
        <code>getAvailablePurchases</code>
      </Link>
    ),
  },
  {
    call: 'restorePurchases()',
    answers:
      'Reads the purchases from the server again and returns nothing; the server already holds them all',
    openiap: (
      <Link to="/docs/apis/restore-purchases">
        <code>restorePurchases</code>
      </Link>
    ),
  },
  {
    call: 'getActiveSubscriptions(ids)',
    answers: 'The subscriptions that grant access now, grace period included',
    openiap: (
      <Link to="/docs/apis/get-active-subscriptions">
        <code>getActiveSubscriptions</code>
      </Link>
    ),
  },
  {
    call: 'hasActiveSubscriptions(ids)',
    answers: 'Whether one of them is active',
    openiap: (
      <Link to="/docs/apis/has-active-subscriptions">
        <code>hasActiveSubscriptions</code>
      </Link>
    ),
  },
  {
    call: 'changeSubscription(productId)',
    answers: 'Upgrades now with a prorated charge, or downgrades at renewal',
    openiap: 'None',
  },
  {
    call: 'setAutoRenew(willRenew)',
    answers: 'false cancels at the period end; true undoes that',
    openiap: 'None',
  },
  {
    call: 'deepLinkToSubscriptions({ returnUrl })',
    answers: 'Opens the provider’s management page',
    openiap: (
      <Link to="/docs/apis/deep-link-to-subscriptions">
        <code>deepLinkToSubscriptions</code>
      </Link>
    ),
  },
  {
    call: 'getEntitlements()',
    answers: 'The product ids the account is entitled to',
    openiap: 'None',
  },
  {
    call: 'entitlements()',
    answers:
      'The Commerce Protocol EntitlementsResult, with each subscription’s state',
    openiap: 'None',
  },
  {
    call: 'renewNow()',
    answers:
      'Runs a Stripe sandbox renewal now, when the server was started with sandboxRenewal',
    openiap: 'None',
  },
];

const METHOD_COLUMNS: DataTableColumn<Method>[] = [
  { header: 'Call', cell: (row) => <code>{row.call}</code> },
  { header: 'What it does', cell: (row) => row.answers },
  { header: 'Same call in the mobile SDKs', cell: (row) => row.openiap },
];

interface WaitOption {
  name: string;
  fallback: string;
  description: string;
}

const WAIT_OPTIONS: WaitOption[] = [
  {
    name: 'timeoutMs',
    fallback: '5 minutes',
    description:
      'Returns the last status read when the time runs out. When no read succeeded, it throws the last failure, or network-error when the server never answered.',
  },
  {
    name: 'initialDelayMs',
    fallback: '1 second',
    description: 'The first wait between reads. Each wait doubles.',
  },
  {
    name: 'maxDelayMs',
    fallback: '10 seconds',
    description: 'The longest wait between reads.',
  },
  {
    name: 'wake',
    fallback: 'None',
    description:
      'A Wake object. Call wake.wake() when the browser returns, and the next read happens at once.',
  },
  {
    name: 'signal',
    fallback: 'None',
    description: 'An AbortSignal that ends the wait as the timeout does.',
  },
  {
    name: 'onUpdate',
    fallback: 'None',
    description: 'Called with the attempt each time its status changes.',
  },
];

const WAIT_COLUMNS: DataTableColumn<WaitOption>[] = [
  { header: 'Option', cell: (row) => <code>{row.name}</code> },
  { header: 'Default', cell: (row) => row.fallback },
  { header: 'What it does', cell: (row) => row.description },
];

interface Status {
  status: string;
  final: boolean;
  meaning: string;
  action: string;
}

const STATUSES: Status[] = [
  {
    status: 'pending',
    final: false,
    meaning:
      'The checkout is open and unpaid. A declined card keeps it here, since the buyer can try another',
    action: 'Wait, or cancel it when the buyer left',
  },
  {
    status: 'processing',
    final: false,
    meaning: 'The provider is still confirming the payment',
    action: 'Wait again later with the same id; do not start a second checkout',
  },
  {
    status: 'succeeded',
    final: true,
    meaning: 'The payment is confirmed and granted',
    action: 'Deliver the purchase whose id is the attempt’s id, then finish it',
  },
  {
    status: 'cancelled',
    final: true,
    meaning: 'The checkout was closed or expired unpaid',
    action: 'Offer the product again',
  },
  {
    status: 'failed',
    final: true,
    meaning:
      'The payment failed, was taken back before it was confirmed, or does not match the attempt',
    action: 'Grant nothing and let the buyer try again',
  },
];

const STATUS_COLUMNS: DataTableColumn<Status>[] = [
  {
    header: 'Status',
    cell: (row) => (
      <>
        <code>{row.status}</code>
        {row.final ? ' (final)' : ''}
      </>
    ),
  },
  { header: 'Meaning', cell: (row) => row.meaning },
  { header: 'What to do', cell: (row) => row.action },
];

interface ErrorRow {
  code: string;
  when: string;
  action: string;
}

const ERRORS: ErrorRow[] = [
  {
    code: 'already-owned',
    when: 'The account owns the non-consumable, or has a subscription that has not ended',
    action:
      'Read the purchases again. For a subscription, change the plan or open the management page; the message says which',
  },
  {
    code: 'purchase-in-progress',
    when: 'An earlier checkout could not be closed, or its payment is still being confirmed',
    action: 'Wait for the earlier attempt before starting another',
  },
  {
    code: 'item-unavailable',
    when: 'The product is not in the server’s catalog',
    action: 'Fetch the products again',
  },
  {
    code: 'item-not-owned',
    when: 'There is no subscription to change, renew, or manage, or the purchase to finish was refunded or disputed',
    action:
      'Read the subscriptions or purchases again, and deliver nothing that is gone',
  },
  {
    code: 'purchase-error',
    when: 'The plan cannot change now: a renewal payment failed, or the subscription is set to cancel',
    action:
      'Have the buyer settle the payment on the management page, or turn renewal back on with setAutoRenew(true), then change the plan',
  },
  {
    code: 'network-error',
    when: 'The server could not be reached or did not answer in time',
    action:
      'Read the attempt or the subscription before retrying: the server may have done the work',
  },
  {
    code: 'service-error',
    when: 'The payment provider refused or did not answer, the server failed, or it sent a page URL the client will not open or an answer that is not JSON or has the wrong shape',
    action:
      'Retry later. After a failed plan or renewal change, read the subscription first',
  },
  {
    code: 'developer-error',
    when: 'The request is wrong: no signed-in account, a return URL on another origin, an unknown id, or a plain-http server',
    action: 'Fix the app; the message names the cause',
  },
  {
    code: 'purchase-verification-failed',
    when: 'verifyPurchaseWithProvider: IAPKit rejected the purchase data, or its answer could not be read. A refused key is developer-error; a rate limit or an outage is service-error',
    action:
      'Grant nothing, leave the purchase unfinished, and check the data the message names',
  },
];

const ERROR_COLUMNS: DataTableColumn<ErrorRow>[] = [
  { header: 'Code', cell: (row) => <code>{row.code}</code> },
  { header: 'When', cell: (row) => row.when },
  { header: 'What to do', cell: (row) => row.action },
];

const SERVER_OPTIONS: Option[] = [
  {
    name: 'publicUrl',
    required: true,
    description:
      'The origin buyers reach. Checkouts return through it, and a returnUrl must be on it.',
  },
  {
    name: 'store',
    required: true,
    description: (
      <>
        A <code>LedgerStore</code>: <code>load()</code> returns the saved state
        and <code>save(state)</code> replaces it. Both are synchronous.{' '}
        <code>fileLedgerStore(directory)</code> is the built-in one.
      </>
    ),
  },
  {
    name: 'catalog',
    required: true,
    description: (
      <>
        The products you sell; see <a href="#catalog">Catalog</a>.
      </>
    ),
  },
  {
    name: 'provider',
    required: true,
    description: (
      <>
        <code>StripeCheckoutProvider</code>, <code>PaddleCheckoutProvider</code>
        , or <a href="#custom-provider">your own</a>.
      </>
    ),
  },
  {
    name: 'authenticate',
    required: true,
    description:
      'Turns request headers into your account id. Return null to refuse the request with 401.',
  },
  {
    name: 'allowLoopbackReturn',
    description:
      'Also accepts an http loopback returnUrl. Turn it on for a desktop app.',
  },
  {
    name: 'onPurchaseRevoked',
    description:
      'A refund or dispute took a one-time purchase back. Take back what you delivered.',
  },
  {
    name: 'onPurchaseRestored',
    description:
      'You won the dispute that had revoked a one-time purchase. Deliver it again.',
  },
  {
    name: 'assets',
    description:
      'Pages served beside the API, by path. Paddle’s checkout page goes here.',
  },
  {
    name: 'log',
    description:
      'Receives one line per event. Without it, only REFUND NEEDED is written, to console.error.',
  },
];

const CATALOG_FIELDS: Option[] = [
  {
    name: 'id',
    required: true,
    description:
      'Your product id. Stripe product ids allow only letters, digits, _ and -, so two ids that differ only in other characters are refused.',
  },
  {
    name: 'title, description',
    required: true,
    description:
      'Your app shows both. The checkout shows the title; Paddle’s also records the description.',
  },
  {
    name: 'type',
    required: true,
    description: (
      <>
        <code>consumable</code>, <code>non-consumable</code>, or{' '}
        <code>subscription</code>.
      </>
    ),
  },
  {
    name: 'priceMinor, currency',
    required: true,
    description:
      'The charge in the currency’s minor unit, such as 499 and USD. A payment of any other amount grants nothing.',
  },
  {
    name: 'displayPrice',
    required: true,
    description:
      'The price text your app shows. Nothing checks it against priceMinor, so change both together.',
  },
  {
    name: 'subscriptionPeriod',
    description: (
      <>
        Subscriptions: <code>month</code> or <code>year</code>.
      </>
    ),
  },
  {
    name: 'subscriptionTier',
    description:
      'Subscriptions: a higher number is an upgrade, which switches now. Any other change waits for the renewal.',
  },
];

interface Credential {
  provider: string;
  option: string;
  accepts: string;
}

const CREDENTIALS: Credential[] = [
  {
    provider: 'Stripe',
    option: 'secretKey',
    accepts: 'sk_test_, rk_test_, or rkcs_test_',
  },
  { provider: 'Stripe', option: 'webhookSecret', accepts: 'whsec_' },
  {
    provider: 'Paddle',
    option: 'apiKey',
    accepts: 'pdl_sdbx_apikey_',
  },
  { provider: 'Paddle', option: 'webhookSecret', accepts: 'pdl_ntfset_' },
  {
    provider: 'Paddle',
    option: 'clientToken',
    accepts: 'test_, a client-side token',
  },
];

const CREDENTIAL_COLUMNS: DataTableColumn<Credential>[] = [
  { header: 'Provider', cell: (row) => row.provider },
  { header: 'Option', cell: (row) => <code>{row.option}</code> },
  { header: 'Accepts', cell: (row) => row.accepts },
];

interface WebhookEvents {
  group: string;
  stripe: string[];
  paddle: string[];
}

const WEBHOOK_EVENTS: WebhookEvents[] = [
  {
    group: 'Checkout',
    stripe: [
      'checkout.session.completed',
      'checkout.session.async_payment_succeeded',
      'checkout.session.async_payment_failed',
      'checkout.session.expired',
    ],
    paddle: [
      'transaction.paid',
      'transaction.completed',
      'transaction.payment_failed',
      'transaction.past_due',
      'transaction.canceled',
    ],
  },
  {
    group: 'Subscription',
    stripe: [
      'customer.subscription.created',
      'customer.subscription.updated',
      'customer.subscription.deleted',
      'customer.subscription.paused',
      'customer.subscription.resumed',
      'invoice.paid',
      'invoice.payment_failed',
      'subscription_schedule.updated',
      'subscription_schedule.released',
      'subscription_schedule.completed',
      'subscription_schedule.canceled',
    ],
    paddle: [
      'subscription.created',
      'subscription.activated',
      'subscription.updated',
      'subscription.canceled',
      'subscription.past_due',
      'subscription.paused',
      'subscription.resumed',
      'subscription.trialing',
    ],
  },
  {
    group: 'Refund and dispute',
    stripe: [
      'charge.refunded',
      'charge.dispute.created',
      'charge.dispute.closed',
    ],
    paddle: ['adjustment.created', 'adjustment.updated'],
  },
];

const eventList = (events: string[]) => (
  <ul>
    {events.map((event) => (
      <li key={event}>
        <code>{event}</code>
      </li>
    ))}
  </ul>
);

const WEBHOOK_COLUMNS: DataTableColumn<WebhookEvents>[] = [
  { header: 'Group', cell: (row) => row.group },
  { header: 'Stripe', cell: (row) => eventList(row.stripe) },
  { header: 'Paddle', cell: (row) => eventList(row.paddle) },
];

const ERROR_EXAMPLE = `import { PurchaseError } from '@hyodotdev/openiap-web';
import { requestPurchase, waitForAttempt } from './iap'; // see initConnection

try {
  const attempt = await requestPurchase('premium_monthly', { returnUrl });
  const settled = await waitForAttempt(attempt.id, { wake });
  // A failed or cancelled attempt is returned, not thrown.
  if (settled.status === 'failed') showMessage('The payment did not go through.');
} catch (error) {
  if (!(error instanceof PurchaseError)) throw error;
  if (error.code === 'already-owned') await refreshPurchases();
  else showMessage(error.message);
}`;

export default function HostedCheckoutReference() {
  useScrollToHash();
  return (
    <div className="doc-page">
      <SEO
        title="Hosted checkout reference"
        description="Experimental: options, methods, statuses, error codes, and webhook events of the OpenIAP hosted-checkout client and server for web, Windows, and Linux apps."
        path="/docs/guides/hosted-checkout-reference"
        keywords="HostedCheckoutClient, CheckoutServer, StripeCheckoutProvider, PaddleCheckoutProvider, waitForAttempt, hosted checkout errors, Stripe webhook events, Paddle webhook events"
      />
      <h1>Hosted checkout reference</h1>
      <p>
        Look up the options, calls, and codes of{' '}
        <code>@hyodotdev/openiap-web</code> here. To build a purchase step by
        step, start with{' '}
        <Link to="/docs/setup/platform/web">Web and Linux Setup</Link>.
      </p>
      <Callout kind="important" title="Alpha">
        The package is an alpha, versioned <code>0.0.x</code>, and anything on
        this page can change between releases.
      </Callout>

      <section>
        <AnchorLink id="client" level="h2">
          Client
        </AnchorLink>
        <AnchorLink id="client-options" level="h3">
          Connect options
        </AnchorLink>
        <DataTable
          columns={OPTION_COLUMNS}
          rows={CLIENT_OPTIONS}
          rowKey={(row) => row.name}
        />

        <AnchorLink id="client-methods" level="h3">
          Methods
        </AnchorLink>
        <p>
          The calls keep the names of the <Link to="/docs/apis">OpenIAP</Link>{' '}
          calls where they do the same thing. There is no connection to end and
          there are no purchase listeners.
        </p>
        <DataTable
          columns={METHOD_COLUMNS}
          rows={METHODS}
          rowKey={(row) => row.call}
        />
        <p>
          Send a new <code>idempotencyKey</code> for each purchase the buyer
          starts, and the same one when you retry that request: a repeated key
          returns the same attempt and opens no second checkout.
        </p>

        <AnchorLink id="wait-options" level="h3">
          waitForAttempt options
        </AnchorLink>
        <DataTable
          columns={WAIT_COLUMNS}
          rows={WAIT_OPTIONS}
          rowKey={(row) => row.name}
        />
        <p>
          A read that fails with <code>network-error</code> or{' '}
          <code>service-error</code> is tried again. Any other code ends the
          wait at once, and so does a 4xx answer without a known code, except
          408, 425, and 429.
        </p>

        <AnchorLink id="attempt-status" level="h3">
          Attempt status
        </AnchorLink>
        <DataTable
          columns={STATUS_COLUMNS}
          rows={STATUSES}
          rowKey={(row) => row.status}
        />
        <p>
          An attempt that has been <code>processing</code> for seven days ends{' '}
          <code>failed</code>. Only a one-time payment in dispute stays open
          longer: it is granted if you win.
        </p>
      </section>

      <section>
        <AnchorLink id="errors" level="h2">
          Errors
        </AnchorLink>
        <p>
          A request that fails rejects with a <code>PurchaseError</code> whose{' '}
          <code>code</code> is a Client Protocol{' '}
          <Link to="/docs/errors">error code</Link>.
        </p>
        <DataTable
          columns={ERROR_COLUMNS}
          rows={ERRORS}
          rowKey={(row) => row.code}
        />
        <CodeBlock language="typescript" children={ERROR_EXAMPLE} />
      </section>

      <section>
        <AnchorLink id="server" level="h2">
          Server
        </AnchorLink>
        <AnchorLink id="server-options" level="h3">
          CheckoutServer options
        </AnchorLink>
        <DataTable
          columns={OPTION_COLUMNS}
          rows={SERVER_OPTIONS}
          rowKey={(row) => row.name}
        />

        <AnchorLink id="catalog" level="h3">
          Catalog
        </AnchorLink>
        <p>
          Each product is a <code>CatalogProduct</code>. You create no products
          in the Stripe or Paddle dashboard: the server sends the price with
          each checkout.
        </p>
        <DataTable
          columns={OPTION_COLUMNS}
          rows={CATALOG_FIELDS}
          rowKey={(row) => row.name}
        />

        <AnchorLink id="credentials" level="h3">
          Provider credentials
        </AnchorLink>
        <p>
          A provider’s constructor throws when a key does not have one of these
          prefixes, so a live key stops the server at startup. Keep the keys in
          the server’s environment; only Paddle’s client-side token reaches a
          page.
        </p>
        <DataTable
          columns={CREDENTIAL_COLUMNS}
          rows={CREDENTIALS}
          rowKey={(row) => `${row.provider} ${row.option}`}
        />
        <p>
          <code>StripeCheckoutProvider</code> also takes{' '}
          <code>sandboxRenewal: true</code>, which turns on{' '}
          <code>renewNow()</code>. <code>PaddleCheckoutProvider</code> needs{' '}
          <code>checkoutUrl</code>, the address of{' '}
          <Link to="/docs/setup/platform/web#paddle">its checkout page</Link>.
        </p>

        <AnchorLink id="webhook-events" level="h3">
          Webhook events
        </AnchorLink>
        <p>
          Subscribe your endpoint to these events. An event only tells the
          server what to read again from the provider’s API, so a delayed or
          repeated delivery grants nothing extra.
        </p>
        <DataTable
          columns={WEBHOOK_COLUMNS}
          rows={WEBHOOK_EVENTS}
          rowKey={(row) => row.group}
        />
        <p>
          The server answers <code>400</code> for a bad signature. It answers{' '}
          <code>502</code> when it could not apply an event, so the provider
          delivers it again.
        </p>

        <AnchorLink id="custom-provider" level="h3">
          Another payment provider
        </AnchorLink>
        <p>
          Implement <code>CheckoutProvider</code> from{' '}
          <code>@hyodotdev/openiap-web/server</code>: create, read, and cancel a
          checkout; read, change, and cancel a subscription; turn its renewal
          off and on; read a payment; open the management page; and verify a
          webhook. Every call must settle, because an account’s purchase
          requests run one after another. Purchases then report{' '}
          <code>store: &apos;unknown&apos;</code> with your provider’s{' '}
          <code>storeId</code>. The{' '}
          <a href={`${REPO}/web/src/server/provider.ts`}>interface</a> documents
          each method.
        </p>
      </section>

      <section>
        <AnchorLink id="http" level="h2">
          HTTP contract
        </AnchorLink>
        <p>
          The client talks to the server over plain JSON routes under{' '}
          <code>/v1</code>. To write a server in another language, or to call
          one without the client, follow the{' '}
          <a href={`${REPO}/web/CONTRACT.md`}>HTTP contract</a>: it lists every
          route, body, status, and error.
        </p>
      </section>
    </div>
  );
}
