import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import DataTable from '../../../components/DataTable';
import LanguageTabs from '../../../components/LanguageTabs';
import SEO from '../../../components/SEO';
import StoreConnectionCallout from '../../../components/StoreConnectionCallout';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import {
  WEB_REQUEST_PURCHASE,
  WINDOWS_REQUEST_PURCHASE,
} from '../../../lib/webWindowsExamples';
import { ExperimentalApiNote } from '../../../components/ExperimentalPlatformNotes';

interface PurchaseInProgressDeliveryRow {
  sdk: string;
  call: ReactNode;
  event: ReactNode;
}

const PURCHASE_IN_PROGRESS_DELIVERY: PurchaseInProgressDeliveryRow[] = [
  {
    sdk: 'react-native-iap',
    call: (
      <>
        Resolves with <code>[]</code>; rejects with the error on Vega OS
      </>
    ),
    event: (
      <>
        <code>purchaseErrorListener</code>, or <code>onPurchaseError</code> in{' '}
        <code>useIAP</code>
      </>
    ),
  },
  {
    sdk: 'expo-iap, crosstive-iap',
    call: 'Rejects with the error',
    event: (
      <>
        <code>purchaseErrorListener</code>, or <code>onPurchaseError</code> in{' '}
        <code>useIAP</code>
      </>
    ),
  },
  {
    sdk: 'flutter_inapp_purchase',
    call: (
      <>
        Throws <code>PurchaseError</code>
      </>
    ),
    event: <code>purchaseErrorListener</code>,
  },
  {
    sdk: 'kmp-iap',
    call: (
      <>
        Throws <code>PurchaseException</code>
      </>
    ),
    event: <code>purchaseErrorListener</code>,
  },
  {
    sdk: 'OpenIap.Maui',
    call: (
      <>
        Throws <code>OpenIapException</code>
      </>
    ),
    event: <code>OpenIapClient.Instance.PurchaseError</code>,
  },
  {
    sdk: 'godot-iap',
    call: (
      <>
        Returns <code>null</code>, as for every dispatched request
      </>
    ),
    event: (
      <>
        <code>purchase_error</code> signal
      </>
    ),
  },
  {
    sdk: 'openiap-google',
    call: (
      <>
        Throws <code>OpenIapError.PurchaseInProgress</code>
      </>
    ),
    event: (
      <>
        Listeners added with <code>addPurchaseErrorListener</code>.{' '}
        <code>OpenIapStore</code> does not record it in{' '}
        <code>status.lastError</code>
      </>
    ),
  },
];

function RequestPurchase() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="requestPurchase"
        description="Initiate a purchase flow. The result is delivered through purchaseUpdatedListener, not the return value."
        path="/docs/apis/request-purchase"
        keywords="requestPurchase, purchase flow, RequestPurchaseProps"
      />
      <h1>requestPurchase</h1>
      <p>
        Initiate a purchase flow. The result is delivered through
        purchaseUpdatedListener, not the return value.
      </p>
      <p>
        <strong>iOS:</strong> Calls <code>Product.purchase(options:)</code> and
        emits the result on the <code>Transaction.updates</code> listener — the
        return value is just the dispatch ack.{' '}
        <a
          href="https://developer.apple.com/documentation/storekit/product/purchase(options:)"
          target="_blank"
          rel="noopener noreferrer"
        >
          Apple docs
        </a>
        . <strong>Android:</strong> Calls{' '}
        <code>BillingClient.launchBillingFlow</code> and emits the result on{' '}
        <code>PurchasesUpdatedListener</code>. Subscription offers require an{' '}
        <code>offerToken</code>.{' '}
        <a
          href="https://developer.android.com/reference/com/android/billingclient/api/BillingClient#launchBillingFlow(android.app.Activity,com.android.billingclient.api.BillingFlowParams)"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google docs
        </a>
        .
      </p>

      <Callout kind="important">
        <p>
          APIs starting with <code>request</code> are event-based operations,
          not promise-based.
        </p>
        <p>
          While these APIs return values for various purposes, you should{' '}
          <strong>
            not rely on their return values for actual purchase results
          </strong>
          . Instead, listen for events through{' '}
          <Link to="/docs/events/purchase-updated-listener">
            <code>purchaseUpdatedListener</code>
          </Link>{' '}
          or{' '}
          <Link to="/docs/events/purchase-error-listener">
            <code>purchaseErrorListener</code>
          </Link>
          .
        </p>
        <p>
          This is because Apple's purchase system is fundamentally event-based,
          not promise-based. For more details, see{' '}
          <a
            href="https://github.com/hyochan/react-native-iap/issues/307#issuecomment-449208273"
            target="_blank"
            rel="noopener noreferrer"
          >
            this issue comment
          </a>
          .
        </p>
        <p>
          The <code>request</code> prefix indicates that these are event
          requests — use the appropriate listeners to handle the actual results.
        </p>
      </Callout>

      <ExperimentalApiNote />

      <h2>Signature</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`requestPurchase(props: RequestPurchaseProps): Promise<Purchase | Purchase[] | null>

type RequestPurchaseProps =
  | { request: RequestPurchasePropsByPlatforms; type: 'in-app' }
  | { request: RequestSubscriptionPropsByPlatforms; type: 'subs' }`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`func requestPurchase(_ params: RequestPurchaseProps) async throws -> RequestPurchaseResult?`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`suspend fun requestPurchase(params: RequestPurchaseProps): RequestPurchaseResult?`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`suspend fun requestPurchase(params: RequestPurchaseProps): RequestPurchaseResult?`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`Future<RequestPurchaseResult?> requestPurchase(RequestPurchaseProps params);`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`func request_purchase(props) -> Variant # Purchase or null`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`Task<RequestPurchaseResult?> RequestPurchaseAsync(RequestPurchaseProps @params);

// Result is event-based — listen via OpenIapClient.Instance.PurchaseUpdated /
// PurchaseError. The return value describes the request dispatch result.`}</CodeBlock>
          ),
          web: (
            <CodeBlock language="typescript">{`// Resolves once checkout opens
requestPurchase(
  productId: string,
  options?: { returnUrl?: string; idempotencyKey?: string },
): Promise<PurchaseAttempt>`}</CodeBlock>
          ),
          rust: (
            <CodeBlock language="rust">{`fn request_purchase(&self, store_id: &str) -> PurchaseResult`}</CodeBlock>
          ),
        }}
      </LanguageTabs>

      <StoreConnectionCallout purchaseErrorEvent />

      <AnchorLink id="parameters" level="h2">
        Parameters
      </AnchorLink>
      <p>
        Pass a single{' '}
        <Link to="/docs/types/request-purchase-props">
          <code>RequestPurchaseProps</code>
        </Link>
        , discriminated by <code>type</code>:
      </p>
      <ul className="api-params">
        <li>
          <code>type</code>{' '}
          <em>
            (required, <code>'in-app' | 'subs'</code>)
          </em>{' '}
          — Selects the request shape. Use <code>'in-app'</code> for one-time
          products and <code>'subs'</code> for subscriptions.
        </li>
        <li>
          <code>request.apple.sku</code>{' '}
          <em>
            (iOS only, <code>string</code>)
          </em>{' '}
          — <strong>iOS.</strong> Single SKU for the iOS purchase.
        </li>
        <li>
          <code>request.apple.appAccountToken</code>{' '}
          <em>
            (optional, <code>string</code>)
          </em>{' '}
          — <strong>iOS.</strong> UUID-format account token forwarded to Apple.
          Non-UUID values land as <code>null</code> on the resulting{' '}
          <code>Purchase</code>.
        </li>
        <li>
          <code>request.apple.quantity</code>{' '}
          <em>
            (optional, <code>number</code>)
          </em>{' '}
          — <strong>iOS.</strong> Quantity for consumable bulk purchases.
        </li>
        <li>
          <code>request.apple.billingPlanType</code>{' '}
          <em>
            (subscriptions only, optional,{' '}
            <code>&apos;monthly&apos; | &apos;up-front&apos;</code>)
          </em>{' '}
          — <strong>iOS 26.4+.</strong> Selects the StoreKit subscription
          billing plan, such as monthly billing with a 12-month commitment. See{' '}
          <Link to="/docs/features/subscription#ios-commitment-billing-plans">
            iOS commitment billing plans
          </Link>
          .
        </li>
        <li>
          <code>request.google.skus</code>{' '}
          <em>
            (Android only, <code>string[]</code>)
          </em>{' '}
          — <strong>Android.</strong> Product SKUs to launch the Play purchase
          flow for.
        </li>
        <li>
          <code>request.google.subscriptionOffers</code>{' '}
          <em>
            (optional, recommended for <code>'subs'</code>,{' '}
            <code>{`{ sku: string; offerToken: string }[]`}</code>)
          </em>{' '}
          — <strong>Android.</strong> Pair each SKU with an offerToken from{' '}
          <code>fetchProducts</code>. When omitted, Google Play and Meta Horizon
          sell the first offer returned for the SKU, which may not be the plan
          you intend. Meta Horizon takes one offer per SKU.
        </li>
        <li>
          <code>request.google.obfuscatedAccountId</code>{' '}
          <em>
            (optional, <code>string</code>)
          </em>{' '}
          — <strong>Android.</strong> Optional account identifier passed to
          Play.
        </li>
        <li>
          <code>request.google.obfuscatedProfileId</code>{' '}
          <em>
            (optional, <code>string</code>)
          </em>{' '}
          — <strong>Android.</strong> Optional profile identifier passed to
          Play.
        </li>
      </ul>

      <AnchorLink id="returns" level="h2">
        Returns
      </AnchorLink>
      <p>
        <code>Promise&lt;Purchase | Purchase[] | null&gt;</code> — dispatched
        purchase payload.{' '}
        <strong>Do not rely on this for the actual outcome</strong> — listen via{' '}
        <Link to="/docs/events/purchase-updated-listener">
          <code>purchaseUpdatedListener</code>
        </Link>{' '}
        /{' '}
        <Link to="/docs/events/purchase-error-listener">
          <code>purchaseErrorListener</code>
        </Link>{' '}
        instead.
      </p>

      <AnchorLink id="throws" level="h2">
        Throws
      </AnchorLink>
      <p>
        Invalid arguments or failures that prevent dispatch can reject the
        promise. Store outcomes are event-based in React Native; Android{' '}
        <code>not-prepared</code> arrives through{' '}
        <code>purchaseErrorListener</code> or the hook&apos;s{' '}
        <code>onPurchaseError</code> callback.
      </p>
      <p>
        On Android, a request made while another purchase is still running is
        refused with <code>purchase-in-progress</code>. The first purchase
        continues, so{' '}
        <Link to="/docs/errors#retry-strategy">
          ignore the error instead of showing a failure
        </Link>
        . Every SDK reports the refusal as an error event; the refused call
        differs:
      </p>
      <DataTable
        className="doc-table"
        rows={PURCHASE_IN_PROGRESS_DELIVERY}
        rowKey={(row) => row.sdk}
        columns={[
          { header: 'SDK', cell: (row) => row.sdk },
          { header: 'Refused call', cell: (row) => row.call },
          { header: 'Error event', cell: (row) => row.event },
        ]}
      />
      <p>
        iOS never reports <code>purchase-in-progress</code>.
      </p>

      <h2>Example</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`// expo-iap
import { Button } from 'react-native';
import { initConnection, requestPurchase } from 'expo-iap';
// Same API in react-native-iap:
// import { initConnection, requestPurchase } from 'react-native-iap';

const connected = await initConnection();
if (!connected) throw new Error('Store connection failed');

// One-time product
await requestPurchase({
  request: {
    apple: { sku: 'com.app.premium' },
    google: { skus: ['com.app.premium'] },
  },
  type: 'in-app',
});

// Subscription
await requestPurchase({
  request: {
    apple: { sku: 'com.app.monthly' },
    google: {
      skus: ['com.app.monthly'],
      subscriptionOffers: [{ sku: 'com.app.monthly', offerToken: 'offer-token' }],
    },
  },
  type: 'subs',
});

// iOS subscription with monthly billing and a 12-month commitment
await requestPurchase({
  request: {
    apple: {
      sku: 'com.app.annual',
      billingPlanType: 'monthly',
    },
  },
  type: 'subs',
});

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
// useIAP wires the purchase listeners for you and exposes the same
// requestPurchase function — handle the result inside onPurchaseSuccess.
import { useIAP } from 'expo-iap';

function BuyButton({ sku }: { sku: string }) {
  const { connected, requestPurchase } = useIAP({
    onPurchaseSuccess: (purchase) => {
      // verify + finishTransaction here
    },
    onPurchaseError: (error) => {
      console.warn('Purchase failed', error);
    },
  });

  return (
    <Button
      title="Buy"
      disabled={!connected}
      onPress={() => {
        void requestPurchase({
          request: { apple: { sku }, google: { skus: [sku] } },
          type: 'in-app',
        }).catch((error) => {
          console.warn('Purchase dispatch failed', error);
        });
      }}
    />
  );
}`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`guard try await OpenIapModule.shared.initConnection() else { return }
try await OpenIapModule.shared.requestPurchase(
    RequestPurchaseProps(
        request: .purchase(RequestPurchasePropsByPlatforms(
            apple: RequestPurchaseIosProps(sku: "com.app.premium")
        )),
        type: .inApp
    )
)`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`check(openIapStore.initConnection()) { "Store connection failed" }
openIapStore.requestPurchase(
    RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Purchase(
            RequestPurchasePropsByPlatforms(
                google = RequestPurchaseAndroidProps(skus = listOf("com.app.premium"))
            )
        ),
        type = ProductQueryType.InApp
    )
)`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`check(kmpIAP.initConnection()) { "Store connection failed" }
kmpIAP.requestPurchase(
    RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Purchase(
            RequestPurchasePropsByPlatforms(
                google = RequestPurchaseAndroidProps(skus = listOf("com.app.premium"))
            )
        ),
        type = ProductQueryType.InApp
    )
)

// --- Or via the DSL API ---
// Platform-specific options are configured inside apple { } / google { }
// blocks; you can include either or both depending on which stores you ship.
val purchase = kmpIAP.requestPurchase {
    apple {
        sku = "com.app.premium"
        quantity = 1
    }
    google {
        skus = listOf("com.app.premium")
    }
}

// Single-platform DSL (Android only)
kmpIAP.requestPurchase {
    google {
        skus = listOf("com.app.premium")
    }
}`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`final connected = await FlutterInappPurchase.instance.initConnection();
if (!connected) throw StateError('Store connection failed');
await FlutterInappPurchase.instance.requestPurchase(
  RequestPurchaseProps.inApp((
    apple: RequestPurchaseIosProps(sku: 'com.app.premium'),
    google: RequestPurchaseAndroidProps(skus: ['com.app.premium']),
  )),
);

// --- Or via the builder DSL ---
// requestPurchaseWithBuilder mirrors the props above but lets you assign
// platform-specific fields fluently inside the build closure.
final iap = FlutterInappPurchase.instance;
await iap.requestPurchaseWithBuilder(
  build: (builder) {
    builder
      ..type = ProductQueryType.InApp
      ..android.skus = ['com.app.premium']
      ..ios.sku = 'com.app.premium';
  },
);

// Single-platform builder DSL (Android only)
await iap.requestPurchaseWithBuilder(
  build: (builder) {
    builder
      ..type = ProductQueryType.InApp
      ..android.skus = ['com.app.premium'];
  },
);`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`if not await iap.init_connection():
    push_error("Store connection failed")
    return

var props = Types.RequestPurchaseProps.new()
props.request = Types.RequestPurchasePropsByPlatforms.new()
props.request.apple = Types.RequestPurchaseIosProps.new()
props.request.apple.sku = "com.app.premium"
props.request.google = Types.RequestPurchaseAndroidProps.new()
props.request.google.skus.assign(["com.app.premium"])
props.type = Types.ProductQueryType.IN_APP
await iap.request_purchase(props)`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

async Task HandlePurchaseSafelyAsync(Purchase purchase)
{
    try
    {
        if (!await VerifyPurchaseOnServerAsync(purchase))
            throw new InvalidOperationException("Purchase verification failed");
        await GrantEntitlementAsync(purchase.ProductId);

        // Finish last (Android auto-refunds after 3 days otherwise!).
        await OpenIapClient.Mutation.FinishTransactionAsync(
            purchase: new PurchaseInput(purchase),
            isConsumable: true);
    }
    catch (Exception error)
    {
        Console.WriteLine($"Purchase processing failed: {error.Message}");
    }
}

// Subscribe to results FIRST — requestPurchase is event-based.
OpenIapClient.Instance.PurchaseUpdated.Subscribe(
    purchase => _ = HandlePurchaseSafelyAsync(purchase));

OpenIapClient.Instance.PurchaseError.Subscribe(error => {
    Console.WriteLine($"{error.Code}: {error.Message}");
});

if (!await OpenIapClient.Mutation.InitConnectionAsync())
    return;

// Then request the purchase
await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps {
    RequestPurchase = new RequestPurchasePropsByPlatforms {
        Apple = new RequestPurchaseIosProps { Sku = "com.app.premium" },
        Google = new RequestPurchaseAndroidProps { Skus = new[] { "com.app.premium" } },
    },
    Type = ProductQueryType.InApp,
});`}</CodeBlock>
          ),
          web: (
            <CodeBlock language="typescript" children={WEB_REQUEST_PURCHASE} />
          ),
          rust: (
            <CodeBlock language="rust" children={WINDOWS_REQUEST_PURCHASE} />
          ),
        }}
      </LanguageTabs>

      <Callout kind="important">
        requestPurchase is event-based, not promise-based. Listen for the result
        via{' '}
        <Link to="/docs/events/purchase-updated-listener">
          <code>purchaseUpdatedListener</code>
        </Link>{' '}
        /{' '}
        <Link to="/docs/events/purchase-error-listener">
          <code>purchaseErrorListener</code>
        </Link>
        .
      </Callout>

      <p className="type-link">
        See:{' '}
        <Link to="/docs/types/request-purchase-props">
          RequestPurchaseProps
        </Link>
      </p>
    </div>
  );
}

export default RequestPurchase;
