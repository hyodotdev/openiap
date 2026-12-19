import { COMMERCE_PROTOCOL_INSTALL } from '../../../lib/config';
import { COMMERCE_PROTOCOL_LINKS } from '../../../lib/config';
import { Link, useLocation } from 'react-router-dom';
import httpBinding from '@hyodotdev/openiap-commerce-protocol/generated/bindings/http-binding.json';
import evidence from '@hyodotdev/openiap-commerce-protocol/examples/verify-purchase-request.json';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import PackageInstall from '../../../components/PackageInstall';
import SEO from '../../../components/SEO';
import CommercePurchaseJourney from '../../../components/CommercePurchaseJourney';
import {
  COMMERCE_IMPLEMENTATIONS,
  COMMERCE_STORE_LABELS,
  isCommerceStore,
  type CommerceStore,
} from '../../../lib/commerceImplementations';
import { useScrollToHash } from '../../../hooks/useScrollToHash';

const EVIDENCE: Record<CommerceStore, { request: object; note: string }> = {
  apple: {
    request: evidence,
    note: 'Replace the illustrative JWS with the StoreKit transaction JWS the app received.',
  },
  google: {
    request: { store: 'google', google: { purchaseToken: '…' } },
    note: 'Use the purchase token Google Play returned to the app.',
  },
  amazon: {
    request: {
      store: 'amazon',
      amazon: { userId: '…', receiptId: '…', sandbox: true },
    },
    note: 'Use the Amazon user ID and receipt ID from the purchase response, and keep sandbox only for App Tester receipts. Before binding, confirm the Amazon user belongs to the signed-in session.',
  },
  horizon: {
    request: { store: 'horizon', horizon: { userId: '…', sku: '…' } },
    note: 'Use the Meta user ID and the add-on SKU. Before binding, confirm the Meta user belongs to the signed-in session.',
  },
};

// Evidence members from specs/commerce-protocol/schema/05-operations.graphql.
const ALPHA_STORES = [
  {
    name: 'Stripe',
    evidence: 'The Checkout Session id the hosted checkout returned',
    bind: 'Binds, once your backend has matched the checkout to the user',
    request: { store: 'stripe', stripe: { checkoutSessionId: 'cs_…' } },
  },
  {
    name: 'Paddle',
    evidence: 'The transaction id the checkout returned',
    bind: 'Binds, once your backend has matched the checkout to the user',
    request: { store: 'paddle', paddle: { transactionId: 'txn_…' } },
  },
  {
    name: 'Microsoft Store',
    evidence:
      'The add-on’s product id and Store ID, and the Store ID keys the app makes on the device',
    bind: 'UNSUPPORTED_STORE: verify each time instead',
    request: {
      store: 'microsoft',
      microsoft: {
        productId: '…',
        storeProductId: '…',
        collectionsKey: '…',
        purchaseKey: '…',
      },
    },
  },
];

const ALPHA_EVIDENCE = ALPHA_STORES.map(
  (row) => `// ${row.name}\n${JSON.stringify(row.request, null, 2)}`
).join('\n\n');

function CommerceGettingStarted(): React.JSX.Element {
  useScrollToHash();
  const { search } = useLocation();
  const requestedStore = new URLSearchParams(search).get('store');
  const store = isCommerceStore(requestedStore) ? requestedStore : 'apple';
  const operationOf = (name: string): (typeof httpBinding.operations)[number] =>
    httpBinding.operations.find((operation) => operation.name === name)!;
  const pathOf = (name: string): string => operationOf(name).path;

  return (
    <div className="doc-page">
      <SEO
        title="Commerce Protocol: Call a Provider"
        path="/protocols/commerce/getting-started"
        description="Connect your backend to a provider: verify a purchase, bind it to a user, and read access."
      />
      <h1>Call a provider</h1>
      <p>
        Your backend calls a provider to verify a purchase, bind it to your
        user, and read access. This guide follows one purchase through those
        calls: Alice buys Premium in your app, and you follow it from the
        store’s payment screen to the moment she can open paid content.
      </p>
      <p>
        At each step, compare two implementations:{' '}
        <a href={COMMERCE_IMPLEMENTATIONS.example.url}>
          openiap-commerce-protocol-example
        </a>{' '}
        makes the flow visible with a local dashboard and fictional purchases;{' '}
        <a href={COMMERCE_IMPLEMENTATIONS.kit.url}>IAPKit</a> connects the same
        contract to store services. Follow the behavior first, then open either
        implementation’s code when you need it.
      </p>
      <p>
        IAPKit accepts Apple, Google and Amazon subscription notifications;
        Amazon notifications refresh RVS before changing access. Its Amazon
        subscription lifecycle is in{' '}
        <a href="https://kit.openiap.dev/docs/verification/amazon">beta</a>;
        validate the documented live store transitions before production use.
        Amazon and Horizon ownership is also rechecked on each entitlements
        read. The example simulates these store responses locally. Another
        provider can work differently; its{' '}
        <Link to="/protocols/commerce/capabilities">capabilities</Link> say what
        it supports. Choose your store below to follow the matching path.
      </p>
      <p>
        Stripe, Paddle, and Microsoft Store purchases are in alpha and not in
        the recorded walkthrough below, which compares the two implementations
        on four stores. Their calls are in{' '}
        <Link to={{ search, hash: '#alpha-stores' }}>
          Stripe, Paddle, and Microsoft Store
        </Link>
        .
      </p>
      <div id="purchase-flow">
        <CommercePurchaseJourney />
      </div>
      <p className="commerce-guide-next">
        <Link to="/protocols/commerce/ecosystem#composition-proof">
          See the same app switch between the example and IAPKit →
        </Link>
      </p>
      <p className="commerce-guide-next">
        Ready to build?{' '}
        <Link to={{ pathname: '/protocols/commerce/implementation', search }}>
          Choose your services and build it →
        </Link>
      </p>
      <div className="commerce-technical-reference">
        <p>Use these steps when wiring a backend or checking your AI’s code.</p>
        <section>
          <AnchorLink id="install-contract" level="h2">
            1. Install the contract
          </AnchorLink>
          <PackageInstall packageName={COMMERCE_PROTOCOL_INSTALL} />
          <p>
            The package gives your backend the contract, schemas, and
            conformance tools. Obtain a compatible provider endpoint and
            credentials separately.
          </p>
          <p>
            To explore first, open the{' '}
            <Link to="/protocols/commerce#build-walkthrough">
              recorded purchase flow
            </Link>
            , or{' '}
            <Link
              to={{
                pathname: '/protocols/commerce/implementation',
                search,
                hash: '#local-example',
              }}
            >
              run the reference dashboard
            </Link>
            . To implement your own provider, give your AI the{' '}
            <Link
              to={{
                pathname: '/protocols/commerce/implementation',
                search,
                hash: '#build-brief',
              }}
            >
              build brief
            </Link>
            .
          </p>
        </section>

        <section>
          <AnchorLink id="connect" level="h2">
            2. Connect to a provider
          </AnchorLink>
          <p>
            Obtain the base URL, supported store configuration, and the
            verification and server credentials from your provider. A provider
            issues its own credentials; OpenIAP has no registration service.{' '}
            <Link to="/protocols/commerce/implementation#iapkit">
              Choose your services
            </Link>{' '}
            compares the current implementations. Each request sends one as{' '}
            <code>Authorization: Bearer &lt;credential&gt;</code>. Keep the
            server credential in your backend. These shell examples assume{' '}
            <code>curl</code> and <code>jq</code>.
          </p>
          <CodeBlock language="bash">{`export COMMERCE_BASE_URL='https://your-provider.example'
# Set these through your local secret manager or environment.
# COMMERCE_VERIFICATION_TOKEN: the verification credential
# COMMERCE_SERVER_TOKEN: the server credential

curl --fail-with-body "$COMMERCE_BASE_URL${pathOf('providerCapabilities')}"`}</CodeBlock>
          <p>
            Inspect <code>profiles</code>, <code>bindings</code>, and the
            selected store’s <code>implementation</code> support. This flow
            needs <code>verification</code>, <code>accountLifecycle</code>,{' '}
            <code>entitlements</code>, and <code>rest</code> at compatible major
            versions. An events-only descriptor does not establish operation
            support. See{' '}
            <Link to="/protocols/commerce/capabilities">capabilities</Link> for
            the full descriptor.
          </p>
        </section>

        <section>
          <AnchorLink id="verify-bind-read" level="h2">
            3. Verify, bind, and read access
          </AnchorLink>
          <p>
            Save the {COMMERCE_STORE_LABELS[store]} evidence below as{' '}
            <code>evidence.json</code>; it follows the store chosen above.{' '}
            {EVIDENCE[store].note} Your provider must be configured for that app
            and store environment.
          </p>
          <CodeBlock language="json">
            {JSON.stringify(EVIDENCE[store].request, null, 2)}
          </CodeBlock>
          <CodeBlock language="bash">{`curl --fail-with-body "$COMMERCE_BASE_URL${pathOf('verifyPurchase')}" \\
  -H "Authorization: Bearer $COMMERCE_VERIFICATION_TOKEN" \\
  -H 'Content-Type: application/json' \\
  --data-binary @evidence.json`}</CodeBlock>
          <p>
            A successful response carries <code>isValid</code>. A store
            rejection is still a successful operation with{' '}
            <code>isValid: false</code>.<code> VERIFICATION_FAILED</code> means
            no verdict was obtained; retry according to your failure policy.
            Neither a verdict nor its advisory
            <code> state</code> identifies the app user or answers their current
            access.
          </p>
          <p>
            Your backend authenticates the user and checks that it may associate
            this purchase with them. Select <code>COMMERCE_USER_ID</code> from
            that session and ownership policy. A user ID submitted by the app
            and possession of a receipt are not sufficient authorization.
          </p>
          <CodeBlock language="bash">{`# Run on your backend; COMMERCE_USER_ID is selected by your authenticated handler.
jq --arg userId "$COMMERCE_USER_ID" '. + {userId: $userId}' \\
  evidence.json > binding.json

curl --fail-with-body "$COMMERCE_BASE_URL${pathOf('bindPurchase')}" \\
  -H "Authorization: Bearer $COMMERCE_SERVER_TOKEN" \\
  -H 'Content-Type: application/json' \\
  --data-binary @binding.json`}</CodeBlock>
          <p>
            Continue after <code>bound: true</code>. For a store the provider
            integrates, a <code>bound: false</code> result intentionally does
            not distinguish unknown evidence from a purchase belonging to
            someone else; other stores fail with UNSUPPORTED_STORE instead. Do
            not transfer the binding or grant access on that result; use your
            provider’s recovery process. The association can remain bound even
            when the subscription is expired.
          </p>
          <CodeBlock language="bash">{`curl --fail-with-body --get "$COMMERCE_BASE_URL${pathOf('entitlements')}" \\
  -H "Authorization: Bearer $COMMERCE_SERVER_TOKEN" \\
  --data-urlencode "userId=$COMMERCE_USER_ID"`}</CodeBlock>
          <p>
            Gate product-specific features on membership in{' '}
            <code>productIds</code>. An empty list is a complete answer with no
            current access. An operation error is not an empty list. The{' '}
            <code>subscriptions</code> array contains the tokenless records
            supporting that answer. For a simple “any active subscription?”
            check, use <code>subscriptionStatus.active</code>.
          </p>
          <Callout title="Keep an access decision current">
            This is a decision at provider read time. When caching a supporting
            record, respect its <code>expiresAt</code> and your freshness
            policy; re-read before relying on a stale result. An absent expiry
            is not a promise of permanent access. Never turn a failed refresh
            into a successful grant.
          </Callout>
        </section>

        <section>
          <AnchorLink id="alpha-stores" level="h2">
            Stripe, Paddle, and Microsoft Store (alpha)
          </AnchorLink>
          <p>
            These three stores are experimental:{' '}
            <a href={`${COMMERCE_PROTOCOL_LINKS.spec}#12-versioning`}>
              SPEC.md §12
            </a>{' '}
            lets their evidence change or be removed in a minor version. The
            calls and credentials are the ones in step 3. Only the evidence and
            what a provider can do with it differ.
          </p>
          <table className="doc-table">
            <thead>
              <tr>
                <th>Store</th>
                <th>Evidence</th>
                <th>
                  <code>bindPurchase</code>
                </th>
              </tr>
            </thead>
            <tbody>
              {ALPHA_STORES.map((row) => (
                <tr key={row.name}>
                  <td>
                    <strong>{row.name}</strong>
                  </td>
                  <td>{row.evidence}</td>
                  <td>{row.bind}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <CodeBlock language="json">{ALPHA_EVIDENCE}</CodeBlock>
          <ul>
            <li>
              A Stripe or Paddle id is a pointer, not proof. The provider reads
              the checkout with its own credentials, and anyone who learns the
              id can submit it. Before <code>bindPurchase</code>, check in your
              backend that the checkout was created for the signed-in user.
            </li>
            <li>
              A Microsoft Store ID key expires, so a provider cannot check a
              binding again later. <code>bindPurchase</code> answers{' '}
              <code>UNSUPPORTED_STORE</code>, and the purchase does not appear
              in an entitlements read. Send fresh keys to{' '}
              <code>verifyPurchase</code> each time you need an answer.
            </li>
            <li>
              The Store names a subscription only by its Store ID, so that
              result has no <code>productId</code>. Grant the product your
              catalog maps to <code>storeProductId</code>, never the{' '}
              <code>productId</code> the app sent.
            </li>
            <li>
              IAPKit receives no notifications from these stores, so their
              purchases produce no lifecycle events. Verify again, or read
              entitlements, when you need the current state.
            </li>
          </ul>
        </section>

        <section>
          <AnchorLink id="ongoing-access" level="h2">
            4. Handle changes after purchase
          </AnchorLink>
          <p>
            If the provider declares <code>events</code>, register an HTTPS
            backend destination using its management interface and exchange a
            webhook secret. Destination registration is provider-specific.
            Follow the{' '}
            <Link to="/protocols/commerce/webhooks#signature">
              receiver steps
            </Link>{' '}
            to authenticate and persist each delivery before acknowledging it.
          </p>
          <p>
            Use events to trigger an authoritative entitlement refresh when you
            cannot safely correlate purchases, especially across multiple
            subscriptions or product changes. Without events, use bounded server
            reads at the points your application needs a current answer.{' '}
            <a href={`${COMMERCE_PROTOCOL_LINKS.spec}#23-entitlement`}>
              SPEC.md §2.3
            </a>{' '}
            defines when a subscription grants access.
          </p>
          <p>
            When an authenticated user deletes their account, call{' '}
            <Link to="/protocols/commerce/operations#eraseUser">
              <code>eraseUser</code>
            </Link>{' '}
            from your backend. The provider erases its own identity records;
            arrange erasure separately for copies already delivered to your
            backend and connected services.
          </p>
          <CodeBlock language="bash">{`jq -n --arg userId "$COMMERCE_USER_ID" '{userId: $userId}' > erasure.json

curl --fail-with-body "$COMMERCE_BASE_URL${pathOf('eraseUser')}" \\
  -H "Authorization: Bearer $COMMERCE_SERVER_TOKEN" \\
  -H 'Content-Type: application/json' \\
  --data-binary @erasure.json`}</CodeBlock>
          <p>
            A <code>{operationOf('eraseUser').successStatus}</code> with{' '}
            <code>accepted: true</code> acknowledges the request. When the
            answer carries a job <code>status</code>, send the same request
            again to read the job&apos;s progress: repeating it is safe and
            reports the current job. The provider&apos;s cleanup is finished at{' '}
            <code>completed</code>.
          </p>
          <p>
            Continue with the{' '}
            <Link to="/protocols/commerce/operations">operation reference</Link>
            , <Link to="/protocols/commerce/graphql">GraphQL binding</Link>, or{' '}
            <Link to="/protocols/commerce/implementation">
              provider implementation guide
            </Link>
            .
          </p>
        </section>

        <section>
          <AnchorLink id="receive-events" level="h2">
            Receive subscription changes
          </AnchorLink>
          <p>
            Connect an existing backend with the ready receiver. It verifies the
            signature, validates the event, and saves it once in SQLite. You do
            not need to build a commerce provider or a store adapter.
          </p>
          <p>
            If your service only consumes events, this section is all you need.
            The purchase and access operations above belong to the app backend
            and its chosen provider; your service can keep its existing backend.
          </p>
          <p>
            The <a href={COMMERCE_PROTOCOL_LINKS.example}>example repository</a>{' '}
            includes the receiver and executable checks. AI can reuse it to
            demonstrate signed delivery, retries, tamper rejection, and
            preserved inbox entries after reopening storage.
          </p>
          <details>
            <summary>Run the receiver example locally</summary>
            <p>
              Install <a href="https://bun.sh">Bun</a>, which runs the demo,
              then clone the repository and run it. This fixture check requires
              no credentials or external services.
            </p>
            <CodeBlock language="bash">{`git clone ${COMMERCE_PROTOCOL_LINKS.example}.git
cd openiap-commerce-protocol-example
npm install
npm run demo:consumer`}</CodeBlock>
            <p>
              <a href="/commerce-example/consumer-run.json">
                Recorded results and payloads
              </a>
            </p>
          </details>
          <details>
            <summary>Connect the receiver to your provider</summary>
            <p>
              Set <code>COMMERCE_WEBHOOK_SECRET</code> to your provider’s
              signing secret, then run <code>npm run consumer</code>. The ready
              endpoint is
              <code> http://127.0.0.1:5182/webhooks/commerce</code>. Put it
              behind your HTTPS reverse proxy, forwarding the exact body bytes
              to that local address, and register the HTTPS URL with your
              provider. The receiver accepts the public Host header forwarded by
              the proxy; its signature check authenticates the sender.
            </p>
            <p>
              Use one emitter/project and signing key per receiver database.
              <code> consumer.sqlite</code> is the durable inbox; set
              <code> COMMERCE_INBOX_PATH</code> for your persistent storage
              path. To embed the same Fetch-compatible handler in your server,
              use
              <code> createReceiver</code> from <code>webhooks.mjs</code>.
            </p>
            <p>
              The inbox preserves the signed event for your existing processing
              pipeline. Transaction and price fields are optional; a missing
              price is unknown. Each lifecycle event is not necessarily a new
              charge. Keep financial calculations in your business logic.
            </p>
          </details>
        </section>
      </div>
    </div>
  );
}

export default CommerceGettingStarted;
