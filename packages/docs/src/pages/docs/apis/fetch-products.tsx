import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import CodeBlock from '../../../components/CodeBlock';
import LanguageTabs from '../../../components/LanguageTabs';
import SEO from '../../../components/SEO';
import StoreConnectionCallout from '../../../components/StoreConnectionCallout';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import {
  WEB_FETCH_ALL,
  WEB_FETCH_PRODUCTS,
  WINDOWS_FETCH_ALL,
  WINDOWS_FETCH_PRODUCTS,
} from '../../../lib/webWindowsExamples';
import { ExperimentalApiNote } from '../../../components/ExperimentalPlatformNotes';

function FetchProducts() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="fetchProducts"
        description="Retrieve in-app products, subscriptions, or mixed all results from the store by SKU."
        path="/docs/apis/fetch-products"
        keywords="fetchProducts, product info, SKU, ProductRequest"
      />
      <h1>fetchProducts</h1>
      <p>
        Retrieve in-app products, subscriptions, or a mixed result from the
        store by SKU.
      </p>
      <p>
        <strong>iOS:</strong> Wraps <code>Product.products(for:)</code>{' '}
        (StoreKit 2). Fetches the localized price/title for each SKU. Unknown
        SKUs are simply omitted from the returned array — only transport
        failures (network, store unavailable, etc.) throw.{' '}
        <a
          href="https://developer.apple.com/documentation/storekit/product/products(for:)"
          target="_blank"
          rel="noopener noreferrer"
        >
          Apple docs
        </a>
        . <strong>Android:</strong> Calls{' '}
        <code>BillingClient.queryProductDetailsAsync</code> with the right{' '}
        <code>ProductType</code> (INAPP/SUBS) per request. On Google Play, an
        unknown SKU is not an error: it comes back with an empty title and
        price, and <code>productStatusAndroid</code> can say why. Amazon leaves
        unknown SKUs out of the list, as iOS does. Horizon does too, but throws{' '}
        <code>query-product</code> when it finds none of them.{' '}
        <a
          href="https://developer.android.com/reference/com/android/billingclient/api/BillingClient#queryProductDetailsAsync(com.android.billingclient.api.QueryProductDetailsParams,com.android.billingclient.api.ProductDetailsResponseListener)"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google docs
        </a>
        . When <code>type</code> is <code>&apos;all&apos;</code>, Android
        queries both <code>INAPP</code> and <code>SUBS</code> product details
        and returns a mixed result that preserves product and subscription
        variants.
      </p>

      <StoreConnectionCallout />

      <AnchorLink id="request-apis" level="h2">
        Note about <code>request*</code> APIs
      </AnchorLink>
      <Callout kind="note">
        <p>
          <strong>This note is about sibling APIs, not fetchProducts.</strong>{' '}
          <code>fetchProducts</code> itself is a regular promise-based call —
          its <code>Promise&lt;FetchProductsResult&gt;</code> return value{' '}
          <em>is</em> the canonical way to read the products you queried. A
          failed load rejects that promise, so handle it there. On iOS,{' '}
          <code>purchaseErrorListener</code> also gets the error when the store
          connection cannot be opened (<code>init-connection</code>), and before
          openiap-apple 4.5.2 it got the other load errors too.
        </p>
        <p>
          Reader pitfall to be aware of: the API in this library that{' '}
          <em>does</em> start with <code>request</code> (
          <Link to="/docs/apis/request-purchase">
            <code>requestPurchase</code>
          </Link>
          ) is <strong>event-based</strong>. Its return value is not the
          purchase result — listen via{' '}
          <Link to="/docs/events/purchase-updated-listener">
            <code>purchaseUpdatedListener</code>
          </Link>{' '}
          /{' '}
          <Link to="/docs/events/purchase-error-listener">
            <code>purchaseErrorListener</code>
          </Link>{' '}
          instead. This is because Apple's purchase system is fundamentally
          event-based; see{' '}
          <a
            href="https://github.com/hyochan/react-native-iap/issues/307#issuecomment-449208273"
            target="_blank"
            rel="noopener noreferrer"
          >
            this issue comment
          </a>
          .
        </p>
      </Callout>

      <ExperimentalApiNote />

      <h2>Signature</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`fetchProducts(params: ProductRequest): Promise<FetchProductsResult>

interface ProductRequest {
  skus: string[];
  type?: 'in-app' | 'subs' | 'all';  // Defaults to 'in-app'
}

// FetchProductsResult is the union returned by the canonical schema —
// the variant depends on the request \`type\`.
type FetchProductsResult =
  | Product[]
  | ProductSubscription[]
  | ProductOrSubscription[]
  | null;`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`func fetchProducts(_ params: ProductRequest) async throws -> FetchProductsResult`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`suspend fun fetchProducts(params: ProductRequest): FetchProductsResult`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`suspend fun fetchProducts(params: ProductRequest): FetchProductsResult`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`Future<List<T>> fetchProducts<T extends ProductCommon>({
  required List<String> skus,
  ProductQueryType type = ProductQueryType.InApp,
});`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`# Returns Array[Product] for IN_APP, Array[ProductSubscription] for SUBS,
# or a mixed Array for ALL — typed as Array because GDScript can't express
# heterogeneous element types.
func fetch_products(request: Types.ProductRequest) -> Array`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`Task<FetchProductsResult> FetchProductsAsync(ProductRequest @params);

// FetchProductsResult is a sealed record union; pattern-match on the variant.
public abstract record FetchProductsResult;
public sealed record FetchProductsResultProducts(IReadOnlyList<Product>? Value) : FetchProductsResult;
public sealed record FetchProductsResultSubscriptions(IReadOnlyList<ProductSubscription>? Value) : FetchProductsResult;
public sealed record FetchProductsResultAll(IReadOnlyList<ProductOrSubscription>? Value) : FetchProductsResult;`}</CodeBlock>
          ),
          web: (
            <CodeBlock language="typescript">{`fetchProducts(request?: ProductRequest | null): Promise<CheckoutProduct[]>`}</CodeBlock>
          ),
          rust: (
            <CodeBlock language="rust">{`fn fetch_products(&self, store_ids: &[String]) -> Result<Vec<Product>, PurchaseError>`}</CodeBlock>
          ),
        }}
      </LanguageTabs>

      <AnchorLink id="parameters" level="h2">
        Parameters
      </AnchorLink>
      <p>
        Pass a single{' '}
        <Link to="/docs/types/product-request">
          <code>ProductRequest</code>
        </Link>{' '}
        object:
      </p>
      <ul className="api-params">
        <li>
          <code>skus</code>{' '}
          <em>
            (required, <code>string[]</code>)
          </em>{' '}
          — Product identifiers to fetch.
        </li>
        <li>
          <code>type</code>{' '}
          <em>
            (optional, <code>'in-app' | 'subs' | 'all'</code>, default{' '}
            <code>'in-app'</code>)
          </em>{' '}
          — Filter by product kind. Use <code>'all'</code> to query both in one
          call.
        </li>
      </ul>

      <AnchorLink id="returns" level="h2">
        Returns
      </AnchorLink>
      <p>
        <code>Promise&lt;FetchProductsResult&gt;</code> — sealed union,
        discriminated by the request <code>type</code>:
      </p>
      <ul className="api-params">
        <li>
          <Link to="/docs/types/product">
            <code>Product[]</code>
          </Link>{' '}
          <em>
            (for <code>type: 'in-app'</code>)
          </em>{' '}
          — Array of one-time products. Unknown SKUs are handled per store, as
          described above.
        </li>
        <li>
          <Link to="/docs/types/subscription-product">
            <code>ProductSubscription[]</code>
          </Link>{' '}
          <em>
            (for <code>type: 'subs'</code>)
          </em>{' '}
          — Array of subscription products with offer details.
        </li>
        <li>
          <code>(Product | ProductSubscription)[]</code>{' '}
          <em>
            (for <code>type: 'all'</code>)
          </em>{' '}
          — Mixed array that preserves each item as either a product or a
          subscription. TypeScript-based wrappers expose this as a flat
          discriminated union; generated Kotlin, Dart, and C# schema handlers
          expose the same contract through their language-specific union
          wrappers.
        </li>
        <li>
          <code>null</code> <em>(legacy)</em> — Older schema branch retained for
          backwards compatibility.
        </li>
      </ul>

      <AnchorLink id="fetch-all-product-types" level="h2">
        Fetch all product types
      </AnchorLink>
      <p>
        Use <code>type: &apos;all&apos;</code> only when you intentionally want
        one request to return both in-app products and subscriptions. If{' '}
        <code>type</code> is omitted, OpenIAP defaults to in-app products.
      </p>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`import { fetchProducts } from 'expo-iap';

const items = await fetchProducts({
  skus: ['com.app.coins_100', 'com.app.monthly'],
  type: 'all',
});

for (const item of items ?? []) {
  if (item.type === 'subs') {
    console.log('subscription', item.id, item.subscriptionOffers);
  } else {
    console.log('in-app product', item.id, item.displayPrice);
  }
}`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`let result = try await OpenIapModule.shared.fetchProducts(
    ProductRequest(skus: ["com.app.coins_100", "com.app.monthly"], type: .all)
)

if case let .all(items) = result {
    for item in items ?? [] {
        switch item {
        case let .product(product):
            print("in-app product \\(product.id)")
        case let .productSubscription(subscription):
            print("subscription \\(subscription.id)")
        }
    }
}`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`val result = openIapStore.fetchProducts(
    ProductRequest(
        skus = listOf("com.app.coins_100", "com.app.monthly"),
        type = ProductQueryType.All,
    )
)

if (result is FetchProductsResultAll) {
    result.value.orEmpty().forEach { item ->
        when (item) {
            is ProductOrSubscription.ProductItem ->
                println("in-app product " + item.value.id)
            is ProductOrSubscription.ProductSubscriptionItem ->
                println("subscription " + item.value.id)
        }
    }
}`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`val result = kmpIAP.fetchProducts(
    ProductRequest(
        skus = listOf("com.app.coins_100", "com.app.monthly"),
        type = ProductQueryType.All,
    )
)

if (result is FetchProductsResultAll) {
    result.value.orEmpty().forEach { item ->
        when (item) {
            is ProductOrSubscription.ProductItem ->
                println("in-app product " + item.value.id)
            is ProductOrSubscription.ProductSubscriptionItem ->
                println("subscription " + item.value.id)
        }
    }
}`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`final items = await FlutterInappPurchase.instance
    .fetchProducts<ProductCommon>(
  skus: ['com.app.coins_100', 'com.app.monthly'],
  type: ProductQueryType.All,
);

for (final item in items) {
  switch (item.type) {
    case ProductType.Subs:
      print('subscription ' + item.id);
    case ProductType.InApp:
      print('in-app product ' + item.id);
  }
}`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`var request = Types.ProductRequest.new()
request.skus.assign(["com.app.coins_100", "com.app.monthly"])
request.type = Types.ProductQueryType.ALL
var items = await iap.fetch_products(request)

for item in items:
    if item.type == Types.ProductType.SUBS:
        print("subscription ", item.id)
    else:
        print("in-app product ", item.id)`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`var result = await OpenIapClient.Query.FetchProductsAsync(new ProductRequest {
    Skus = new[] { "com.app.coins_100", "com.app.monthly" },
    Type = ProductQueryType.All,
});

if (result is FetchProductsResultAll allResult) {
    foreach (var item in allResult.Value ?? Array.Empty<ProductOrSubscription>()) {
        switch (item) {
            case Product product:
                Console.WriteLine($"in-app product {product.Id}");
                break;
            case ProductSubscription subscription:
                Console.WriteLine($"subscription {subscription.Id}");
                break;
        }
    }
}`}</CodeBlock>
          ),
          web: <CodeBlock language="typescript" children={WEB_FETCH_ALL} />,
          rust: <CodeBlock language="rust" children={WINDOWS_FETCH_ALL} />,
        }}
      </LanguageTabs>

      <h2>Example</h2>
      <LanguageTabs>
        {{
          typescript: (
            <CodeBlock language="typescript">{`// expo-iap
import { fetchProducts } from 'expo-iap';
// Same API in react-native-iap:
// import { fetchProducts } from 'react-native-iap';

// Fetch one-time products
const products = await fetchProducts({
  skus: ['com.app.coins_100', 'com.app.premium'],
  type: 'in-app',
});

// Fetch subscriptions
const subscriptions = await fetchProducts({
  skus: ['com.app.monthly', 'com.app.yearly'],
  type: 'subs',
});

// --- Or via the useIAP() hook (also exported from react-native-iap) ---
// The hook exposes fetchProducts plus a reactive products array that is
// populated whenever fetchProducts resolves.
import { useEffect } from 'react';
import { FlatList, Text } from 'react-native';
import { useIAP } from 'expo-iap';

function ProductList() {
  const { connected, products, fetchProducts } = useIAP();

  useEffect(() => {
    if (!connected) return;
    void fetchProducts({
      skus: ['com.app.coins_100', 'com.app.premium'],
      type: 'in-app',
    }).catch((error) => console.warn('Product fetch failed:', error));
  }, [connected, fetchProducts]);

  return (
    <FlatList
      data={products}
      keyExtractor={(product) => product.id}
      renderItem={({ item }) => (
        <Text>{item.title} — {item.displayPrice}</Text>
      )}
    />
  );
}`}</CodeBlock>
          ),
          swift: (
            <CodeBlock language="swift">{`let products = try await OpenIapModule.shared.fetchProducts(
    ProductRequest(skus: ["com.app.premium"], type: .inApp)
)`}</CodeBlock>
          ),
          kotlin: (
            <CodeBlock language="kotlin">{`val products = openIapStore.fetchProducts(
    ProductRequest(skus = listOf("com.app.premium"), type = ProductQueryType.InApp)
)`}</CodeBlock>
          ),
          kmp: (
            <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.fetchProducts // DSL extension

val kmpIAP = KmpIAP()

// 1) Builder pattern — pass a ProductRequest data class directly.
//    Returns the sealed FetchProductsResult union; unwrap by variant.
val result = kmpIAP.fetchProducts(
    ProductRequest(
        skus = listOf("com.app.premium"),
        type = ProductQueryType.InApp,
    )
)

// 2) DSL pattern — trailing-lambda builder.
//    Returns List<Product> directly (already unwrapped).
val products = kmpIAP.fetchProducts {
    skus = listOf("com.app.premium")
    type = ProductQueryType.InApp
}`}</CodeBlock>
          ),
          dart: (
            <CodeBlock language="dart">{`final products = await FlutterInappPurchase.instance.fetchProducts<Product>(
  skus: ['com.app.premium'],
  type: ProductQueryType.InApp,
);

for (final product in products) {
  print(product.title + ': ' + product.displayPrice);
}`}</CodeBlock>
          ),
          gdscript: (
            <CodeBlock language="gdscript">{`var request = Types.ProductRequest.new()
request.skus.assign(["com.app.coins_100", "com.app.premium"])
request.type = Types.ProductQueryType.IN_APP
var products = await iap.fetch_products(request)`}</CodeBlock>
          ),
          csharp: (
            <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

var result = await OpenIapClient.Query.FetchProductsAsync(new ProductRequest {
    Skus = new[] { "com.app.coins_100", "com.app.premium" },
    Type = ProductQueryType.InApp,
});

// Pattern-match the sealed result union
var products = result switch {
    FetchProductsResultProducts r => r.Value ?? Array.Empty<Product>(),
    _ => Array.Empty<Product>(),
};`}</CodeBlock>
          ),
          web: (
            <CodeBlock language="typescript" children={WEB_FETCH_PRODUCTS} />
          ),
          rust: <CodeBlock language="rust" children={WINDOWS_FETCH_PRODUCTS} />,
        }}
      </LanguageTabs>

      <p className="type-link">
        See: <Link to="/docs/types/product">Product</Link>,{' '}
        <Link to="/docs/types/subscription-product">ProductSubscription</Link>
      </p>
    </div>
  );
}

export default FetchProducts;
