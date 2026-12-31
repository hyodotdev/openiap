import { Link } from 'react-router-dom';
import AnchorLink from '../../components/AnchorLink';
import CodeBlock from '../../components/CodeBlock';
import LanguageTabs from '../../components/LanguageTabs';
import SEO from '../../components/SEO';
import { useScrollToHash } from '../../hooks/useScrollToHash';

function GettingStarted() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Getting Started"
        description="Add in-app purchases to your existing app with AI, or follow the store and framework setup guides yourself."
        path="/docs/getting-started"
        keywords="OpenIAP, getting started, in-app purchase, IAP setup, react-native, expo, flutter, kotlin multiplatform, godot"
      />
      <h1>Getting Started</h1>
      <p>
        Add purchases to your existing app with the OpenIAP SDK for your
        framework. Customers can buy products, restore purchases, and use the
        features they paid for.
      </p>

      <p>
        <Link to="/docs/guides/ai-assistants">Build with AI →</Link> Give your
        assistant the references and a product request; review its running
        result. For manual integration, start with{' '}
        <Link to="/docs/setup/framework">your framework’s setup guide</Link>.
      </p>
      <ol>
        <li>Choose your store, products, and what each purchase unlocks.</li>
        <li>Connect purchases to your existing login and paid features.</li>
        <li>Try buying, restoring, and canceling in the store sandbox.</li>
      </ol>

      <details open>
        <summary>Manual setup, code examples, and reference</summary>
        <section>
          <AnchorLink id="1-pick-platform" level="h2">
            1. Configure the store
          </AnchorLink>
          <p>
            Every framework wraps the same store APIs, so the platform setup
            comes first. Finish these before installing any SDK:
          </p>
          <ul>
            <li>
              <Link to="/docs/setup/platform/ios">iOS Setup</Link> — App Store
              Connect agreement, capability, sandbox testers
            </li>
            <li>
              <Link to="/docs/setup/platform/android">Android Setup</Link> —
              Play Console account, license testers, test track
            </li>
            <li>
              <Link to="/docs/setup/store">Store Setup</Link> — Horizon OS, Fire
              OS, Vega OS, and alternative marketplaces
            </li>
          </ul>
        </section>

        <section>
          <AnchorLink id="2-pick-framework" level="h2">
            2. Pick a framework
          </AnchorLink>
          <p>
            Use your app’s existing framework. SDKs share the purchase contract;
            types and lifecycle patterns follow each language.
          </p>
          <ul>
            <li>
              <Link to="/docs/setup/framework/expo">expo-iap</Link> — Expo SDK
              projects
            </li>
            <li>
              <Link to="/docs/setup/framework/react-native">
                react-native-iap
              </Link>{' '}
              — bare React Native CLI projects (RN 0.79+)
            </li>
            <li>
              <Link to="/docs/setup/framework/crosstive">crosstive-iap</Link> —
              Crosstive projects
            </li>
            <li>
              <Link to="/docs/setup/framework/flutter">
                flutter_inapp_purchase
              </Link>{' '}
              — Flutter / Dart
            </li>
            <li>
              <Link to="/docs/setup/framework/kmp">kmp-iap</Link> — Kotlin
              Multiplatform / Compose Multiplatform
            </li>
            <li>
              <Link to="/docs/setup/framework/maui">maui-iap</Link> — .NET MAUI
              / C#
            </li>
            <li>
              <Link to="/docs/setup/framework/godot">godot-iap</Link> — Godot
              4.x
            </li>
          </ul>
          <p>
            For a Windows app, a web page, or a Linux app, use the experimental{' '}
            <Link to="/docs/setup/platform/windows">Windows</Link> or{' '}
            <Link to="/docs/setup/platform/web">Web and Linux</Link> setup guide
            instead.
          </p>
        </section>

        <section>
          <AnchorLink id="3-first-purchase" level="h2">
            3. Your first purchase flow
          </AnchorLink>
          <p>
            Connect, load products, listen for results, then request a purchase.
            The examples below outline that flow; add your backend verification
            and access logic. Read{' '}
            <Link to="/docs/features/purchase">Features → Purchase</Link> for a
            full walkthrough with verification, error handling, and
            consumable/non-consumable nuances.
          </p>

          <LanguageTabs>
            {{
              typescript: (
                <CodeBlock language="typescript">{`import {
  initConnection,
  fetchProducts,
  requestPurchase,
  finishTransaction,
  purchaseUpdatedListener,
  type Purchase,
} from 'expo-iap';

// 1. Open the store connection on app start.
const connected = await initConnection();
if (!connected) throw new Error('Store connection failed');

// 2. Fetch products by SKU.
const products = await fetchProducts({
  skus: ['com.app.premium'],
  type: 'in-app',
});

// 3. Listen for purchase results — requestPurchase is event-based.
async function handlePurchase(purchase: Purchase) {
  // Your backend verifies the store token/JWS and returns an entitlement decision.
  const { isValid } = await yourBackend.verifyPurchase(purchase);
  if (!isValid) return;

  await grantEntitlement(purchase.productId);
  await finishTransaction({ purchase, isConsumable: false });
}

const purchaseSubscription = purchaseUpdatedListener((purchase) => {
  void handlePurchase(purchase).catch((error) => {
    console.error('Purchase processing failed', error);
  });
});

// On app shutdown: purchaseSubscription.remove();

// 4. Initiate a purchase.
await requestPurchase({
  request: {
    apple: { sku: 'com.app.premium' },
    google: { skus: ['com.app.premium'] },
  },
  type: 'in-app',
});`}</CodeBlock>
              ),
              swift: (
                <CodeBlock language="swift">{`import OpenIAP

let store = OpenIapModule.shared

// 1. Open the store connection on app start.
let connected = try await store.initConnection()
precondition(connected, "Store connection failed")

// 2. Fetch products by SKU.
let products = try await store.fetchProducts(
    ProductRequest(skus: ["com.app.premium"], type: .inApp)
)

// 3. Listen for purchase results — requestPurchase is event-based.
// Keep this token alive for as long as purchases should be observed.
let purchaseSubscription = store.purchaseUpdatedListener { purchase in
    Task {
        // Verify on your backend, grant entitlement, then finish.
        do {
            try await store.finishTransaction(
                purchase: purchase,
                isConsumable: false
            )
        } catch {
            print("Failed to finish transaction: \\(error)")
        }
    }
}

// On app shutdown:
// store.removeListener(purchaseSubscription)

// 4. Initiate a purchase.
try await store.requestPurchase(
    RequestPurchaseProps(
        request: .purchase(RequestPurchasePropsByPlatforms(
            apple: RequestPurchaseIosProps(sku: "com.app.premium")
        )),
        type: .inApp
    )
)`}</CodeBlock>
              ),
              kotlin: (
                <CodeBlock language="kotlin">{`import dev.hyo.openiap.store.OpenIapStore
import dev.hyo.openiap.*
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener

val store = OpenIapStore(context)

// 1. Open the store connection on app start.
check(store.initConnection(null)) { "Store connection failed" }

// 2. Fetch products by SKU.
val products = store.fetchProducts(
    ProductRequest(
        skus = listOf("com.app.premium"),
        type = ProductQueryType.InApp
    )
)

// 3. Listen for purchase results.
val purchaseListener = OpenIapPurchaseUpdateListener { purchase ->
    scope.launch {
        // Verify on your backend, grant entitlement, then finish.
        store.finishTransaction(purchase, false) // false: non-consumable
    }
}
store.addPurchaseUpdateListener(purchaseListener)

// 4. Initiate a purchase.
store.requestPurchase(
    RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Purchase(
            RequestPurchasePropsByPlatforms(
                google = RequestPurchaseAndroidProps(skus = listOf("com.app.premium"))
            )
        ),
        type = ProductQueryType.InApp
    )
)

// Call when the owning lifecycle ends.
fun disposePurchaseListener() {
    store.removePurchaseUpdateListener(purchaseListener)
}`}</CodeBlock>
              ),
              kmp: (
                <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.requestPurchase
import io.github.hyochan.kmpiap.openiap.*

val kmpIAP = KmpIAP()

// 1. Open the store connection on app start.
check(kmpIAP.initConnection()) { "Store connection failed" }

// 2. Fetch products by SKU.
val products = kmpIAP.fetchProducts(
    ProductRequest(
        skus = listOf("com.app.premium"),
        type = ProductQueryType.InApp
    )
)

// 3. Listen for purchase results.
scope.launch {
    kmpIAP.purchaseUpdatedListener.collect { purchase ->
        // Verify on your backend, grant entitlement, then finish.
        kmpIAP.finishTransaction(purchase, isConsumable = false)
    }
}

// 4. Initiate a purchase.
kmpIAP.requestPurchase(
    RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Purchase(
            RequestPurchasePropsByPlatforms(
                apple = RequestPurchaseIosProps(sku = "com.app.premium"),
                google = RequestPurchaseAndroidProps(skus = listOf("com.app.premium"))
            )
        ),
        type = ProductQueryType.InApp
    )
)

// --- Or via the DSL API ---
// Same flow, but platform options live inside apple { } / google { }
// blocks. The listener above still verifies and finishes the purchase.
kmpIAP.requestPurchase {
    apple {
        sku = "com.app.premium"
        quantity = 1
    }
    google {
        skus = listOf("com.app.premium")
    }
}`}</CodeBlock>
              ),
              dart: (
                <CodeBlock language="dart">{`import 'dart:async';
import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

final iap = FlutterInappPurchase.instance;

// 1. Open the store connection on app start.
final connected = await iap.initConnection();
if (!connected) throw StateError('Store connection failed');

// 2. Fetch products by SKU.
final products = await iap.fetchProducts<Product>(
  skus: ['com.app.premium'],
  type: ProductQueryType.InApp,
);

// 3. Listen for purchase results.
Future<void> handlePurchase(Purchase purchase) async {
  // Verify on your backend, grant entitlement, then finish.
  await iap.finishTransaction(purchase: purchase, isConsumable: false);
}

final purchaseSubscription = iap.purchaseUpdatedListener.listen((purchase) {
  unawaited(handlePurchase(purchase).catchError(
    (Object error) => print('Purchase processing failed: $error'),
  ));
});

// 4. Initiate a purchase.
await iap.requestPurchase(
  RequestPurchaseProps.inApp((
    apple: RequestPurchaseIosProps(sku: 'com.app.premium'),
    google: RequestPurchaseAndroidProps(skus: ['com.app.premium']),
  )),
);

// --- Or via the builder DSL ---
// requestPurchaseWithBuilder accepts a build closure; assign type and
// platform-specific fields fluently with cascade operators.
await iap.requestPurchaseWithBuilder(
  build: (builder) {
    builder
      ..type = ProductQueryType.InApp
      ..android.skus = ['com.app.premium']
      ..ios.sku = 'com.app.premium';
  },
);

// Call from State.dispose().
Future<void> disposePurchaseListener() => purchaseSubscription.cancel();`}</CodeBlock>
              ),
              csharp: (
                <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

// 1. Open the store connection on app start.
var connected = await OpenIapClient.Mutation.InitConnectionAsync();
if (!connected) throw new InvalidOperationException("Store connection failed");

// 2. Fetch products by SKU.
var products = await OpenIapClient.Query.FetchProductsAsync(new ProductRequest
{
    Skus = new[] { "com.app.premium" },
    Type = ProductQueryType.InApp,
});

// 3. Listen for purchase results.
async Task HandlePurchaseSafelyAsync(Purchase purchase)
{
    try
    {
        // Verify on your backend, grant entitlement, then finish.
        await OpenIapClient.Mutation.FinishTransactionAsync(
            new PurchaseInput(purchase),
            isConsumable: false);
    }
    catch (Exception error)
    {
        Console.WriteLine($"Purchase processing failed: {error.Message}");
    }
}

var subscription = OpenIapClient.Instance.PurchaseUpdated.Subscribe(
    purchase => _ = HandlePurchaseSafelyAsync(purchase));

// 4. Initiate a purchase.
await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
{
    RequestPurchase = new RequestPurchasePropsByPlatforms
    {
        Apple = new RequestPurchaseIosProps { Sku = "com.app.premium" },
        Google = new RequestPurchaseAndroidProps
        {
            Skus = new[] { "com.app.premium" },
        },
    },
    Type = ProductQueryType.InApp,
});

// Call when the page goes away.
void DisposePurchaseListener() => subscription.Dispose();`}</CodeBlock>
              ),
              gdscript: (
                <CodeBlock language="gdscript">{`# 1. Open the store connection on app start.
if not await iap.init_connection():
    push_error("Store connection failed")
    return

# 2. Fetch products by SKU.
var request = Types.ProductRequest.new()
request.skus.assign(["com.app.premium"])
request.type = Types.ProductQueryType.IN_APP
var products = await iap.fetch_products(request)

# 3. Listen for purchase results.
iap.purchase_received.connect(func(purchase):
    # Verify on your backend, grant entitlement, then finish.
    await iap.finish_transaction(purchase, false)
)

# 4. Initiate a purchase.
var props = Types.RequestPurchaseProps.new()
props.request = Types.RequestPurchasePropsByPlatforms.new()
props.request.apple = Types.RequestPurchaseIosProps.new()
props.request.apple.sku = "com.app.premium"
props.request.google = Types.RequestPurchaseAndroidProps.new()
props.request.google.skus.assign(["com.app.premium"])
props.type = Types.ProductQueryType.IN_APP
await iap.request_purchase(props)`}</CodeBlock>
              ),
            }}
          </LanguageTabs>
        </section>

        <section>
          <AnchorLink id="4-key-concepts" level="h2">
            4. Key concepts
          </AnchorLink>
          <p>
            References for choosing an SDK and managing the purchase lifecycle:
          </p>
          <ul>
            <li>
              <Link to="/docs/ecosystem">Ecosystem</Link> — how OpenIAP, the
              native packages (Apple / Google), and each framework SDK fit
              together. Read this first if you're choosing a stack.
            </li>
            <li>
              <Link to="/docs/lifecycle">Life Cycle</Link> — when to call{' '}
              <code>initConnection</code>, where to mount listeners, and when to
              call <code>finishTransaction</code> after verification and
              delivery.
            </li>
          </ul>
        </section>

        <section>
          <AnchorLink id="5-how-the-docs-are-organized" level="h2">
            5. How the docs are organized
          </AnchorLink>
          <p>
            Use a feature guide for a complete flow, APIs for calls, and Types
            for data fields.
          </p>
          <ul>
            <li>
              <strong>
                <Link to="/docs/setup">Setup Guide</Link>
              </strong>{' '}
              — install + native config per framework (
              <Link to="/docs/setup/framework/expo">Expo</Link>,{' '}
              <Link to="/docs/setup/framework/react-native">React Native</Link>,{' '}
              <Link to="/docs/setup/framework/crosstive">Crosstive</Link>,{' '}
              <Link to="/docs/setup/framework/flutter">Flutter</Link>,{' '}
              <Link to="/docs/setup/framework/kmp">Kotlin Multiplatform</Link>,{' '}
              <Link to="/docs/setup/framework/maui">.NET MAUI</Link>,{' '}
              <Link to="/docs/setup/framework/godot">Godot</Link>) plus the
              store-side configuration (
              <Link to="/docs/setup/platform/ios">iOS</Link>,{' '}
              <Link to="/docs/setup/platform/android">Android</Link>,{' '}
              <Link to="/docs/setup/store">store setup</Link>
              ).
            </li>
            <li>
              <strong>
                <Link to="/docs/features/purchase">Features</Link>
              </strong>{' '}
              — task-oriented walkthroughs, not reference. Each page covers a
              real flow end-to-end (
              <Link to="/docs/features/purchase">Purchase</Link>,{' '}
              <Link to="/docs/features/subscription">Subscription</Link>,{' '}
              <Link to="/docs/features/refund">Refund</Link>,{' '}
              <Link to="/docs/features/validation">Validation</Link>,{' '}
              <Link to="/docs/features/offer-code-redemption">
                Offer Code Redemption
              </Link>
              , …) with verification, edge cases, and platform notes. Open a
              Features page when you're shipping a flow, not just calling a
              function.
            </li>
            <li>
              <strong>
                <Link to="/docs/apis">APIs</Link>
              </strong>{' '}
              — flat reference, one page per function (
              <code>initConnection</code>, <code>fetchProducts</code>,{' '}
              <code>requestPurchase</code>, …). Cross-platform symbols live at
              the root; iOS- and Android-only symbols are grouped under{' '}
              <Link to="/docs/apis#ios-functions">iOS Specific</Link> /{' '}
              <Link to="/docs/apis#android-functions">Android Specific</Link>.
              Open a function page when you need its exact signature, params,
              and a copy-pasteable example.
            </li>
            <li>
              <strong>
                <Link to="/docs/types">Types</Link>
              </strong>{' '}
              — flat reference, one page per type (
              <Link to="/docs/types/product">
                <code>Product</code>
              </Link>
              ,{' '}
              <Link to="/docs/types/purchase">
                <code>Purchase</code>
              </Link>
              ,{' '}
              <Link to="/docs/types/request-purchase-props">
                <code>RequestPurchaseProps</code>
              </Link>
              , …). Same iOS / Android grouping as APIs. Field tables auto-link
              to related types so you can chase a shape without leaving the
              docs.
            </li>
            <li>
              <strong>
                <Link to="/docs/events">Events</Link> &{' '}
                <Link to="/docs/errors">Errors</Link>
              </strong>{' '}
              — listener patterns and the unified{' '}
              <Link to="/docs/errors">
                <code>PurchaseError</code>
              </Link>{' '}
              codes that every SDK normalizes to.
            </li>
          </ul>
        </section>

        <section>
          <AnchorLink id="6-where-next" level="h2">
            6. Where to go next
          </AnchorLink>
          <ul>
            <li>
              <Link to="/docs/features/purchase">Purchase</Link>,{' '}
              <Link to="/docs/features/subscription">Subscription</Link>,{' '}
              <Link to="/docs/features/refund">Refund</Link> — full feature
              walkthroughs
            </li>
            <li>
              <Link to="/docs/features/validation">Validation</Link> —
              server-side verification (your own backend or IAPKit — open source
              under MIT, with hosted validation and analytics free at{' '}
              <a
                href="https://kit.openiap.dev"
                target="_blank"
                rel="noopener noreferrer"
              >
                kit.openiap.dev
              </a>{' '}
              or self-host from{' '}
              <a
                href="https://github.com/hyodotdev/openiap/tree/main/packages/kit"
                target="_blank"
                rel="noopener noreferrer"
              >
                <code>packages/kit</code>
              </a>
              {`)`}
            </li>
            <li>
              <Link to="/docs/apis">API Reference</Link> — every function with
              cross-platform signatures
            </li>
            <li>
              <Link to="/docs/types">Types</Link> — every type with field tables
            </li>
            <li>
              <Link to="/docs/errors">Errors</Link> — unified{' '}
              <Link to="/docs/errors">
                <code>PurchaseError</code>
              </Link>{' '}
              codes
            </li>
          </ul>
        </section>
      </details>
    </div>
  );
}

export default GettingStarted;
