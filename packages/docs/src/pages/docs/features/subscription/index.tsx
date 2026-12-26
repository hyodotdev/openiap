import { Link } from 'react-router-dom';
import AnchorLink from '../../../../components/AnchorLink';
import Callout from '../../../../components/Callout';
import CodeBlock from '../../../../components/CodeBlock';
import LanguageTabs from '../../../../components/LanguageTabs';
import PlatformTabs from '../../../../components/PlatformTabs';
import SEO from '../../../../components/SEO';
import { useScrollToHash } from '../../../../hooks/useScrollToHash';
import {
  WEB_ACTIVE_SUBSCRIPTIONS,
  WEB_MANAGE_SUBSCRIPTIONS,
  WINDOWS_ACTIVE_SUBSCRIPTIONS,
  WINDOWS_MANAGE_SUBSCRIPTIONS,
} from '../../../../lib/webWindowsExamples';

function Subscription() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Subscription"
        description="Subscription purchasing, offers, base plans, and ongoing subscription management in your app."
        path="/docs/features/subscription"
        keywords="subscription offers, base plan, introductory pricing"
      />
      <h1>Subscription</h1>
      <p>
        This guide covers subscription purchasing, offers, and ongoing
        subscription management in your app.
      </p>

      <section>
        <AnchorLink id="ios-commitment-billing-plans" level="h2">
          iOS Commitment Billing Plans
        </AnchorLink>
        <p>
          StoreKit 26.4 supports auto-renewable subscriptions that can be paid
          monthly while committing the customer to a longer period, such as a
          12-month commitment, or paid up front for the full subscription
          period. OpenIAP exposes these iOS billing plans without changing the
          Android subscription-offer flow.
        </p>
        <ul>
          <li>
            Fetch products first and read <code>pricingTermsIOS</code> to show
            the available <code>monthly</code> and <code>up-front</code> plans.
          </li>
          <li>
            Pass <code>billingPlanType: &apos;monthly&apos;</code> when the user
            chooses monthly billing with commitment.
          </li>
          <li>
            Read <code>PurchaseIOS.billingPlanTypeIOS</code> and{' '}
            <code>PurchaseIOS.commitmentInfoIOS</code> after purchase to record
            the selected commitment.
          </li>
          <li>
            Use <code>RenewalInfoIOS.renewalBillingPlanType</code> and{' '}
            <code>RenewalInfoIOS.commitmentInfo</code> for upcoming commitment
            renewal state when StoreKit returns it.
          </li>
        </ul>

        <Callout kind="important" title="Availability">
          Billing plan selection requires iOS, iPadOS, macOS, tvOS, or visionOS
          26.4+ and an app compiled with the StoreKit billing-plan APIs
          available in Xcode 26.5+ / Swift 6.3+. If the app runs on an older
          Apple OS version, omit <code>billingPlanType</code> and let StoreKit
          purchase the default plan. Never send <code>unknown</code> as a
          purchase option.
        </Callout>

        <Callout kind="note">
          Treat <code>pricingTermsIOS</code> as the source of truth before
          showing a commitment option. If StoreKit does not return a term for
          the user&apos;s selected <code>billingPlanType</code>, fall back to
          the default subscription purchase and leave{' '}
          <code>billingPlanType</code> unset.
        </Callout>

        <table className="doc-table">
          <thead>
            <tr>
              <th>OpenIAP field</th>
              <th>Use it for</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>ProductSubscriptionIOS.pricingTermsIOS</code>
              </td>
              <td>Displaying StoreKit billing choices before purchase.</td>
            </tr>
            <tr>
              <td>
                <code>RequestSubscriptionIosProps.billingPlanType</code>
              </td>
              <td>
                Selecting <code>monthly</code> or <code>up-front</code>.
              </td>
            </tr>
            <tr>
              <td>
                <code>PurchaseIOS.billingPlanTypeIOS</code>
              </td>
              <td>
                Persisting the plan selected on the completed transaction.
              </td>
            </tr>
            <tr>
              <td>
                <code>PurchaseIOS.commitmentInfoIOS</code>
              </td>
              <td>
                Tracking current billing period, total periods, expiration, and
                commitment price.
              </td>
            </tr>
            <tr>
              <td>
                <code>RenewalInfoIOS.commitmentInfo</code>
              </td>
              <td>Inspecting the next commitment renewal state.</td>
            </tr>
          </tbody>
        </table>

        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`import { fetchProducts, requestPurchase } from 'expo-iap';
// Same API in react-native-iap.

const [subscription] = await fetchProducts({
  skus: ['premium_annual'],
  type: 'subs',
});

const monthlyPlan = subscription.pricingTermsIOS?.find(
  (term) => term.billingPlanType === 'monthly',
);

if (monthlyPlan) {
  console.log('Billed:', monthlyPlan.billingDisplayPrice);
  console.log('Commitment:', monthlyPlan.commitmentInfo.displayPrice);
}

await requestPurchase({
  type: 'subs',
  request: {
    apple: {
      sku: 'premium_annual',
      billingPlanType: 'monthly',
    },
  },
});`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP

try await OpenIapModule.shared.requestPurchase(
    RequestPurchaseProps(
        request: .subscription(
            RequestSubscriptionPropsByPlatforms(
                apple: RequestSubscriptionIosProps(
                    billingPlanType: .monthly,
                    sku: "premium_annual"
                )
            )
        ),
        type: .subs
    )
)`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.requestPurchase
import io.github.hyochan.kmpiap.openiap.ProductType
import io.github.hyochan.kmpiap.openiap.SubscriptionBillingPlanTypeIOS

val kmpIAP = KmpIAP()

kmpIAP.requestPurchase {
    type = ProductType.Subs
    apple {
        sku = "premium_annual"
        billingPlanType = SubscriptionBillingPlanTypeIOS.Monthly
    }
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

await FlutterInappPurchase.instance.requestPurchaseWithBuilder(
  build: (builder) {
    builder
      ..type = ProductQueryType.Subs
      ..ios.sku = 'premium_annual'
      ..ios.billingPlanType = SubscriptionBillingPlanTypeIOS.Monthly;
  },
);`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

await OpenIapClient.Mutation.RequestPurchaseAsync(
    new RequestPurchaseProps
    {
        RequestSubscription = new RequestSubscriptionPropsByPlatforms
        {
            Apple = new RequestSubscriptionIosProps
            {
                Sku = "premium_annual",
                BillingPlanType = SubscriptionBillingPlanTypeIOS.Monthly,
            },
        },
        Type = ProductQueryType.Subs,
    });`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`var props = Types.RequestPurchaseProps.new()
props.request_subscription = Types.RequestSubscriptionPropsByPlatforms.new()
props.request_subscription.apple = Types.RequestSubscriptionIosProps.new()
props.request_subscription.apple.sku = "premium_annual"
props.request_subscription.apple.billing_plan_type = Types.SubscriptionBillingPlanTypeIOS.MONTHLY
props.type = Types.ProductQueryType.SUBS

await iap.request_purchase(props)`}</CodeBlock>
            ),
          }}
        </LanguageTabs>

        <p className="type-link">
          See:{' '}
          <Link to="/docs/types/ios/subscription-billing-plan-ios">
            Subscription Billing Plan iOS types
          </Link>
          {' · '}
          <Link to="/docs/types/request-purchase-props#request-subscription-ios-props">
            RequestSubscriptionIosProps
          </Link>
          {' · '}
          <Link to="/docs/types/purchase#purchase-ios">PurchaseIOS</Link>
        </p>
      </section>

      <section>
        <AnchorLink id="subscription-state" level="h2">
          Subscription State
        </AnchorLink>
        <p>
          After purchase, use{' '}
          <Link to="/docs/features/subscription/active-subscriptions">
            Active Subscriptions
          </Link>{' '}
          to check which product or plan is currently active across Apple,
          Google Play, Meta Horizon, Amazon Fire OS, and Vega OS. That page
          explains how OpenIAP normalizes store-specific subscription group
          behavior into <code>productId</code>, <code>currentPlanId</code>, and
          purchase-token based entitlement checks.
        </p>
      </section>

      <section>
        <AnchorLink id="subscription-offers" level="h2">
          Subscription Offers
        </AnchorLink>
        <p>
          Subscription offers represent different pricing plans for the same
          subscription product:
        </p>
        <ul>
          <li>
            <strong>Base Plan:</strong> The standard pricing for a subscription
          </li>
          <li>
            <strong>Introductory Offers:</strong> Special pricing for new
            subscribers (free trial, discounted period)
          </li>
          <li>
            <strong>Promotional Offers:</strong> Limited-time discounts
            configured in the app stores
          </li>
        </ul>
      </section>

      <section>
        <h3>Platform Differences</h3>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Behavior</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>iOS</td>
              <td>
                Base plan is used by default. Introductory offers are
                automatically applied when eligible. Promotional offers require
                server-side signature via <code>withOffer</code>.
              </td>
            </tr>
            <tr>
              <td>Android</td>
              <td>
                Pass <code>subscriptionOffers</code> with offer tokens from{' '}
                <Link to="/docs/apis/fetch-products">
                  <code>fetchProducts()</code>
                </Link>{' '}
                to choose the base plan or offer. When omitted, Play uses the
                first offer returned for the SKU.
              </td>
            </tr>
            <tr>
              <td>Amazon (Fire OS and Vega OS)</td>
              <td>
                Buy with the subscription SKU; Amazon has no offer tokens. When
                the customer is eligible for a free trial,{' '}
                <code>fetchProducts()</code> adds a second offer with{' '}
                <code>paymentMode: &apos;free-trial&apos;</code> and no pricing
                phases, so detect the trial by <code>paymentMode</code>, not by
                a zero-priced phase.
              </td>
            </tr>
          </tbody>
        </table>

        <Callout kind="tip">
          Always fetch products first; offers only exist after{' '}
          <code>{"fetchProducts({ type: 'subs' })"}</code>.
        </Callout>

        <h3>Platform Implementation</h3>

        <PlatformTabs>
          {{
            ios: (
              <>
                <AnchorLink id="ios-overview" level="h3">
                  iOS Overview
                </AnchorLink>
                <p>
                  iOS handles subscription offers differently - the base plan is
                  used by default, and promotional offers are optional.
                </p>
                <ul>
                  <li>
                    <strong>Introductory Offers:</strong> Automatically applied
                    when user is eligible (no code needed)
                  </li>
                  <li>
                    <strong>Promotional Offers:</strong> Requires server-side
                    signature generation
                  </li>
                </ul>

                <AnchorLink id="ios-fetch-offers" level="h3">
                  Fetching Subscription Info
                </AnchorLink>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`import {
  fetchProducts,
  type ProductSubscriptionIOS,
} from 'expo-iap';

// Fetch subscription products
const subscriptions = await fetchProducts({
  skus: ['premium_monthly'],
  type: 'subs',
});

const subscription = subscriptions?.find(
  (product): product is ProductSubscriptionIOS =>
    product.platform === 'ios' &&
    product.type === 'subs' &&
    product.id === 'premium_monthly',
);

// Check for introductory offer
const intro = subscription?.subscriptionOffers?.find(
  (offer) => offer.type === 'introductory',
);
if (intro) {
  console.log('Intro offer:', intro.displayPrice);
  console.log('Payment mode:', intro.paymentMode); // free-trial, pay-as-you-go, pay-up-front
  console.log('Period:', intro.period?.unit, intro.periodCount);
}

// Check for promotional offers
subscription?.subscriptionOffers
  ?.filter((offer) => offer.type === 'promotional')
  .forEach((offer) => {
    console.log('Promo:', offer.id, offer.localizedPriceIOS);
  });`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`import OpenIAP

let iapStore = OpenIapStore()

// Fetch subscription products
try await iapStore.fetchProducts(skus: ["premium_monthly"], type: .subs)

let subscription = iapStore.iosSubscriptionProducts.first { $0.id == "premium_monthly" }

// Check for introductory offer
if let introOffer = subscription?.subscriptionOffers?.first(where: {
    $0.type == .introductory
}) {
    print("Intro offer: \\(introOffer.displayPrice)")
    print("Payment mode: \\(introOffer.paymentMode)")
    print("Period: \\(String(describing: introOffer.period))")
}

// Check for promotional offers
if let offers = subscription?.subscriptionOffers {
    for offer in offers where offer.type == .promotional {
        print("Promo: \\(offer.id) - \\(offer.localizedPriceIOS ?? offer.displayPrice)")
    }
}`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`// StoreKit product fields are iOS-only.
// Use the Swift tab in a native Apple app, or Kotlin → KMP in shared code.`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

// KMP iOS target
val kmpIAP = KmpIAP()

// Fetch subscription products
val result = kmpIAP.fetchProducts(
    ProductRequest(
        skus = listOf("premium_monthly"),
        type = ProductQueryType.Subs
    )
)

val subscription = (result as? FetchProductsResultSubscriptions)
    ?.value
    .orEmpty()
    .filterIsInstance<ProductSubscriptionIOS>()
    .find { it.id == "premium_monthly" }

// Check for introductory offer
subscription?.subscriptionOffers
    ?.firstOrNull { it.type == DiscountOfferType.Introductory }
    ?.let { introOffer ->
    println("Intro offer: \${introOffer.displayPrice}")
    println("Payment mode: \${introOffer.paymentMode}")
    println("Period: \${introOffer.period}")
}

// Check for promotional offers
subscription?.subscriptionOffers
    ?.filter { it.type == DiscountOfferType.Promotional }
    ?.forEach { offer ->
        println("Promo: \${offer.id} - \${offer.localizedPriceIOS ?: offer.displayPrice}")
    }`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

final iap = FlutterInappPurchase.instance;

// Fetch subscription products
final subscriptions = await iap.fetchProducts<ProductSubscriptionIOS>(
  skus: ['premium_monthly'],
  type: ProductQueryType.Subs,
);
final subscription = subscriptions.firstWhere(
  (s) => s.id == 'premium_monthly',
);

for (final offer in subscription.subscriptionOffers ?? const <SubscriptionOffer>[]) {
  if (offer.type == DiscountOfferType.Introductory) {
    print('Intro price: \${offer.displayPrice}');
    print('Period: \${offer.period?.unit}');
    print('Cycles: \${offer.periodCount}');
  } else if (offer.type == DiscountOfferType.Promotional) {
    print('Promo: \${offer.id} - \${offer.localizedPriceIOS ?? offer.displayPrice}');
  }
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;
using System.Linq;

// Fetch subscription products
var result = await OpenIapClient.Query.FetchProductsAsync(new ProductRequest
{
    Skus = new[] { "premium_monthly" },
    Type = ProductQueryType.Subs,
});

var subscription = result is FetchProductsResultSubscriptions subscriptions
    ? subscriptions.Value?.OfType<ProductSubscriptionIOS>()
        ?.FirstOrDefault(product => product.Id == "premium_monthly")
    : null;

// Check for introductory offer
if (subscription?.SubscriptionOffers?.FirstOrDefault(
    offer => offer.Type == DiscountOfferType.Introductory) is { } introOffer)
{
    Console.WriteLine($"Intro offer: {introOffer.DisplayPrice}");
    Console.WriteLine($"Payment mode: {introOffer.PaymentMode}");
    Console.WriteLine($"Period: {introOffer.Period}");
}

// Check for promotional offers
foreach (var offer in subscription?.SubscriptionOffers?
    .Where(offer => offer.Type == DiscountOfferType.Promotional)
    ?? Array.Empty<SubscriptionOffer>())
{
    Console.WriteLine($"Promo: {offer.Id} - {offer.LocalizedPriceIOS ?? offer.DisplayPrice}");
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`# Fetch subscription products
var request = Types.ProductRequest.new()
request.skus.assign(["premium_monthly"])
request.type = Types.ProductQueryType.SUBS
var subscriptions = await iap.fetch_products(request)

var subscription = null
for s in subscriptions:
    if s.id == "premium_monthly":
        subscription = s
        break

# Read standardized iOS subscription offers
if subscription:
    for offer in subscription.subscription_offers:
        if offer.type == Types.DiscountOfferType.INTRODUCTORY:
            print("Intro offer: %s" % offer.display_price)
        elif offer.type == Types.DiscountOfferType.PROMOTIONAL:
            var price = offer.localized_price_ios if offer.localized_price_ios else offer.display_price
            print("Promo: %s - %s" % [offer.id, price])`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <AnchorLink id="ios-introductory-offers" level="h3">
                  Introductory Offers
                </AnchorLink>
                <p>
                  iOS automatically applies introductory prices (free trials,
                  intro pricing) configured in App Store Connect. No additional
                  code is needed - users will see the introductory offer when
                  eligible.
                </p>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`const displayIntroOffer = (subscription: ProductSubscriptionIOS) => {
  const offer = subscription.subscriptionOffers?.find(
    (candidate) => candidate.type === 'introductory',
  );
  if (!offer) return 'No intro offer available';
  const unit = offer.period?.unit.toLowerCase() ?? 'period';
  const periodCount = offer.periodCount ?? 1;

  switch (offer.paymentMode) {
    case 'free-trial':
      return \`\${periodCount} \${unit}(s) free trial\`;
    case 'pay-as-you-go':
      return \`\${offer.displayPrice} for \${periodCount} \${unit}(s)\`;
    case 'pay-up-front':
      return \`\${offer.displayPrice} for first \${periodCount} \${unit}(s)\`;
    default:
      return offer.displayPrice;
  }
};

// Check eligibility for the whole subscription group
const isEligible = await isEligibleForIntroOfferIOS(subscriptionGroupId);
if (isEligible) {
  console.log(displayIntroOffer(subscription));
}`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`func displayIntroOffer(_ subscription: ProductSubscriptionIOS) -> String? {
    guard let offer = subscription.subscriptionOffers?.first(where: {
        $0.type == .introductory
    }) else {
        return nil
    }

    return offer.displayPrice
}

// Check eligibility for the whole subscription group
let isEligible = try await iapStore.isEligibleForIntroOfferIOS(groupID: subscriptionGroupId)
if isEligible, let offerText = displayIntroOffer(subscription) {
    print(offerText)
}`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`// StoreKit product fields are iOS-only.
// Use the Swift tab in a native Apple app, or Kotlin → KMP in shared code.`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

// KMP iOS target
fun displayIntroOffer(subscription: ProductSubscriptionIOS): String? {
    val offer = subscription.subscriptionOffers
        ?.firstOrNull { it.type == DiscountOfferType.Introductory }
        ?: return null

    return offer.displayPrice
}

// Check eligibility for the whole subscription group
val isEligible = kmpIAP.isEligibleForIntroOfferIOS(groupID = subscriptionGroupId)
if (isEligible) {
    subscription?.let { displayIntroOffer(it)?.let(::println) }
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`String? displayIntroOffer(ProductSubscriptionIOS subscription) {
  for (final offer in subscription.subscriptionOffers ?? const <SubscriptionOffer>[]) {
    if (offer.type == DiscountOfferType.Introductory) {
      return offer.displayPrice;
    }
  }
  return null;
}

// Check eligibility for the whole subscription group
final isEligible = await iap.isEligibleForIntroOfferIOS(subscriptionGroupId);
if (isEligible) {
  print(displayIntroOffer(subscription));
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;

string? DisplayIntroOffer(ProductSubscriptionIOS subscription)
{
    var offer = subscription.SubscriptionOffers?
        .FirstOrDefault(candidate =>
            candidate.Type == DiscountOfferType.Introductory);
    if (offer is null)
    {
        return null;
    }

    return offer.DisplayPrice;
}

// Check eligibility for the whole subscription group
var isEligible = await OpenIapClient.Query
    .IsEligibleForIntroOfferIOSAsync(subscriptionGroupId);

if (isEligible && subscription is not null)
{
    var message = DisplayIntroOffer(subscription);
    if (message is not null)
    {
        Console.WriteLine(message);
    }
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`func display_intro_offer(subscription: Types.ProductSubscriptionIOS) -> String:
    for offer in subscription.subscription_offers:
        if offer.type == Types.DiscountOfferType.INTRODUCTORY:
            return offer.display_price
    return ""

# Check eligibility for the whole subscription group
var is_eligible = await iap.is_eligible_for_intro_offer_ios(subscription_group_id)
if is_eligible:
    print(display_intro_offer(subscription))`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <AnchorLink id="ios-promotional-offers" level="h3">
                  Promotional Offers
                </AnchorLink>
                <p>
                  Promotional offers require server-side signature generation.
                  These offers are for existing or lapsed subscribers. Pass the
                  selected <code>SubscriptionOffer.id</code> as{' '}
                  <code>offerId</code> when requesting the signature.
                </p>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`import { requestPurchase } from 'expo-iap';

// Purchase with promotional offer
const purchaseWithPromoOffer = async (
  subscriptionId: string,
  offerId: string,
) => {
  // 1. Generate signature on your backend
  const nonce = generateUUID();
  const timestamp = Date.now();

  const { keyIdentifier, signature } = await fetch(
    'https://your-server.com/generate-signature',
    {
      method: 'POST',
      body: JSON.stringify({
        productId: subscriptionId,
        offerId,
        nonce,
        timestamp,
      }),
    },
  ).then((res) => res.json());

  // 2. Purchase with the promotional offer
  await requestPurchase({
    request: {
      apple: {
        sku: subscriptionId,
        withOffer: {
          identifier: offerId,
          keyIdentifier,
          nonce,
          signature,
          timestamp,
        },
      },
      google: { skus: [subscriptionId] },
    },
    type: 'subs',
  });
};`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`import OpenIAP

func purchaseWithPromoOffer(
    subscriptionId: String,
    offerId: String
) async throws {
    // 1. Generate signature on your backend
    let nonce = UUID().uuidString
    let timestamp = Int64(Date().timeIntervalSince1970 * 1000)

    let signatureResponse = try await generateSignatureOnServer(
        productId: subscriptionId,
        offerId: offerId,
        nonce: nonce,
        timestamp: timestamp
    )

    // 2. Purchase with the promotional offer
    _ = try await iapStore.requestPurchase(
        sku: subscriptionId,
        type: .subs,
        autoFinish: false,
        withOffer: DiscountOfferInputIOS(
            identifier: offerId,
            keyIdentifier: signatureResponse.keyIdentifier,
            nonce: nonce,
            signature: signatureResponse.signature,
            timestamp: Double(timestamp)
        )
    )
}`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`// StoreKit promotional offers are iOS-only.
// Use the Swift tab in a native Apple app, or Kotlin → KMP in shared code.`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

// KMP iOS target
suspend fun purchaseWithPromoOffer(
    subscriptionId: String,
    offerId: String
) {
    // 1. Generate signature on your backend
    val nonce = java.util.UUID.randomUUID().toString()
    val timestamp = System.currentTimeMillis().toDouble()

    val signatureResponse = generateSignatureOnServer(
        productId = subscriptionId,
        offerId = offerId,
        nonce = nonce,
        timestamp = timestamp
    )

    // 2. Purchase with the promotional offer
    kmpIAP.requestPurchase(
        RequestPurchaseProps(
            request = RequestPurchaseProps.Request.Subscription(
                RequestSubscriptionPropsByPlatforms(
                    apple = RequestSubscriptionIosProps(
                        sku = subscriptionId,
                        withOffer = DiscountOfferInputIOS(
                            identifier = offerId,
                            keyIdentifier = signatureResponse.keyIdentifier,
                            nonce = nonce,
                            signature = signatureResponse.signature,
                            timestamp = timestamp
                        ),
                        andDangerouslyFinishTransactionAutomatically = false
                    )
                )
            ),
            type = ProductQueryType.Subs
        )
    )
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`Future<void> purchaseWithPromoOffer(
  String subscriptionId,
  String offerId,
) async {
  // 1. Generate signature on your backend
  final nonce = generateUUID();
  final timestamp = DateTime.now().millisecondsSinceEpoch;

  final response = await http.post(
    Uri.parse('https://your-server.com/generate-signature'),
    body: jsonEncode({
      'productId': subscriptionId,
      'offerId': offerId,
      'nonce': nonce,
      'timestamp': timestamp,
    }),
  );
  final signature = jsonDecode(response.body);

  // 2. Purchase with the promotional offer
  await iap.requestPurchase(
    RequestPurchaseProps.subs((
      apple: RequestSubscriptionIosProps(
        sku: subscriptionId,
        withOffer: DiscountOfferInputIOS(
          identifier: offerId,
          keyIdentifier: signature['keyIdentifier'],
          nonce: nonce,
          signature: signature['signature'],
          timestamp: timestamp.toDouble(),
        ),
      ),
      google: null,
    )),
  );
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;

async Task PurchaseWithPromoOfferAsync(string subscriptionId, string offerId)
{
    // 1. Generate signature on your backend
    var nonce = Guid.NewGuid().ToString();
    var timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    var signatureResponse = await GenerateSignatureOnServerAsync(
        productId: subscriptionId,
        offerId: offerId,
        nonce: nonce,
        timestamp: timestamp);

    // 2. Purchase with the promotional offer
    await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
    {
        Type = ProductQueryType.Subs,
        RequestSubscription = new RequestSubscriptionPropsByPlatforms
        {
            Apple = new RequestSubscriptionIosProps
            {
                Sku = subscriptionId,
                WithOffer = new DiscountOfferInputIOS
                {
                    Identifier = offerId,
                    KeyIdentifier = signatureResponse.KeyIdentifier,
                    Nonce = nonce,
                    Signature = signatureResponse.Signature,
                    Timestamp = timestamp,
                },
                AndDangerouslyFinishTransactionAutomatically = false,
            },
        },
    });
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`func purchase_with_promo_offer(subscription_id: String, offer_id: String) -> void:
    # 1. Generate signature on your backend
    var nonce = generate_uuid()
    var timestamp = Time.get_unix_time_from_system() * 1000

    var http_request = HTTPRequest.new()
    add_child(http_request)
    http_request.request(
        "https://your-server.com/generate-signature",
        ["Content-Type: application/json"],
        HTTPClient.METHOD_POST,
        JSON.stringify({
            "productId": subscription_id,
            "offerId": offer_id,
            "nonce": nonce,
            "timestamp": timestamp
        })
    )
    var response = await http_request.request_completed
    var signature = JSON.parse_string(response[3].get_string_from_utf8())

    # 2. Purchase with the promotional offer
    var props = Types.RequestPurchaseProps.new()
    props.request_subscription = Types.RequestSubscriptionPropsByPlatforms.new()
    props.request_subscription.apple = Types.RequestSubscriptionIosProps.new()
    props.request_subscription.apple.sku = subscription_id
    props.request_subscription.apple.with_offer = Types.DiscountOfferInputIOS.new()
    props.request_subscription.apple.with_offer.identifier = offer_id
    props.request_subscription.apple.with_offer.key_identifier = signature["keyIdentifier"]
    props.request_subscription.apple.with_offer.nonce = nonce
    props.request_subscription.apple.with_offer.signature = signature["signature"]
    props.request_subscription.apple.with_offer.timestamp = timestamp
    props.type = Types.ProductQueryType.SUBS

    await iap.request_purchase(props)`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <AnchorLink id="ios-purchase" level="h3">
                  Purchase Subscription
                </AnchorLink>
                <p>
                  For iOS, simply request the purchase. Introductory offers are
                  applied automatically when eligible.
                </p>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`import { requestPurchase } from 'expo-iap';

const purchaseSubscription = async (subscriptionId: string) => {
  // iOS: Base plan with auto-applied intro offer
  await requestPurchase({
    request: {
      apple: { sku: subscriptionId },
      google: { skus: [subscriptionId] },
    },
    type: 'subs',
  });
};`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`import OpenIAP

func purchaseSubscription(subscriptionId: String) async throws {
    // iOS: Simply request purchase
    // Intro offer is applied automatically when eligible
    _ = try await iapStore.requestPurchase(
        sku: subscriptionId,
        type: .subs,
        autoFinish: false
    )
}`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`// StoreKit subscriptions are iOS-only.
// Use the Swift tab in a native Apple app, or Kotlin → KMP in shared code.`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

// KMP iOS target
suspend fun purchaseSubscription(subscriptionId: String) {
    // Simply request purchase
    // Intro offer is applied automatically when eligible
    kmpIAP.requestPurchase(
        RequestPurchaseProps(
            request = RequestPurchaseProps.Request.Subscription(
                RequestSubscriptionPropsByPlatforms(
                    apple = RequestSubscriptionIosProps(
                        sku = subscriptionId,
                        andDangerouslyFinishTransactionAutomatically = false
                    )
                )
            ),
            type = ProductQueryType.Subs
        )
    )
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`Future<void> purchaseSubscription(String subscriptionId) async {
  // iOS: Simply request purchase
  // Intro offer is applied automatically when eligible
  await iap.requestPurchase(
    RequestPurchaseProps.subs((
      apple: RequestSubscriptionIosProps(sku: subscriptionId),
      google: null,
    )),
  );
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

async Task PurchaseSubscriptionAsync(string subscriptionId)
{
    // Intro offer is applied automatically when eligible.
    await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
    {
        Type = ProductQueryType.Subs,
        RequestSubscription = new RequestSubscriptionPropsByPlatforms
        {
            Apple = new RequestSubscriptionIosProps
            {
                Sku = subscriptionId,
                AndDangerouslyFinishTransactionAutomatically = false,
            },
        },
    });
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`func purchase_subscription(subscription_id: String) -> void:
    # iOS: Simply request purchase
    # Intro offer is applied automatically when eligible
    var props = Types.RequestPurchaseProps.new()
    props.request_subscription = Types.RequestSubscriptionPropsByPlatforms.new()
    props.request_subscription.apple = Types.RequestSubscriptionIosProps.new()
    props.request_subscription.apple.sku = subscription_id
    props.type = Types.ProductQueryType.SUBS

    await iap.request_purchase(props)`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>
              </>
            ),
            android: (
              <>
                <AnchorLink id="android-overview" level="h3">
                  Android Overview
                </AnchorLink>
                <p>
                  Android requires explicit specification of subscription offers
                  when purchasing. Read each offer&apos;s{' '}
                  <code>offerTokenAndroid</code> from{' '}
                  <Link to="/docs/apis/fetch-products">
                    <code>fetchProducts()</code>
                  </Link>
                  , then pass that value as <code>offerToken</code> in the
                  request&apos;s <code>subscriptionOffers</code> entry.
                </p>

                <Callout kind="important" title="Required">
                  <p>
                    Android subscriptions must include{' '}
                    <code>subscriptionOffers</code> in the purchase request.
                    Without it, the purchase will fail with:
                  </p>
                  <code>
                    The number of skus (1) must match: the number of offerTokens
                    (0)
                  </code>
                </Callout>

                <AnchorLink id="android-offer-structure" level="h3">
                  Offer Structure
                </AnchorLink>
                <p>
                  Relevant Android fields on each{' '}
                  <code>subscriptionOffers</code> item include:
                </p>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`interface SubscriptionOffer {
  basePlanIdAndroid?: string | null; // Base plan identifier
  installmentPlanDetailsAndroid?: InstallmentPlanDetailsAndroid | null;
  id: string;                        // Offer ID, or the base plan ID
  offerTagsAndroid?: string[] | null;
  offerTokenAndroid?: string | null; // Pass its value as offerToken when purchasing
  pricingPhasesAndroid?: PricingPhasesAndroid | null;
}

interface PricingPhasesAndroid {
  pricingPhaseList: PricingPhaseAndroid[];
}

interface PricingPhaseAndroid {
  formattedPrice: string;      // e.g., "$9.99"
  priceAmountMicros: string;   // Price in micros
  priceCurrencyCode: string;   // e.g., "USD"
  billingPeriod: string;       // e.g., "P1M" (1 month)
  billingCycleCount: number;   // Number of cycles
  recurrenceMode: number;      // 1=infinite, 2=finite, 3=non-recurring
}`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`// Android-only - use Kotlin for Android implementation`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`data class SubscriptionOffer(
    val basePlanIdAndroid: String? = null,
    val installmentPlanDetailsAndroid: InstallmentPlanDetailsAndroid? = null,
    val id: String, // Offer ID, or the base plan ID
    val offerTagsAndroid: List<String>? = null,
    val offerTokenAndroid: String? = null,
    val pricingPhasesAndroid: PricingPhasesAndroid? = null
)

data class PricingPhaseAndroid(
    val formattedPrice: String,      // e.g., "$9.99"
    val priceAmountMicros: String,   // Price in micros
    val priceCurrencyCode: String,   // e.g., "USD"
    val billingPeriod: String,       // e.g., "P1M" (1 month)
    val billingCycleCount: Int,      // Number of cycles
    val recurrenceMode: Int          // 1=infinite, 2=finite, 3=non-recurring
)`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`data class SubscriptionOffer(
    val basePlanIdAndroid: String? = null,
    val installmentPlanDetailsAndroid: InstallmentPlanDetailsAndroid? = null,
    val id: String, // Offer ID, or the base plan ID
    val offerTagsAndroid: List<String>? = null,
    val offerTokenAndroid: String? = null,
    val pricingPhasesAndroid: PricingPhasesAndroid? = null
)

data class PricingPhaseAndroid(
    val formattedPrice: String,      // e.g., "$9.99"
    val priceAmountMicros: String,   // Price in micros
    val priceCurrencyCode: String,   // e.g., "USD"
    val billingPeriod: String,       // e.g., "P1M" (1 month)
    val billingCycleCount: Int,      // Number of cycles
    val recurrenceMode: Int          // 1=infinite, 2=finite, 3=non-recurring
)`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`class SubscriptionOffer {
  final String? basePlanIdAndroid;
  final InstallmentPlanDetailsAndroid? installmentPlanDetailsAndroid;
  final String id; // Offer ID, or the base plan ID
  final List<String>? offerTagsAndroid;
  final String? offerTokenAndroid;
  final PricingPhasesAndroid? pricingPhasesAndroid;
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using System.Collections.Generic;

public sealed record SubscriptionOffer
{
    public string? BasePlanIdAndroid { get; init; }
    public InstallmentPlanDetailsAndroid? InstallmentPlanDetailsAndroid { get; init; }
    public required string Id { get; init; } // Offer ID, or the base plan ID
    public IReadOnlyList<string>? OfferTagsAndroid { get; init; }
    public string? OfferTokenAndroid { get; init; }
    public PricingPhasesAndroid? PricingPhasesAndroid { get; init; }
}

public sealed record PricingPhaseAndroid
{
    public required string FormattedPrice { get; init; }   // e.g., "$9.99"
    public required string PriceAmountMicros { get; init; }// Price in micros
    public required string PriceCurrencyCode { get; init; }// e.g., "USD"
    public required string BillingPeriod { get; init; }    // e.g., "P1M"
    public required int BillingCycleCount { get; init; }
    public required int RecurrenceMode { get; init; }      // 1=infinite, 2=finite
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`class SubscriptionOffer:
    var base_plan_id_android: Variant
    var installment_plan_details_android: Types.InstallmentPlanDetailsAndroid
    var id: String # Offer ID, or the base plan ID
    var offer_tags_android: Array[String]
    var offer_token_android: Variant
    var pricing_phases_android: Types.PricingPhasesAndroid

class PricingPhaseAndroid:
    var formatted_price: String       # e.g., "$9.99"
    var price_amount_micros: String   # Price in micros
    var price_currency_code: String   # e.g., "USD"
    var billing_period: String        # e.g., "P1M" (1 month)
    var billing_cycle_count: int      # Number of cycles
    var recurrence_mode: int          # 1=infinite, 2=finite, 3=non-recurring`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <AnchorLink id="android-fetch-offers" level="h3">
                  Fetching Offer Tokens
                </AnchorLink>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`import {
  fetchProducts,
  type ProductSubscriptionAndroid,
} from 'expo-iap';

// Fetch subscription products
const subscriptions = await fetchProducts({
  skus: ['premium_monthly'],
  type: 'subs',
});

const subscription = subscriptions?.find(
  (product): product is ProductSubscriptionAndroid =>
    product.platform === 'android' &&
    product.type === 'subs' &&
    product.id === 'premium_monthly',
);

// Access Android offer details
if (subscription) {
  subscription.subscriptionOffers.forEach((offer) => {
    console.log('Base Plan:', offer.basePlanIdAndroid);
    console.log('Offer ID:', offer.id);
    console.log('Offer token selected');

    // Check pricing phases
    (offer.pricingPhasesAndroid?.pricingPhaseList ?? []).forEach((phase) => {
      if (phase.priceAmountMicros === '0') {
        console.log(\`Free trial: \${phase.billingPeriod}\`);
      } else if (phase.recurrenceMode === 2) {
        console.log(\`Intro: \${phase.formattedPrice} for \${phase.billingPeriod}\`);
      } else {
        console.log(\`Regular: \${phase.formattedPrice} per \${phase.billingPeriod}\`);
      }
    });
  });
}`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`// Android-only - use Kotlin for Android implementation`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`import dev.hyo.openiap.*
import dev.hyo.openiap.store.OpenIapStore

val iapStore = OpenIapStore(context)

// Fetch subscription products
val request = ProductRequest(
    skus = listOf("premium_monthly"),
    type = ProductQueryType.Subs
)
iapStore.fetchProducts(request)

// Access Android offer details
val subscriptions = iapStore.subscriptions.value
    .filterIsInstance<ProductSubscriptionAndroid>()

val subscription = subscriptions.find { it.id == "premium_monthly" }

subscription?.subscriptionOffers?.forEach { offer ->
    println("Base Plan: \${offer.basePlanIdAndroid}")
    println("Offer ID: \${offer.id}")
    println("Offer token selected")

    // Check pricing phases
    offer.pricingPhasesAndroid?.pricingPhaseList.orEmpty().forEach { phase ->
        when {
            phase.priceAmountMicros == "0" ->
                println("Free trial: \${phase.billingPeriod}")
            phase.recurrenceMode == 2 ->
                println("Intro: \${phase.formattedPrice} for \${phase.billingPeriod}")
            else ->
                println("Regular: \${phase.formattedPrice} per \${phase.billingPeriod}")
        }
    }
}`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

val kmpIAP = KmpIAP()

// Fetch subscription products
val request = ProductRequest(
    skus = listOf("premium_monthly"),
    type = ProductQueryType.Subs
)
val result = kmpIAP.fetchProducts(request)

// Access Android offer details
val subscriptions = (result as? FetchProductsResultSubscriptions)
    ?.value
    .orEmpty()
    .filterIsInstance<ProductSubscriptionAndroid>()

val subscription = subscriptions.find { it.id == "premium_monthly" }

subscription?.subscriptionOffers?.forEach { offer ->
    println("Base Plan: \${offer.basePlanIdAndroid}")
    println("Offer ID: \${offer.id}")
    println("Offer token selected")

    // Check pricing phases
    offer.pricingPhasesAndroid?.pricingPhaseList.orEmpty().forEach { phase ->
        when {
            phase.priceAmountMicros == "0" ->
                println("Free trial: \${phase.billingPeriod}")
            phase.recurrenceMode == 2 ->
                println("Intro: \${phase.formattedPrice} for \${phase.billingPeriod}")
            else ->
                println("Regular: \${phase.formattedPrice} per \${phase.billingPeriod}")
        }
    }
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

final iap = FlutterInappPurchase.instance;

// Fetch subscription products
final subscriptions = await iap.fetchProducts<ProductSubscriptionAndroid>(
  skus: ['premium_monthly'],
  type: ProductQueryType.Subs,
);
final subscription = subscriptions.firstWhere(
  (s) => s.id == 'premium_monthly',
);

// Access Android offer details
for (final offer in subscription.subscriptionOffers) {
    print('Base Plan: \${offer.basePlanIdAndroid}');
    print('Offer ID: \${offer.id}');
    print('Offer token selected');

    // Check pricing phases
    for (final phase in offer.pricingPhasesAndroid?.pricingPhaseList
        ?? const <PricingPhaseAndroid>[]) {
      if (phase.priceAmountMicros == '0') {
        print('Free trial: \${phase.billingPeriod}');
      } else if (phase.recurrenceMode == 2) {
        print('Intro: \${phase.formattedPrice} for \${phase.billingPeriod}');
      } else {
        print('Regular: \${phase.formattedPrice} per \${phase.billingPeriod}');
      }
    }
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;
using System.Linq;

// Fetch subscription products
var result = await OpenIapClient.Query.FetchProductsAsync(new ProductRequest
{
    Skus = new[] { "premium_monthly" },
    Type = ProductQueryType.Subs,
});

var subscription = result is FetchProductsResultSubscriptions subscriptions
    ? subscriptions.Value?.OfType<ProductSubscriptionAndroid>()
        ?.FirstOrDefault(product => product.Id == "premium_monthly")
    : null;

foreach (var offer in subscription?.SubscriptionOffers
    ?? Array.Empty<SubscriptionOffer>())
{
    Console.WriteLine($"Base Plan: {offer.BasePlanIdAndroid}");
    Console.WriteLine($"Offer ID: {offer.Id}");
    Console.WriteLine("Offer token selected");

    // Check pricing phases
    foreach (var phase in offer.PricingPhasesAndroid?.PricingPhaseList
        ?? Array.Empty<PricingPhaseAndroid>())
    {
        if (phase.PriceAmountMicros == "0")
        {
            Console.WriteLine($"Free trial: {phase.BillingPeriod}");
        }
        else if (phase.RecurrenceMode == 2)
        {
            Console.WriteLine($"Intro: {phase.FormattedPrice} for {phase.BillingPeriod}");
        }
        else
        {
            Console.WriteLine($"Regular: {phase.FormattedPrice} per {phase.BillingPeriod}");
        }
    }
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`# Fetch subscription products
var request = Types.ProductRequest.new()
request.skus.assign(["premium_monthly"])
request.type = Types.ProductQueryType.SUBS
var subscriptions = await iap.fetch_products(request)

var subscription = null
for s in subscriptions:
    if s.id == "premium_monthly":
        subscription = s
        break

# Access Android offer details
if subscription and subscription.subscription_offers:
    for offer in subscription.subscription_offers:
        print("Base Plan: %s" % offer.base_plan_id_android)
        print("Offer ID: %s" % (offer.id if offer.id else "Base plan"))
        print("Offer token selected")

        # Check pricing phases
        if not offer.pricing_phases_android:
            continue
        for phase in offer.pricing_phases_android.pricing_phase_list:
            if phase.price_amount_micros == "0":
                print("Free trial: %s" % phase.billing_period)
            elif phase.recurrence_mode == 2:
                print("Intro: %s for %s" % [phase.formatted_price, phase.billing_period])
            else:
                print("Regular: %s per %s" % [phase.formatted_price, phase.billing_period])`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <AnchorLink id="android-purchase" level="h3">
                  Purchase with Offers
                </AnchorLink>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`import { requestPurchase } from 'expo-iap';

const purchaseSubscription = async (subscriptionId: string) => {
  const subscription = subscriptions.find((s) => s.id === subscriptionId);
  if (!subscription) return;

  // Build subscriptionOffers from fetched data
  const subscriptionOffers = (
    subscription.subscriptionOffers ?? []
  )
    .filter((offer) => offer?.offerTokenAndroid)
    .map((offer) => ({
      sku: subscriptionId,
      offerToken: offer!.offerTokenAndroid!,
    }));

  if (subscriptionOffers.length === 0) {
    console.error('No subscription offers available');
    return;
  }

  await requestPurchase({
    request: {
      apple: { sku: subscriptionId },
      google: {
        skus: [subscriptionId],
        subscriptionOffers, // Android: recommended; Play uses the first offer if omitted
      },
    },
    type: 'subs',
  });
};`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`// Android-only - use Kotlin for Android implementation`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`import dev.hyo.openiap.*

suspend fun purchaseSubscription(subscriptionId: String) {
    val subscription = iapStore.subscriptions.value
        .filterIsInstance<ProductSubscriptionAndroid>()
        .find { it.id == subscriptionId }
        ?: return

    // Build subscriptionOffers from fetched data
    val subscriptionOffers = subscription.subscriptionOffers
        ?.mapNotNull { offer ->
            offer.offerTokenAndroid?.let { token ->
                AndroidSubscriptionOfferInput(
                    sku = subscriptionId,
                    offerToken = token
                )
            }
        } ?: emptyList()

    if (subscriptionOffers.isEmpty()) {
        println("No subscription offers available")
        return
    }

    val props = RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Subscription(
            RequestSubscriptionPropsByPlatforms(
                google = RequestSubscriptionAndroidProps(
                    skus = listOf(subscriptionId),
                    subscriptionOffers = subscriptionOffers // Recommended; Play uses the first offer if omitted
                )
            )
        ),
        type = ProductQueryType.Subs
    )

    iapStore.requestPurchase(props)
}`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

suspend fun purchaseSubscription(subscriptionId: String) {
    val result = kmpIAP.fetchProducts(
        ProductRequest(listOf(subscriptionId), ProductQueryType.Subs)
    )
    val subscription = (result as? FetchProductsResultSubscriptions)
        ?.value
        .orEmpty()
        .filterIsInstance<ProductSubscriptionAndroid>()
        .find { it.id == subscriptionId }
        ?: return

    // Build subscriptionOffers from fetched data
    val subscriptionOffers = subscription.subscriptionOffers
        ?.mapNotNull { offer ->
            offer.offerTokenAndroid?.let { token ->
                AndroidSubscriptionOfferInput(
                    sku = subscriptionId,
                    offerToken = token
                )
            }
        } ?: emptyList()

    if (subscriptionOffers.isEmpty()) {
        println("No subscription offers available")
        return
    }

    val props = RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Subscription(
            RequestSubscriptionPropsByPlatforms(
                google = RequestSubscriptionAndroidProps(
                    skus = listOf(subscriptionId),
                    subscriptionOffers = subscriptionOffers // Recommended; Play uses the first offer if omitted
                )
            )
        ),
        type = ProductQueryType.Subs
    )

    kmpIAP.requestPurchase(props)
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`Future<void> purchaseSubscription(String subscriptionId) async {
  final subscriptions = await iap.fetchProducts<ProductSubscriptionAndroid>(
    skus: [subscriptionId],
    type: ProductQueryType.Subs,
  );
  final subscription = subscriptions.firstWhere(
    (s) => s.id == subscriptionId,
  );

  // Build subscriptionOffers from fetched data
  final subscriptionOffers = subscription.subscriptionOffers
      .where((offer) => offer.offerTokenAndroid != null)
      .map((offer) => AndroidSubscriptionOfferInput(
            sku: subscriptionId,
            offerToken: offer.offerTokenAndroid!,
          ))
      .toList();

  if (subscriptionOffers.isEmpty) {
    print('No subscription offers available');
    return;
  }

  await iap.requestPurchase(
    RequestPurchaseProps.subs((
      apple: null,
      google: RequestSubscriptionAndroidProps(
        skus: [subscriptionId],
        subscriptionOffers: subscriptionOffers,
      ),
    )),
  );
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;
using System.Linq;

async Task PurchaseSubscriptionAsync(string subscriptionId, ProductSubscriptionAndroid subscription)
{
    // Build subscriptionOffers from fetched data.
    var subscriptionOffers = (subscription.SubscriptionOffers
            ?? Enumerable.Empty<SubscriptionOffer>())
        .Where(offer => offer.OfferTokenAndroid is not null)
        .Select(offer => new AndroidSubscriptionOfferInput
        {
            Sku = subscriptionId,
            OfferToken = offer.OfferTokenAndroid!,
        })
        .ToArray();

    if (subscriptionOffers.Length == 0)
    {
        Console.WriteLine("No subscription offers available");
        return;
    }

    await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
    {
        Type = ProductQueryType.Subs,
        RequestSubscription = new RequestSubscriptionPropsByPlatforms
        {
            Google = new RequestSubscriptionAndroidProps
            {
                Skus = new[] { subscriptionId },
                SubscriptionOffers = subscriptionOffers, // Recommended; Play uses the first offer if omitted
            },
        },
    });
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`func purchase_subscription(subscription_id: String) -> void:
    var request = Types.ProductRequest.new()
    request.skus.assign([subscription_id])
    request.type = Types.ProductQueryType.SUBS
    var subscriptions = await iap.fetch_products(request)

    var subscription = null
    for s in subscriptions:
        if s.id == subscription_id:
            subscription = s
            break

    if not subscription:
        return

    # Build subscription_offers from fetched data
    var subscription_offers: Array[Types.AndroidSubscriptionOfferInput] = []
    if subscription.subscription_offers:
        for offer in subscription.subscription_offers:
            if offer.offer_token_android:
                var offer_input = Types.AndroidSubscriptionOfferInput.new()
                offer_input.sku = subscription_id
                offer_input.offer_token = offer.offer_token_android
                subscription_offers.append(offer_input)

    if subscription_offers.is_empty():
        print("No subscription offers available")
        return

    var props = Types.RequestPurchaseProps.new()
    props.request_subscription = Types.RequestSubscriptionPropsByPlatforms.new()
    props.request_subscription.google = Types.RequestSubscriptionAndroidProps.new()
    props.request_subscription.google.skus.assign([subscription_id])
    props.request_subscription.google.subscription_offers = subscription_offers  # Recommended; Play uses the first offer if omitted
    props.type = Types.ProductQueryType.SUBS

    await iap.request_purchase(props)`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <AnchorLink id="android-baseplanid-limitation" level="h3">
                  basePlanIdAndroid Limitation
                </AnchorLink>
                <Callout
                  kind="important"
                  title="Google Play Billing API Limitation"
                >
                  The{' '}
                  <a
                    href="https://developer.android.com/reference/com/android/billingclient/api/Purchase"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Purchase object
                  </a>{' '}
                  returned by Google Play Billing does <strong>NOT</strong>{' '}
                  include <code>basePlanIdAndroid</code>. This means{' '}
                  <Link to="/docs/apis/get-active-subscriptions">
                    <code>getActiveSubscriptions()</code>
                  </Link>{' '}
                  and purchase callbacks cannot reliably determine which
                  specific plan was purchased within a subscription group. See{' '}
                  <Link to="/docs/features/debugging#android-baseplanid-limitation">
                    detailed limitation and solutions
                  </Link>
                  .
                </Callout>

                <p>
                  <strong>Important distinction:</strong>
                </p>
                <ul>
                  <li>
                    <code>SubscriptionOffer</code> (from{' '}
                    <code>fetchProducts</code>) - ✅ Contains{' '}
                    <code>basePlanIdAndroid</code>
                  </li>
                  <li>
                    <Link to="/docs/types/purchase">
                      <code>Purchase</code>
                    </Link>{' '}
                    object (from purchase callbacks) - ❌ Does NOT contain{' '}
                    <code>basePlanIdAndroid</code>
                  </li>
                </ul>

                <p>
                  When a subscription group has multiple base plans (weekly,
                  monthly, yearly), there is no way to determine which specific
                  plan was purchased from the client-side{' '}
                  <Link to="/docs/types/purchase">
                    <code>Purchase</code>
                  </Link>{' '}
                  object alone.
                </p>

                <h4>What This Means</h4>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Accuracy</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>productId</code>
                      </td>
                      <td>✅ Correct (subscription group ID)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>purchaseToken</code>
                      </td>
                      <td>✅ Correct</td>
                    </tr>
                    <tr>
                      <td>
                        <code>isActive</code>
                      </td>
                      <td>✅ Correct</td>
                    </tr>
                    <tr>
                      <td>
                        <code>transactionId</code>
                      </td>
                      <td>✅ Correct</td>
                    </tr>
                    <tr>
                      <td>
                        <code>currentPlanId</code> /{' '}
                        <code>basePlanIdAndroid</code>
                      </td>
                      <td>❌ May be incorrect (returns first plan in group)</td>
                    </tr>
                  </tbody>
                </table>

                <h4>Recommended Solution</h4>
                <p>
                  Track the <code>basePlanIdAndroid</code> yourself during the
                  purchase flow:
                </p>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`// 1. Store basePlanIdAndroid BEFORE calling requestPurchase
let purchasedBasePlanId: string | null = null;

const handlePurchase = async (
  subscription: ProductSubscriptionAndroid,
  basePlanIdAndroid: string,
) => {
  const offer = subscription.subscriptionOffers.find(
    (candidate) =>
      candidate.basePlanIdAndroid === basePlanIdAndroid &&
      candidate.id === candidate.basePlanIdAndroid,
  );
  if (!offer?.offerTokenAndroid) {
    throw new Error(\`Base plan '\${basePlanIdAndroid}' is unavailable\`);
  }

  // Store it before purchase
  purchasedBasePlanId = basePlanIdAndroid;

  await requestPurchase({
    request: {
      google: {
        skus: [subscription.id],
        subscriptionOffers: [{
          sku: subscription.id,
          offerToken: offer.offerTokenAndroid,
        }],
      },
    },
    type: 'subs',
  });
};

// 2. Use YOUR tracked value in onPurchaseSuccess
onPurchaseSuccess: (purchase) => {
  // DON'T use purchase.currentPlanId - it may be wrong!
  const actualBasePlanId = purchasedBasePlanId;

  // Save to your backend; hook callback promises are not observed.
  void saveToBackend({
    purchaseToken: purchase.purchaseToken,
    basePlanIdAndroid: actualBasePlanId,  // Use YOUR tracked value
    productId: purchase.productId,
  }).catch((error) => {
    console.error('Failed to save purchase metadata', error);
  });
};`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`// Android-only limitation - not applicable to iOS`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`// 1. Store basePlanIdAndroid BEFORE calling requestPurchase
var purchasedBasePlanId: String? = null

suspend fun handlePurchase(basePlanIdAndroid: String) {
    val offers = subscription.subscriptionOffers ?: return
    val offerToken = offers
        .find {
            it.basePlanIdAndroid == basePlanIdAndroid &&
                it.id == it.basePlanIdAndroid
        }
        ?.offerTokenAndroid
        ?: return

    // Store it before purchase
    purchasedBasePlanId = basePlanIdAndroid

    iapStore.requestPurchase(
        RequestPurchaseProps(
            request = RequestPurchaseProps.Request.Subscription(
                RequestSubscriptionPropsByPlatforms(
                    google = RequestSubscriptionAndroidProps(
                        skus = listOf(subscriptionGroupId),
                        subscriptionOffers = listOf(
                            AndroidSubscriptionOfferInput(
                                sku = subscriptionGroupId,
                                offerToken = offerToken
                            )
                        )
                    )
                )
            ),
            type = ProductQueryType.Subs
        )
    )
}

// 2. Use YOUR tracked value in purchase callback
fun onPurchaseSuccess(purchase: PurchaseAndroid) {
    // DON'T use purchase.currentPlanId - it may be wrong!
    val actualBasePlanId = purchasedBasePlanId

    // Save to your backend
    saveToBackend(
        purchaseToken = purchase.purchaseToken,
        basePlanIdAndroid = actualBasePlanId,
        productId = purchase.productId
    )
}`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`// 1. Store basePlanIdAndroid BEFORE calling requestPurchase
var purchasedBasePlanId: String? = null

suspend fun handlePurchase(basePlanIdAndroid: String) {
    val offers = subscription.subscriptionOffers ?: return
    val offerToken = offers
        .find {
            it.basePlanIdAndroid == basePlanIdAndroid &&
                it.id == it.basePlanIdAndroid
        }
        ?.offerTokenAndroid
        ?: return

    // Store it before purchase
    purchasedBasePlanId = basePlanIdAndroid

    kmpIAP.requestPurchase(
        RequestPurchaseProps(
            request = RequestPurchaseProps.Request.Subscription(
                RequestSubscriptionPropsByPlatforms(
                    google = RequestSubscriptionAndroidProps(
                        skus = listOf(subscriptionGroupId),
                        subscriptionOffers = listOf(
                            AndroidSubscriptionOfferInput(
                                sku = subscriptionGroupId,
                                offerToken = offerToken
                            )
                        )
                    )
                )
            ),
            type = ProductQueryType.Subs
        )
    )
}

// 2. Use YOUR tracked value in purchase callback
fun onPurchaseSuccess(purchase: PurchaseAndroid) {
    // DON'T use purchase.currentPlanId - it may be wrong!
    val actualBasePlanId = purchasedBasePlanId

    // Save to your backend
    saveToBackend(
        purchaseToken = purchase.purchaseToken,
        basePlanIdAndroid = actualBasePlanId,
        productId = purchase.productId
    )
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`// 1. Store basePlanIdAndroid BEFORE calling requestPurchase
String? purchasedBasePlanId;

Future<void> handlePurchase(String basePlanIdAndroid) async {
  final offers = subscription.subscriptionOffers;
  final offer = offers.firstWhere(
    (o) =>
      o.basePlanIdAndroid == basePlanIdAndroid &&
      o.id == o.basePlanIdAndroid,
  );
  final offerToken = offer.offerTokenAndroid;
  if (offerToken == null) return;

  // Store it before purchase
  purchasedBasePlanId = basePlanIdAndroid;

  await iap.requestPurchase(
    RequestPurchaseProps.subs((
      apple: null,
      google: RequestSubscriptionAndroidProps(
        skus: [subscriptionGroupId],
        subscriptionOffers: [
          AndroidSubscriptionOfferInput(
            sku: subscriptionGroupId,
            offerToken: offerToken,
          ),
        ],
      ),
    )),
  );
}

// 2. Use YOUR tracked value in purchase callback
void onPurchaseSuccess(Purchase purchase) {
  // DON'T use purchase.currentPlanId - it may be wrong!
  final actualBasePlanId = purchasedBasePlanId;

  // Save to your backend
  saveToBackend(
    purchaseToken: purchase.purchaseToken,
    basePlanIdAndroid: actualBasePlanId,
    productId: purchase.productId,
  );
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;
using System.Linq;

// 1. Store basePlanIdAndroid BEFORE calling requestPurchase.
string? purchasedBasePlanId = null;

async Task HandlePurchaseAsync(
    ProductSubscriptionAndroid subscription,
    string subscriptionGroupId,
    string basePlanIdAndroid)
{
    var offer = subscription.SubscriptionOffers?
        .FirstOrDefault(offer =>
            offer.BasePlanIdAndroid == basePlanIdAndroid &&
            offer.Id == offer.BasePlanIdAndroid);

    if (offer?.OfferTokenAndroid is not { } offerToken)
    {
        throw new InvalidOperationException(
            $"Base plan '{basePlanIdAndroid}' was not found for '{subscriptionGroupId}'.");
    }

    // Store it before purchase.
    purchasedBasePlanId = basePlanIdAndroid;

    await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
    {
        Type = ProductQueryType.Subs,
        RequestSubscription = new RequestSubscriptionPropsByPlatforms
        {
            Google = new RequestSubscriptionAndroidProps
            {
                Skus = new[] { subscriptionGroupId },
                SubscriptionOffers = new[]
                {
                    new AndroidSubscriptionOfferInput
                    {
                        Sku = subscriptionGroupId,
                        OfferToken = offerToken,
                    },
                },
            },
        },
    });
}

// 2. Use YOUR tracked value in purchase callback.
void OnPurchaseSuccess(PurchaseAndroid purchase)
{
    // DON'T use purchase.CurrentPlanId - it may be wrong.
    var actualBasePlanId = purchasedBasePlanId;

    // Save to your backend.
    SaveToBackend(
        purchaseToken: purchase.PurchaseToken,
        basePlanIdAndroid: actualBasePlanId,
        productId: purchase.ProductId);
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`# 1. Store base_plan_id_android BEFORE calling request_purchase
var purchased_base_plan_id: String = ""

func handle_purchase(base_plan_id_android: String) -> void:
    var offers = subscription.subscription_offers
    if not offers:
        return

    var offer = null
    for o in offers:
        if o.base_plan_id_android == base_plan_id_android and o.id == o.base_plan_id_android:
            offer = o
            break
    if not offer or not offer.offer_token_android:
        return

    # Store it before purchase
    purchased_base_plan_id = base_plan_id_android

    var props = Types.RequestPurchaseProps.new()
    props.request_subscription = Types.RequestSubscriptionPropsByPlatforms.new()
    props.request_subscription.google = Types.RequestSubscriptionAndroidProps.new()
    props.request_subscription.google.skus.assign([subscription_group_id])
    var offer_input = Types.AndroidSubscriptionOfferInput.new()
    offer_input.sku = subscription_group_id
    offer_input.offer_token = offer.offer_token_android
    props.request_subscription.google.subscription_offers.assign([offer_input])
    props.type = Types.ProductQueryType.SUBS

    await iap.request_purchase(props)

# 2. Use YOUR tracked value in purchase callback
func _on_purchase_success(purchase: Types.PurchaseAndroid) -> void:
    # DON'T use purchase.current_plan_id - it may be wrong!
    var actual_base_plan_id = purchased_base_plan_id

    # Save to your backend
    save_to_backend(
        purchase.purchase_token,
        actual_base_plan_id,
        purchase.product_id
    )`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <h4>Server-Side Verification (Recommended)</h4>
                <p>
                  For accurate <code>basePlanIdAndroid</code> after app restart,
                  use the{' '}
                  <a
                    href="https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Google Play Developer API
                  </a>{' '}
                  on your server:
                </p>
                <CodeBlock language="typescript">{`// Server-side API endpoint
// GET https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{packageName}/purchases/subscriptionsv2/tokens/{purchaseToken}`}</CodeBlock>
                <p>
                  Google returns{' '}
                  <code>lineItems[].offerDetails.basePlanId</code>. Map that
                  value to OpenIAP&apos;s <code>basePlanIdAndroid</code> field
                  in your own backend model.
                </p>

                <Callout kind="tip">
                  If you want to simplify server-side verification, consider
                  using{' '}
                  <Link to="/docs/updates/announcements#2025-12-09">
                    IAPKit
                  </Link>{' '}
                  which handles all the complexity for you. Use{' '}
                  <Link to="/docs/features/validation#verify-purchase-with-provider">
                    verifyPurchaseWithProvider
                  </Link>{' '}
                  to verify purchases with minimal setup.
                </Callout>

                <Callout kind="note" title="Related Resources">
                  <ul>
                    <li>
                      <a
                        href="https://developer.android.com/reference/com/android/billingclient/api/Purchase"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Purchase class reference
                      </a>{' '}
                      - Official Android documentation
                    </li>
                    <li>
                      <a
                        href="https://developer.android.com/google/play/billing/compatibility"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        May 2022 subscription changes
                      </a>{' '}
                      - Migration guide for Google Play base plan IDs
                    </li>
                    <li>
                      <a
                        href="https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        subscriptionsv2 API
                      </a>{' '}
                      - Server-side verification
                    </li>
                  </ul>
                </Callout>

                <AnchorLink id="android-select-offer" level="h3">
                  Selecting Specific Offers
                </AnchorLink>
                <p>
                  You can select specific offers (base plan, intro, promo) based
                  on your needs:
                </p>
                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`type OfferType = 'base' | 'introductory' | 'promotional';

const selectOffer = (
  subscription: ProductSubscription,
  offerType: OfferType,
) => {
  const offers = subscription.subscriptionOffers ?? [];

  switch (offerType) {
    case 'base':
      // Android base-plan entries use the base plan ID as their canonical ID.
      return offers.find(
        (offer) => offer.id === offer.basePlanIdAndroid,
      );
    case 'introductory':
      // Find offer with free trial or intro pricing
      return offers.find((offer) =>
        offer.pricingPhasesAndroid?.pricingPhaseList.some(
          (phase) => phase.priceAmountMicros === '0' || phase.recurrenceMode === 2,
        ) ?? false,
      );
    case 'promotional':
      // Find offer with specific tags
      return offers.find((offer) =>
        offer.offerTagsAndroid?.some((tag) => tag.includes('promo')) ?? false,
      );
  }
};

// Purchase with selected offer
const purchaseWithOffer = async (
  subscriptionId: string,
  offerType: OfferType,
) => {
  const subscription = subscriptions.find((s) => s.id === subscriptionId);
  if (!subscription) return;

  const selectedOffer = selectOffer(subscription, offerType);
  if (!selectedOffer) {
    console.error('Selected offer not found');
    return;
  }
  if (!selectedOffer.offerTokenAndroid) {
    console.error('Selected offer has no Android offer token');
    return;
  }

  await requestPurchase({
    request: {
      apple: { sku: subscriptionId },
      google: {
        skus: [subscriptionId],
        subscriptionOffers: [{
          sku: subscriptionId,
          offerToken: selectedOffer.offerTokenAndroid,
        }],
      },
    },
    type: 'subs',
  });
};`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`// Android-only - use Kotlin for Android implementation`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`enum class OfferType { Base, Introductory, Promotional }

fun selectOffer(
    subscription: ProductSubscriptionAndroid,
    offerType: OfferType
): SubscriptionOffer? {
    val offers = subscription.subscriptionOffers ?: return null

    return when (offerType) {
        OfferType.Base -> offers.find { it.id == it.basePlanIdAndroid }
        OfferType.Introductory -> offers.find { offer ->
            offer.pricingPhasesAndroid?.pricingPhaseList?.any { phase ->
                phase.priceAmountMicros == "0" || phase.recurrenceMode == 2
            } == true
        }
        OfferType.Promotional -> offers.find { offer ->
            offer.offerTagsAndroid?.any { it.contains("promo", true) } == true
        }
    }
}

// Purchase with selected offer
suspend fun purchaseWithOffer(
    subscriptionId: String,
    offerType: OfferType
) {
    val subscription = iapStore.subscriptions.value
        .filterIsInstance<ProductSubscriptionAndroid>()
        .find { it.id == subscriptionId }
        ?: return

    val selectedOffer = selectOffer(subscription, offerType)
        ?: run {
            println("Selected offer not found")
            return
        }

    val props = RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Subscription(
            RequestSubscriptionPropsByPlatforms(
                google = RequestSubscriptionAndroidProps(
                    skus = listOf(subscriptionId),
                    subscriptionOffers = listOf(
                        AndroidSubscriptionOfferInput(
                            sku = subscriptionId,
                            offerToken = selectedOffer.offerTokenAndroid ?: return
                        )
                    )
                )
            )
        ),
        type = ProductQueryType.Subs
    )

    iapStore.requestPurchase(props)
}`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`enum class OfferType { Base, Introductory, Promotional }

fun selectOffer(
    subscription: ProductSubscriptionAndroid,
    offerType: OfferType
): SubscriptionOffer? {
    val offers = subscription.subscriptionOffers ?: return null

    return when (offerType) {
        OfferType.Base -> offers.find { it.id == it.basePlanIdAndroid }
        OfferType.Introductory -> offers.find { offer ->
            offer.pricingPhasesAndroid?.pricingPhaseList?.any { phase ->
                phase.priceAmountMicros == "0" || phase.recurrenceMode == 2
            } == true
        }
        OfferType.Promotional -> offers.find { offer ->
            offer.offerTagsAndroid?.any { it.contains("promo", true) } == true
        }
    }
}

// Purchase with selected offer
suspend fun purchaseWithOffer(
    subscriptionId: String,
    offerType: OfferType
) {
    val result = kmpIAP.fetchProducts(
        ProductRequest(listOf(subscriptionId), ProductQueryType.Subs)
    )
    val subscription = (result as? FetchProductsResultSubscriptions)
        ?.value
        .orEmpty()
        .filterIsInstance<ProductSubscriptionAndroid>()
        .find { it.id == subscriptionId }
        ?: return

    val selectedOffer = selectOffer(subscription, offerType)
        ?: run {
            println("Selected offer not found")
            return
        }

    val props = RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Subscription(
            RequestSubscriptionPropsByPlatforms(
                google = RequestSubscriptionAndroidProps(
                    skus = listOf(subscriptionId),
                    subscriptionOffers = listOf(
                        AndroidSubscriptionOfferInput(
                            sku = subscriptionId,
                            offerToken = selectedOffer.offerTokenAndroid ?: return
                        )
                    )
                )
            )
        ),
        type = ProductQueryType.Subs
    )

    kmpIAP.requestPurchase(props)
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`enum OfferType { base, introductory, promotional }

SubscriptionOffer? selectOffer(
  ProductSubscriptionAndroid subscription,
  OfferType offerType,
) {
  final offers = subscription.subscriptionOffers;
  if (offers == null) return null;

  for (final offer in offers) {
    final matches = switch (offerType) {
      OfferType.base => offer.id == offer.basePlanIdAndroid,
      OfferType.introductory => offer.pricingPhasesAndroid?.pricingPhaseList.any(
          (phase) => phase.priceAmountMicros == '0' || phase.recurrenceMode == 2,
        ) ?? false,
      OfferType.promotional =>
        offer.offerTagsAndroid?.any((tag) => tag.contains('promo')) ?? false,
    };
    if (matches) return offer;
  }
  return null;
}

// Purchase with selected offer
Future<void> purchaseWithOffer(
  String subscriptionId,
  OfferType offerType,
) async {
  final subscriptions = await iap.fetchProducts<ProductSubscriptionAndroid>(
    skus: [subscriptionId],
    type: ProductQueryType.Subs,
  );
  final subscription = subscriptions.firstWhere(
    (s) => s.id == subscriptionId,
  );

  final selectedOffer = selectOffer(subscription, offerType);
  if (selectedOffer == null) {
    print('Selected offer not found');
    return;
  }
  final offerToken = selectedOffer.offerTokenAndroid;
  if (offerToken == null) return;

  await iap.requestPurchase(
    RequestPurchaseProps.subs((
      apple: null,
      google: RequestSubscriptionAndroidProps(
        skus: [subscriptionId],
        subscriptionOffers: [
          AndroidSubscriptionOfferInput(
            sku: subscriptionId,
            offerToken: offerToken,
          ),
        ],
      ),
    )),
  );
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;
using System.Linq;

public enum OfferType
{
    Base,
    Introductory,
    Promotional,
}

SubscriptionOffer? SelectOffer(
    ProductSubscriptionAndroid subscription,
    OfferType offerType)
{
    var offers = subscription.SubscriptionOffers;
    if (offers is null)
    {
        return null;
    }

    return offerType switch
    {
        OfferType.Base =>
            offers.FirstOrDefault(offer =>
                offer.Id == offer.BasePlanIdAndroid),
        OfferType.Introductory =>
            offers.FirstOrDefault(offer =>
                offer.PricingPhasesAndroid?.PricingPhaseList?.Any(phase =>
                    phase.PriceAmountMicros == "0" || phase.RecurrenceMode == 2) == true),
        OfferType.Promotional =>
            offers.FirstOrDefault(offer =>
                offer.OfferTagsAndroid?.Any(tag =>
                    tag.Contains("promo", StringComparison.OrdinalIgnoreCase)) == true),
        _ => null,
    };
}

// Purchase with selected offer.
async Task PurchaseWithOfferAsync(
    string subscriptionId,
    ProductSubscriptionAndroid subscription,
    OfferType offerType)
{
    var selectedOffer = SelectOffer(subscription, offerType);
    if (selectedOffer is null)
    {
        Console.WriteLine("Selected offer not found");
        return;
    }
    if (selectedOffer.OfferTokenAndroid is not { } offerToken)
    {
        Console.WriteLine("Selected offer has no Android offer token");
        return;
    }

    await OpenIapClient.Mutation.RequestPurchaseAsync(new RequestPurchaseProps
    {
        Type = ProductQueryType.Subs,
        RequestSubscription = new RequestSubscriptionPropsByPlatforms
        {
            Google = new RequestSubscriptionAndroidProps
            {
                Skus = new[] { subscriptionId },
                SubscriptionOffers = new[]
                {
                    new AndroidSubscriptionOfferInput
                    {
                        Sku = subscriptionId,
                        OfferToken = offerToken,
                    },
                },
            },
        },
    });
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`enum OfferType { BASE, INTRODUCTORY, PROMOTIONAL }

func select_offer(subscription: Types.ProductSubscriptionAndroid, offer_type: int) -> Types.SubscriptionOffer:
    var offers = subscription.subscription_offers
    if not offers:
        return null

    match offer_type:
        OfferType.BASE:
            for offer in offers:
                if offer.id == offer.base_plan_id_android:
                    return offer
            return null

        OfferType.INTRODUCTORY:
            for offer in offers:
                if not offer.pricing_phases_android:
                    continue
                for phase in offer.pricing_phases_android.pricing_phase_list:
                    if phase.price_amount_micros == "0" or phase.recurrence_mode == 2:
                        return offer
            return null

        OfferType.PROMOTIONAL:
            for offer in offers:
                for tag in offer.offer_tags_android:
                    if "promo" in tag.to_lower():
                        return offer
            return null

    return null

# Purchase with selected offer
func purchase_with_offer(subscription_id: String, offer_type: int) -> void:
    var request = Types.ProductRequest.new()
    request.skus.assign([subscription_id])
    request.type = Types.ProductQueryType.SUBS
    var subscriptions = await iap.fetch_products(request)

    var subscription = null
    for s in subscriptions:
        if s.id == subscription_id:
            subscription = s
            break

    var selected_offer = select_offer(subscription, offer_type)
    if not selected_offer or not selected_offer.offer_token_android:
        print("Selected offer not found")
        return

    var props = Types.RequestPurchaseProps.new()
    props.request_subscription = Types.RequestSubscriptionPropsByPlatforms.new()
    props.request_subscription.google = Types.RequestSubscriptionAndroidProps.new()
    props.request_subscription.google.skus.assign([subscription_id])
    var offer_input = Types.AndroidSubscriptionOfferInput.new()
    offer_input.sku = subscription_id
    offer_input.offer_token = selected_offer.offer_token_android
    props.request_subscription.google.subscription_offers.assign([offer_input])
    props.type = Types.ProductQueryType.SUBS

    await iap.request_purchase(props)`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>
              </>
            ),
          }}
        </PlatformTabs>
      </section>

      <section>
        <AnchorLink id="handling-subscription" level="h2">
          Handling Subscription
        </AnchorLink>
        <p>
          After a successful subscription purchase, you need to handle the
          subscription lifecycle including verification, status checking, and
          renewal management.
        </p>

        <AnchorLink id="ios-vs-android" level="h3">
          iOS vs Android
        </AnchorLink>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Aspect</th>
              <th>iOS</th>
              <th>Android</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Purchase Data</td>
              <td>
                Can get purchase data from <code>Transaction.all</code>{' '}
                (including expired). Client can check expiry/renewal info.
              </td>
              <td>
                Client cannot access expiry time. Must use Google Play Developer
                API for subscription status.
              </td>
            </tr>
            <tr>
              <td>Cancellation Status</td>
              <td>
                <code>renewalInfo.willAutoRenew</code> available client-side
              </td>
              <td>
                No client-side API. Must use Google Play Developer API to detect
                cancellation.
              </td>
            </tr>
            <tr>
              <td>Server Validation</td>
              <td>Recommended for security</td>
              <td>
                <strong>Mandatory</strong> for proper subscription management
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink id="subscription-scenarios" level="h3">
          Subscription Scenarios
        </AnchorLink>
        <p>
          Understanding how subscriptions behave in different scenarios is
          crucial for proper implementation:
        </p>

        <h4>Cancellation Scenario</h4>
        <div
          style={{
            background: 'var(--bg-secondary)',
            padding: '1rem',
            borderRadius: '0.5rem',
            marginBottom: '1rem',
          }}
        >
          <ol style={{ margin: 0, paddingLeft: '1.5rem' }}>
            <li>User cancels subscription on Day 1</li>
            <li>
              Subscription remains valid until Day 30 (end of billing period)
            </li>
            <li>
              <Link to="/docs/apis/get-available-purchases">
                <code>getAvailablePurchases()</code>
              </Link>{' '}
              still returns this purchase
            </li>
            <li>
              iOS: <code>renewalInfo.willAutoRenew = false</code> (client-side)
              <br />
              Android: Must check via Google Play Developer API (server-side
              only)
            </li>
          </ol>
        </div>

        <h4>Restore Purchase Scenarios</h4>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>Day 15</strong> (still valid)
              </td>
              <td>Purchase returned, access granted until Day 30 ✓</td>
            </tr>
            <tr>
              <td>
                <strong>Day 35</strong> (expired)
              </td>
              <td>
                iOS: <code>currentEntitlements</code> returns empty
                <br />
                Android: <code>queryPurchases</code> returns empty
                <br />
                No access granted ✓
              </td>
            </tr>
          </tbody>
        </table>

        <h4>Refund Scenario (Tricky Case)</h4>
        <Callout kind="warning">
          <p>When a user requests and receives a refund:</p>
          <ol>
            <li>User purchases subscription</li>
            <li>User requests refund from Apple/Google</li>
            <li>Refund is approved</li>
            <li>
              <Link to="/docs/apis/get-available-purchases">
                <code>getAvailablePurchases()</code>
              </Link>{' '}
              may still return the purchase temporarily
            </li>
          </ol>
          <p>
            <strong>Without server validation:</strong> App grants access ✗
            (incorrect - refunded!)
            <br />
            <strong>With server validation:</strong> Server detects refund →
            denies access ✓
          </p>
        </Callout>

        <AnchorLink id="when-to-validate" level="h3">
          When to Validate
        </AnchorLink>
        <p>Server-side validation is needed:</p>
        <ul>
          <li>
            <strong>After purchase</strong> - Verify the purchase with a trusted
            verifier: your backend, or a verification service such as IAPKit
            through{' '}
            <Link to="/docs/features/validation#verify-purchase-with-provider">
              verifyPurchaseWithProvider
            </Link>
            . <Link to="/docs/features/validation">Validation</Link> compares
            the options.
          </li>
          <li>
            <strong>On restore</strong> - Check current status
            (active/cancelled/refunded/expired). See{' '}
            <a href="#check-subscription-status">Check Subscription Status</a>{' '}
            for platform-specific implementation details.
          </li>
          <li>
            <strong>Periodically</strong> - Detect refunds and cancellations for
            active subscriptions
          </li>
        </ul>

        <Callout kind="important" title="Android Limitation">
          <p>
            While{' '}
            <Link to="/docs/apis/get-available-purchases">
              <code>getAvailablePurchases()</code>
            </Link>{' '}
            can retrieve purchase history, Android clients cannot access expiry
            time, cancellation status, or refund information. For complete
            subscription management, consider:
          </p>
          <ul>
            <li>
              <a
                href="https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Play Developer API
              </a>{' '}
              - Get expiry, renewal dates, grace periods
            </li>
            <li>
              <a
                href="https://developer.android.com/google/play/billing/getting-ready#configure-rtdn"
                target="_blank"
                rel="noopener noreferrer"
              >
                RTDN (Real-time Developer Notifications)
              </a>{' '}
              - Instant updates on renewals, cancellations, refunds
            </li>
            <li>
              Server-side purchase records - Track subscription state history
            </li>
          </ul>
        </Callout>

        <AnchorLink id="verify-subscription" level="h3">
          Verify Subscription
        </AnchorLink>
        <p>
          Always verify subscription purchases with your backend or IAPKit
          before granting access to premium content.
        </p>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`import type { Purchase } from 'expo-iap';
import { Platform } from 'react-native';

const verifySubscription = async (purchase: Purchase) => {
  // yourBackend is your authenticated networking client.
  const result = await yourBackend.verifySubscription({
    platform: Platform.OS,
    productId: purchase.productId,
    purchaseToken: purchase.purchaseToken,
  });

  if (result.isValid) {
    // Grant premium access
    return true;
  }
  return false;
};`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP

func verifySubscription(_ purchase: PurchaseIOS) async -> Bool {
    do {
        return try await yourBackend.verifyAppleSubscription(
            productId: purchase.productId,
            jws: purchase.purchaseToken ?? ""
        )
    } catch {
        print("Verification error: \\(error.localizedDescription)")
        return false
    }
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`import dev.hyo.openiap.*

suspend fun verifySubscription(purchase: PurchaseAndroid): Boolean {
    return try {
        yourBackend.verifyGoogleSubscription(
            productId = purchase.productId,
            purchaseToken = requireNotNull(purchase.purchaseToken)
        )
    } catch (e: Exception) {
        println("Verification error: \${e.message}")
        false
    }
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.openiap.*

suspend fun verifySubscription(purchase: PurchaseAndroid): Boolean {
    return try {
        yourBackend.verifyGoogleSubscription(
            productId = purchase.productId,
            purchaseToken = requireNotNull(purchase.purchaseToken)
        )
    } catch (e: Exception) {
        println("Verification error: \${e.message}")
        false
    }
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

Future<bool> verifySubscription(Purchase purchase) async {
  try {
    return await yourBackend.verifySubscription(
      productId: purchase.productId,
      purchaseToken: purchase.purchaseToken,
    );
  } catch (e) {
    print('Verification error: $e');
    return false;
  }
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using System;

async Task<bool> VerifySubscriptionAsync(PurchaseAndroid purchase)
{
    try
    {
        return await VerifyOnServerAsync(
            purchaseToken: purchase.PurchaseToken ?? "",
            productId: purchase.ProductId);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"Verification error: {ex.Message}");
        return false;
    }
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`func verify_subscription(purchase: Dictionary) -> bool:
    # your_backend is your authenticated HTTP client/autoload.
    var result = await your_backend.verify_subscription({
        "productId": purchase.get("productId", ""),
        "purchaseToken": purchase.get("purchaseToken", ""),
        "platform": OS.get_name()
    })
    return result.get("isValid", false)`}</CodeBlock>
            ),
          }}
        </LanguageTabs>

        <AnchorLink id="check-active-subscriptions" level="h3">
          Check Active Subscriptions
        </AnchorLink>
        <p>Check if the user has an active subscription to determine access.</p>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`import { getActiveSubscriptions, hasActiveSubscriptions } from 'expo-iap';

// Check if user has any active subscription
const hasActive = await hasActiveSubscriptions();
if (hasActive) {
  console.log('User has premium access');
}

// Get all active subscriptions
const activeSubscriptions = await getActiveSubscriptions();
activeSubscriptions.forEach((sub) => {
  console.log('Active subscription:', sub.productId);
  console.log('Expires:', sub.expirationDateIOS);
});`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP

let iapStore = OpenIapStore()

// Check if user has any active subscription
let hasActive = try await iapStore.hasActiveSubscriptions()
if hasActive {
    print("User has premium access")
}

// Get all active subscriptions
try await iapStore.getActiveSubscriptions()
let activeSubscriptions = iapStore.activeSubscriptions
for subscription in activeSubscriptions {
    print("Active subscription: \\(subscription.productId)")
    if let expiration = subscription.expirationDateIOS {
        print("Expires: \\(expiration)")
    }
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`import dev.hyo.openiap.store.OpenIapStore

// Check if user has any active subscription
val hasActive = iapStore.hasActiveSubscriptions()
if (hasActive) {
    println("User has premium access")
}

// Get all active subscriptions
val activeSubscriptions = iapStore.getActiveSubscriptions()
activeSubscriptions.forEach { subscription ->
    println("Active subscription: \${subscription.productId}")
    subscription.expirationDateIOS?.let { expiration ->
        println("Expires: $expiration")
    }
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP

// Check if user has any active subscription
val hasActive = kmpIAP.hasActiveSubscriptions()
if (hasActive) {
    println("User has premium access")
}

// Get all active subscriptions
val activeSubscriptions = kmpIAP.getActiveSubscriptions()
activeSubscriptions.forEach { subscription ->
    println("Active subscription: \${subscription.productId}")
    subscription.expirationDateIOS?.let { expiration ->
        println("Expires: $expiration")
    }
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

final iap = FlutterInappPurchase.instance;

// Check if user has any active subscription
final hasActive = await iap.hasActiveSubscriptions();
if (hasActive) {
  print('User has premium access');
}

// Get all active subscriptions
final activeSubscriptions = await iap.getActiveSubscriptions();
for (final subscription in activeSubscriptions) {
  print('Active subscription: \${subscription.productId}');
  if (subscription.expirationDateIOS != null) {
    print('Expires: \${subscription.expirationDateIOS}');
  }
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;

// Check if user has any active subscription
var hasActive = await OpenIapClient.Query.HasActiveSubscriptionsAsync();
if (hasActive)
{
    Console.WriteLine("User has premium access");
}

// Get all active subscriptions
var activeSubscriptions =
    await OpenIapClient.Query.GetActiveSubscriptionsAsync();

foreach (var subscription in activeSubscriptions)
{
    Console.WriteLine($"Active subscription: {subscription.ProductId}");
    if (subscription.ExpirationDateIOS is double expiration)
    {
        Console.WriteLine($"Expires: {expiration}");
    }
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`# Check if user has any active subscription
var has_active = await iap.has_active_subscriptions()
if has_active:
    print("User has premium access")

# Get all active subscriptions
var active_subscriptions = await iap.get_active_subscriptions()
for subscription in active_subscriptions:
    print("Active subscription: %s" % subscription.product_id)
    if subscription.expiration_date_ios:
        print("Expires: %s" % subscription.expiration_date_ios)`}</CodeBlock>
            ),
            web: (
              <CodeBlock
                language="typescript"
                children={WEB_ACTIVE_SUBSCRIPTIONS}
              />
            ),
            rust: (
              <CodeBlock
                language="rust"
                children={WINDOWS_ACTIVE_SUBSCRIPTIONS}
              />
            ),
          }}
        </LanguageTabs>

        <AnchorLink id="check-subscription-status" level="h3">
          Check Subscription Status (Active/Cancelled/Refunded/Expired)
        </AnchorLink>
        <p>
          After restoring purchases or checking subscriptions, you need to
          determine the current status. Each platform handles this differently.
        </p>

        <PlatformTabs>
          {{
            ios: (
              <>
                <h4>
                  iOS: Using{' '}
                  <Link to="/docs/types/ios/subscription-status-ios">
                    subscriptionStatusIOS
                  </Link>
                </h4>
                <p>
                  iOS provides detailed subscription status through{' '}
                  <Link to="/docs/apis/ios/subscription-status-ios">
                    <code>subscriptionStatusIOS()</code>
                  </Link>{' '}
                  which returns the StoreKit 2 subscription state.
                </p>

                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>State</th>
                      <th>Description</th>
                      <th>User Access</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>subscribed</code>
                      </td>
                      <td>Active subscription</td>
                      <td>✅ Grant access</td>
                    </tr>
                    <tr>
                      <td>
                        <code>expired</code>
                      </td>
                      <td>Subscription has expired</td>
                      <td>❌ Deny access</td>
                    </tr>
                    <tr>
                      <td>
                        <code>revoked</code>
                      </td>
                      <td>Refunded by Apple</td>
                      <td>❌ Deny access</td>
                    </tr>
                    <tr>
                      <td>
                        <code>inGracePeriod</code>
                      </td>
                      <td>Billing failed but grace period active</td>
                      <td>✅ Grant access (temporary)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>inBillingRetryPeriod</code>
                      </td>
                      <td>Billing retry in progress</td>
                      <td>❌ No access until the renewal succeeds</td>
                    </tr>
                  </tbody>
                </table>

                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`import { subscriptionStatusIOS, getActiveSubscriptions } from 'expo-iap';

// Method 1: Using subscriptionStatusIOS for detailed state
const checkSubscriptionStatus = async (sku: string) => {
  const statuses = await subscriptionStatusIOS(sku);

  // Family Sharing can return several; any one of them can grant access.
  let denied = { hasAccess: false, status: 'unknown' };
  for (const status of statuses) {
    switch (status.state) {
      case 'subscribed':
        console.log('✅ Active subscription');
        return { hasAccess: true, status: 'active' };

      case 'expired':
        console.log('❌ Subscription expired');
        denied = { hasAccess: false, status: 'expired' };
        break;

      case 'revoked':
        console.log('💰 Subscription was refunded');
        denied = { hasAccess: false, status: 'refunded' };
        break;

      case 'inGracePeriod':
        console.log('⚠️ Billing issue - grace period active');
        return { hasAccess: true, status: 'grace_period' };

      case 'inBillingRetryPeriod':
        console.log('🔄 Billing retry in progress');
        denied = { hasAccess: false, status: 'billing_retry' };
        break;
    }
  }

  return denied;
};

// Method 2: Using ActiveSubscription for quick checks
const checkFromActiveSubscriptions = async () => {
  const subs = await getActiveSubscriptions();

  for (const sub of subs) {
    const renewalInfo = sub.renewalInfoIOS;

    // Check if cancelled (will not auto-renew)
    const isCancelled = renewalInfo?.willAutoRenew === false;

    // Check expiration reason
    // Values: "VOLUNTARY", "BILLING_ERROR", "DID_NOT_AGREE_TO_PRICE_INCREASE", "PRODUCT_NOT_AVAILABLE"
    const expirationReason = renewalInfo?.expirationReason;

    // Check if expired
    const isExpired = sub.expirationDateIOS
      ? sub.expirationDateIOS < Date.now()
      : false;

    console.log(\`Product: \${sub.productId}\`);
    console.log(\`  Active: \${sub.isActive}\`);
    console.log(\`  Cancelled: \${isCancelled}\`);
    console.log(\`  Expired: \${isExpired}\`);
    if (expirationReason) {
      console.log(\`  Expiration Reason: \${expirationReason}\`);
    }
  }
};`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`import OpenIAP

let iapStore = OpenIapStore()

// Method 1: Using subscriptionStatusIOS for detailed state
func checkSubscriptionStatus(sku: String) async throws -> (hasAccess: Bool, status: String) {
    let statuses = try await iapStore.subscriptionStatusIOS(sku: sku)

    // Family Sharing can return several; any one of them can grant access.
    var denied = "unknown"
    for status in statuses {
        switch status.state {
        case "subscribed":
            print("✅ Active subscription")
            return (true, "active")

        case "expired":
            print("❌ Subscription expired")
            denied = "expired"

        case "revoked":
            print("💰 Subscription was refunded")
            denied = "refunded"

        case "inGracePeriod":
            print("⚠️ Billing issue - grace period active")
            return (true, "grace_period")

        case "inBillingRetryPeriod":
            print("🔄 Billing retry in progress")
            denied = "billing_retry"

        default:
            continue
        }
    }

    return (false, denied)
}

// Method 2: Using ActiveSubscription for quick checks
func checkFromActiveSubscriptions() async throws {
    try await iapStore.getActiveSubscriptions()
    let subs = iapStore.activeSubscriptions

    for sub in subs {
        let renewalInfo = sub.renewalInfoIOS

        // Check if cancelled (will not auto-renew)
        let isCancelled = renewalInfo?.willAutoRenew == false

        // Check expiration reason
        let expirationReason = renewalInfo?.expirationReason

        // Check if expired
        let isExpired: Bool
        if let expiry = sub.expirationDateIOS {
            isExpired = expiry < Double(Date().timeIntervalSince1970 * 1000)
        } else {
            isExpired = false
        }

        print("Product: \\(sub.productId)")
        print("  Active: \\(sub.isActive)")
        print("  Cancelled: \\(isCancelled)")
        print("  Expired: \\(isExpired)")
        if let reason = expirationReason {
            print("  Expiration Reason: \\(reason)")
        }
    }
}`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*

// Note: subscriptionStatusIOS is iOS-only
// For KMP iOS target:
suspend fun checkSubscriptionStatus(sku: String): Pair<Boolean, String> {
    val statuses = kmpIAP.subscriptionStatusIOS(sku = sku)

    // Family Sharing can return several; any one of them can grant access.
    var denied = "unknown"
    for (status in statuses) {
        when (status.state) {
            "subscribed" -> {
                println("✅ Active subscription")
                return true to "active"
            }
            "expired" -> {
                println("❌ Subscription expired")
                denied = "expired"
            }
            "revoked" -> {
                println("💰 Subscription was refunded")
                denied = "refunded"
            }
            "inGracePeriod" -> {
                println("⚠️ Billing issue - grace period active")
                return true to "grace_period"
            }
            "inBillingRetryPeriod" -> {
                println("🔄 Billing retry in progress")
                denied = "billing_retry"
            }
        }
    }

    return false to denied
}

// Using ActiveSubscription for quick checks (works on iOS)
suspend fun checkFromActiveSubscriptions() {
    val subs = kmpIAP.getActiveSubscriptions()

    for (sub in subs) {
        val renewalInfo = sub.renewalInfoIOS

        // Check if cancelled
        val isCancelled = renewalInfo?.willAutoRenew == false

        // Check expiration reason
        val expirationReason = renewalInfo?.expirationReason

        // Check if expired
        val isExpired = sub.expirationDateIOS?.let {
            it < System.currentTimeMillis()
        } ?: false

        println("Product: \${sub.productId}")
        println("  Active: \${sub.isActive}")
        println("  Cancelled: $isCancelled")
        println("  Expired: $isExpired")
        expirationReason?.let { println("  Expiration Reason: $it") }
    }
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

final iap = FlutterInappPurchase.instance;

// Method 1: Using subscriptionStatusIOS for detailed state
Future<Map<String, dynamic>> checkSubscriptionStatus(String sku) async {
  final statuses = await iap.subscriptionStatusIOS(sku);

  // Family Sharing can return several; any one of them can grant access.
  var denied = 'unknown';
  for (final status in statuses) {
    switch (status.state) {
      case 'subscribed':
        print('✅ Active subscription');
        return {'hasAccess': true, 'status': 'active'};

      case 'expired':
        print('❌ Subscription expired');
        denied = 'expired';

      case 'revoked':
        print('💰 Subscription was refunded');
        denied = 'refunded';

      case 'inGracePeriod':
        print('⚠️ Billing issue - grace period active');
        return {'hasAccess': true, 'status': 'grace_period'};

      case 'inBillingRetryPeriod':
        print('🔄 Billing retry in progress');
        denied = 'billing_retry';
    }
  }

  return {'hasAccess': false, 'status': denied};
}

// Method 2: Using ActiveSubscription for quick checks
Future<void> checkFromActiveSubscriptions() async {
  final subs = await iap.getActiveSubscriptions();

  for (final sub in subs) {
    final renewalInfo = sub.renewalInfoIOS;

    // Check if cancelled
    final isCancelled = renewalInfo?.willAutoRenew == false;

    // Check expiration reason
    final expirationReason = renewalInfo?.expirationReason;

    // Check if expired
    final isExpired = sub.expirationDateIOS != null
        ? sub.expirationDateIOS! < DateTime.now().millisecondsSinceEpoch
        : false;

    print('Product: \${sub.productId}');
    print('  Active: \${sub.isActive}');
    print('  Cancelled: $isCancelled');
    print('  Expired: $isExpired');
    if (expirationReason != null) {
      print('  Expiration Reason: $expirationReason');
    }
  }
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;

// Note: subscriptionStatusIOS is iOS-only.
async Task<(bool IsActive, string Status)> CheckSubscriptionStatusAsync(string sku)
{
    var statuses = await OpenIapClient.Query.SubscriptionStatusIOSAsync(sku);

    // Family Sharing can return several; any one of them can grant access.
    var denied = "unknown";
    foreach (var status in statuses)
    {
        switch (status.State)
        {
            case "subscribed":
                Console.WriteLine("Active subscription");
                return (true, "active");
            case "expired":
                Console.WriteLine("Subscription expired");
                denied = "expired";
                break;
            case "revoked":
                Console.WriteLine("Subscription was refunded");
                denied = "refunded";
                break;
            case "inGracePeriod":
                Console.WriteLine("Billing issue - grace period active");
                return (true, "grace_period");
            case "inBillingRetryPeriod":
                Console.WriteLine("Billing retry in progress");
                denied = "billing_retry";
                break;
        }
    }

    return (false, denied);
}

// Using ActiveSubscription for quick checks.
async Task CheckFromActiveSubscriptionsAsync()
{
    var subscriptions = await OpenIapClient.Query.GetActiveSubscriptionsAsync();
    var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    foreach (var subscription in subscriptions)
    {
        var renewalInfo = subscription.RenewalInfoIOS;
        var isCancelled = renewalInfo?.WillAutoRenew == false;
        var expirationReason = renewalInfo?.ExpirationReason;
        var isExpired = subscription.ExpirationDateIOS is double expiration &&
            expiration < now;

        Console.WriteLine($"Product: {subscription.ProductId}");
        Console.WriteLine($"  Active: {subscription.IsActive}");
        Console.WriteLine($"  Cancelled: {isCancelled}");
        Console.WriteLine($"  Expired: {isExpired}");
        if (expirationReason is not null)
        {
            Console.WriteLine($"  Expiration Reason: {expirationReason}");
        }
    }
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`# Method 1: Using subscription_status_ios for detailed state
func check_subscription_status(sku: String) -> Dictionary:
    var statuses = await iap.subscription_status_ios(sku)

    # Family Sharing can return several; any one of them can grant access.
    var denied = "unknown"
    for status in statuses:
        match status.state:
            "subscribed":
                print("Active subscription")
                return {"has_access": true, "status": "active"}

            "expired":
                print("Subscription expired")
                denied = "expired"

            "revoked":
                print("Subscription was refunded")
                denied = "refunded"

            "inGracePeriod":
                print("Billing issue - grace period active")
                return {"has_access": true, "status": "grace_period"}

            "inBillingRetryPeriod":
                print("Billing retry in progress")
                denied = "billing_retry"

    return {"has_access": false, "status": denied}

# Method 2: Using ActiveSubscription for quick checks
func check_from_active_subscriptions() -> void:
    var subs = await iap.get_active_subscriptions()

    for sub in subs:
        var renewal_info = sub.renewal_info_ios

        # Check if cancelled (will not auto-renew)
        var is_cancelled = renewal_info.will_auto_renew == false if renewal_info else false

        # Check expiration reason
        var expiration_reason = renewal_info.expiration_reason if renewal_info else ""

        # Check if expired
        var is_expired = false
        if sub.expiration_date_ios:
            is_expired = sub.expiration_date_ios < Time.get_unix_time_from_system() * 1000

        print("Product: %s" % sub.product_id)
        print("  Active: %s" % sub.is_active)
        print("  Cancelled: %s" % is_cancelled)
        print("  Expired: %s" % is_expired)
        if expiration_reason:
            print("  Expiration Reason: %s" % expiration_reason)`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <p>
                  For the complete list of subscription state values and
                  expiration reasons, see{' '}
                  <Link to="/docs/types/ios/subscription-status-ios">
                    SubscriptionStatusIOS
                  </Link>{' '}
                  in the Types reference.
                </p>
              </>
            ),
            android: (
              <>
                <h4>Android: Limited Client-Side Information</h4>
                <Callout kind="important">
                  Android's Play Billing Library does not expose subscription
                  status details (expiry, cancellation, refund) to the client.
                  You must use server-side validation.
                </Callout>

                <p>
                  On Android, client-side checks are limited to verifying if a
                  purchase exists. For full subscription status, use:
                </p>

                <ul>
                  <li>
                    <strong>Google Play Developer API</strong> - Server-side API
                    to check expiry, cancellation, refund status
                  </li>
                  <li>
                    <strong>RTDN (Real-time Developer Notifications)</strong> -
                    Webhooks for instant subscription event updates
                  </li>
                </ul>

                <LanguageTabs>
                  {{
                    typescript: (
                      <CodeBlock language="typescript">{`import { getAvailablePurchases } from 'expo-iap';

// Client-side: Can only check if purchase exists
const checkAndroidSubscription = async () => {
  const purchases = await getAvailablePurchases();

  const subscriptionPurchases = purchases.filter(
    (p) => p.productId.includes('subscription')
  );

  if (subscriptionPurchases.length === 0) {
    console.log('No subscription purchases found');
    return { hasAccess: false };
  }

  // ⚠️ Purchase exists, but we can't determine:
  // - If it's expired
  // - If it's been refunded
  // - If it's cancelled
  // Must verify on server for accurate status

  const purchase = subscriptionPurchases[0];
  console.log('Purchase found:', purchase.productId);

  // Send purchaseToken to your server for verification; do not log it.
  const serverResult = await fetch('https://your-server.com/api/verify-android', {
    method: 'POST',
    body: JSON.stringify({
      purchaseToken: purchase.purchaseToken,
      productId: purchase.productId,
      packageName:
        'packageNameAndroid' in purchase ? purchase.packageNameAndroid : null,
    }),
  }).then(res => res.json());

  // Server response should include:
  // - expiryTimeMillis
  // - cancelReason (0=user, 1=system, 2=replaced, 3=developer)
  // - paymentState
  // - acknowledgementState

  return {
    hasAccess: serverResult.isActive,
    status: serverResult.status,
    expiresAt: serverResult.expiryTimeMillis,
  };
};`}</CodeBlock>
                    ),
                    swift: (
                      <CodeBlock language="swift">{`// Android-only - see Kotlin implementation`}</CodeBlock>
                    ),
                    kotlin: (
                      <CodeBlock language="kotlin">{`import dev.hyo.openiap.*
import dev.hyo.openiap.store.OpenIapStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// Client-side: Can only check if purchase exists
suspend fun checkAndroidSubscription(): Map<String, Any> {
    val purchases = iapStore.getAvailablePurchases(null)

    val subscriptionPurchases = purchases.filter {
        it.productId.contains("subscription")
    }

    if (subscriptionPurchases.isEmpty()) {
        println("No subscription purchases found")
        return mapOf("hasAccess" to false)
    }

    // ⚠️ Purchase exists, but client cannot determine:
    // - If it's expired
    // - If it's been refunded
    // - If it's cancelled
    // Must verify on server for accurate status

    val purchase = subscriptionPurchases.first()
    println("Purchase found: \${purchase.productId}")

    // Send purchaseToken to your server for verification; do not log it.
    val serverResult = withContext(Dispatchers.IO) {
        verifyOnServer(
            purchaseToken = purchase.purchaseToken ?: "",
            productId = purchase.productId,
            packageName = (purchase as? PurchaseAndroid)?.packageNameAndroid.orEmpty()
        )
    }

    // Server uses Google Play Developer API to get:
    // - expiryTimeMillis
    // - cancelReason (0=user, 1=system, 2=replaced, 3=developer)
    // - paymentState
    // - acknowledgementState

    return mapOf(
        "hasAccess" to serverResult.isActive,
        "status" to serverResult.status,
        "expiresAt" to serverResult.expiryTimeMillis
    )
}`}</CodeBlock>
                    ),
                    kmp: (
                      <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP
import io.github.hyochan.kmpiap.openiap.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// Client-side: Can only check if purchase exists
suspend fun checkAndroidSubscription(): Map<String, Any> {
    val purchases = kmpIAP.getAvailablePurchases()

    val subscriptionPurchases = purchases.filter {
        it.productId.contains("subscription")
    }

    if (subscriptionPurchases.isEmpty()) {
        println("No subscription purchases found")
        return mapOf("hasAccess" to false)
    }

    // ⚠️ Purchase exists, but client cannot determine:
    // - If it's expired
    // - If it's been refunded
    // - If it's cancelled
    // Must verify on server for accurate status

    val purchase = subscriptionPurchases.first()
    println("Purchase found: \${purchase.productId}")

    // Send purchaseToken to your server for verification; do not log it.
    val serverResult = withContext(Dispatchers.IO) {
        verifyOnServer(
            purchaseToken = purchase.purchaseToken ?: "",
            productId = purchase.productId,
            packageName = (purchase as? PurchaseAndroid)?.packageNameAndroid.orEmpty()
        )
    }

    // Server uses Google Play Developer API to get:
    // - expiryTimeMillis
    // - cancelReason (0=user, 1=system, 2=replaced, 3=developer)
    // - paymentState
    // - acknowledgementState

    return mapOf(
        "hasAccess" to serverResult.isActive,
        "status" to serverResult.status,
        "expiresAt" to serverResult.expiryTimeMillis
    )
}`}</CodeBlock>
                    ),
                    dart: (
                      <CodeBlock language="dart">{`import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

final iap = FlutterInappPurchase.instance;

// Client-side: Can only check if purchase exists
Future<Map<String, dynamic>> checkAndroidSubscription() async {
  final purchases = await iap.getAvailablePurchases();

  final subscriptionPurchases = purchases
      .where((p) => p.productId.contains('subscription'))
      .toList();

  if (subscriptionPurchases.isEmpty) {
    print('No subscription purchases found');
    return {'hasAccess': false};
  }

  // ⚠️ Purchase exists, but client cannot determine:
  // - If it's expired
  // - If it's been refunded
  // - If it's cancelled
  // Must verify on server for accurate status

  final purchase = subscriptionPurchases.first;
  print('Purchase found: \${purchase.productId}');

  // Send purchaseToken to your server for verification; do not log it.
  final response = await http.post(
    Uri.parse('https://your-server.com/api/verify-android'),
    body: jsonEncode({
      'purchaseToken': purchase.purchaseToken,
      'productId': purchase.productId,
      'packageName':
          purchase is PurchaseAndroid ? purchase.packageNameAndroid : null,
    }),
  );
  final serverResult = jsonDecode(response.body);

  // Server uses Google Play Developer API to get:
  // - expiryTimeMillis
  // - cancelReason (0=user, 1=system, 2=replaced, 3=developer)
  // - paymentState
  // - acknowledgementState

  return {
    'hasAccess': serverResult['isActive'],
    'status': serverResult['status'],
    'expiresAt': serverResult['expiryTimeMillis'],
  };
}`}</CodeBlock>
                    ),
                    csharp: (
                      <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;
using System;
using System.Linq;

public sealed record SubscriptionAccessResult(
    bool HasAccess,
    string? Status = null,
    double? ExpiresAt = null);

// Client-side: Can only check if purchase exists.
async Task<SubscriptionAccessResult> CheckAndroidSubscriptionAsync(string subscriptionId)
{
    var purchases = await OpenIapClient.Query.GetAvailablePurchasesAsync();
    var purchase = purchases
        .OfType<PurchaseAndroid>()
        .FirstOrDefault(purchase => purchase.ProductId == subscriptionId);

    if (purchase is null)
    {
        Console.WriteLine("No subscription purchases found");
        return new SubscriptionAccessResult(false);
    }

    // Purchase exists, but the client cannot determine expiry/refund/cancel state.
    Console.WriteLine($"Purchase found: {purchase.ProductId}");

    // Send purchaseToken to your server for verification; do not log it.
    var serverResult = await VerifyOnServerAsync(
        purchaseToken: purchase.PurchaseToken ?? "",
        productId: purchase.ProductId,
        packageName: purchase.PackageNameAndroid ?? "");

    // Server uses Google Play Developer API to get expiryTimeMillis,
    // cancelReason, paymentState, and acknowledgementState.
    return new SubscriptionAccessResult(
        HasAccess: serverResult.IsActive,
        Status: serverResult.Status,
        ExpiresAt: serverResult.ExpiryTimeMillis);
}`}</CodeBlock>
                    ),
                    gdscript: (
                      <CodeBlock language="gdscript">{`# Client-side: Can only check if purchase exists
func check_android_subscription() -> Dictionary:
    var purchases = await iap.get_available_purchases()

    var subscription_purchases: Array = []
    for p in purchases:
        if "subscription" in p.product_id:
            subscription_purchases.append(p)

    if subscription_purchases.is_empty():
        print("No subscription purchases found")
        return {"has_access": false}

    # Purchase exists, but client cannot determine:
    # - If it's expired
    # - If it's been refunded
    # - If it's cancelled
    # Must verify on server for accurate status

    var purchase = subscription_purchases[0]
    print("Purchase found: %s" % purchase.product_id)

    # Send purchaseToken to your server for verification; do not log it.
    var http_request = HTTPRequest.new()
    add_child(http_request)
    http_request.request(
        "https://your-server.com/api/verify-android",
        ["Content-Type: application/json"],
        HTTPClient.METHOD_POST,
        JSON.stringify({
            "purchaseToken": purchase.purchase_token,
            "productId": purchase.product_id,
            "packageName": purchase.package_name_android
        })
    )
    var response = await http_request.request_completed
    var server_result = JSON.parse_string(response[3].get_string_from_utf8())

    # Server uses Google Play Developer API to get:
    # - expiryTimeMillis
    # - cancelReason (0=user, 1=system, 2=replaced, 3=developer)
    # - paymentState
    # - acknowledgementState

    return {
        "has_access": server_result["isActive"],
        "status": server_result["status"],
        "expires_at": server_result["expiryTimeMillis"]
    }`}</CodeBlock>
                    ),
                  }}
                </LanguageTabs>

                <h4>Android Cancel Reasons (Server-side)</h4>
                <p>
                  When verifying on server using Google Play Developer API, the{' '}
                  <code>cancelReason</code> field indicates why the subscription
                  ended:
                </p>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Reason</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>0</code>
                      </td>
                      <td>User cancelled</td>
                      <td>User voluntarily cancelled</td>
                    </tr>
                    <tr>
                      <td>
                        <code>1</code>
                      </td>
                      <td>System cancelled</td>
                      <td>Billing error (payment failed)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>2</code>
                      </td>
                      <td>Replaced</td>
                      <td>Subscription replaced by a new one</td>
                    </tr>
                    <tr>
                      <td>
                        <code>3</code>
                      </td>
                      <td>Developer cancelled</td>
                      <td>Cancelled by the developer</td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
          }}
        </PlatformTabs>

        <h4>Summary: Status Check Comparison</h4>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Status</th>
              <th>iOS (Client)</th>
              <th>Android (Client)</th>
              <th>Android (Server)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>Active</strong>
              </td>
              <td>
                <code>state == "subscribed"</code>
              </td>
              <td>Purchase exists ⚠️</td>
              <td>
                <code>expiryTimeMillis {'>'} now</code>
              </td>
            </tr>
            <tr>
              <td>
                <strong>Cancelled</strong>
              </td>
              <td>
                <code>willAutoRenew == false</code>
              </td>
              <td>Not available ❌</td>
              <td>
                <code>cancelReason</code> is set
              </td>
            </tr>
            <tr>
              <td>
                <strong>Expired</strong>
              </td>
              <td>
                <code>state == "expired"</code>
              </td>
              <td>Purchase not returned</td>
              <td>
                <code>expiryTimeMillis {'<'} now</code>
              </td>
            </tr>
            <tr>
              <td>
                <strong>Refunded</strong>
              </td>
              <td>
                <code>state == "revoked"</code>
              </td>
              <td>Not available ❌</td>
              <td>Check refund endpoint</td>
            </tr>
            <tr>
              <td>
                <strong>Grace Period</strong>
              </td>
              <td>
                <code>state == "inGracePeriod"</code>
              </td>
              <td>Not available ❌</td>
              <td>
                <code>expiryTimeMillis</code> extended
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink id="manage-subscriptions" level="h3">
          Manage Subscriptions
        </AnchorLink>
        <p>
          Allow users to manage their subscriptions through the platform's
          native UI.
        </p>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`import { deepLinkToSubscriptions } from 'expo-iap';

// Open subscription management page
const manageSubscriptions = async () => {
  await deepLinkToSubscriptions();
};`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`import OpenIAP

let iapStore = OpenIapStore()

// Open subscription management page
func manageSubscriptions() async throws {
    try await iapStore.deepLinkToSubscriptions()
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`import dev.hyo.openiap.DeepLinkOptions
import dev.hyo.openiap.store.OpenIapStore

// Open subscription management page
suspend fun manageSubscriptions() {
    iapStore.deepLinkToSubscriptions(DeepLinkOptions())
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`import io.github.hyochan.kmpiap.KmpIAP

// Open subscription management page
suspend fun manageSubscriptions() {
    kmpIAP.deepLinkToSubscriptions()
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`import 'package:flutter_inapp_purchase/flutter_inapp_purchase.dart';

final iap = FlutterInappPurchase.instance;

// Open subscription management page
Future<void> manageSubscriptions() async {
  await iap.deepLinkToSubscriptions();
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

// Open subscription management page.
await OpenIapClient.Mutation.DeepLinkToSubscriptionsAsync();`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`# Open subscription management page
func manage_subscriptions() -> void:
    await iap.deep_link_to_subscriptions()`}</CodeBlock>
            ),
            web: (
              <CodeBlock
                language="typescript"
                children={WEB_MANAGE_SUBSCRIPTIONS}
              />
            ),
            rust: (
              <CodeBlock
                language="rust"
                children={WINDOWS_MANAGE_SUBSCRIPTIONS}
              />
            ),
          }}
        </LanguageTabs>
      </section>

      <section>
        <AnchorLink id="web-and-desktop" level="h2">
          Web, Linux, and Windows
        </AnchorLink>
        <Callout kind="important" title="Experimental">
          Web, Linux, and Windows support is experimental. The setup pages list
          what has been verified:{' '}
          <Link to="/docs/setup/platform/web#status">Web and Linux</Link>,{' '}
          <Link to="/docs/setup/platform/windows#status">Windows</Link>.
        </Callout>

        <p>
          The <strong>TypeScript → Web / Linux</strong> and{' '}
          <strong>Rust → Windows</strong> tabs under{' '}
          <a href="#check-active-subscriptions">Check Active Subscriptions</a>{' '}
          and <a href="#manage-subscriptions">Manage Subscriptions</a> hold the
          code for these platforms. A subscription is{' '}
          <Link to="/docs/features/purchase#request-purchase-consumable">
            bought with the same call as any product
          </Link>
          .
        </p>

        <AnchorLink id="hosted-checkout-subscriptions" level="h3">
          Hosted checkout: change or cancel a plan
        </AnchorLink>
        <p>
          A web page, a Linux app, and a Windows app you distribute yourself
          change the plan with <code>@hyodotdev/openiap-web</code>:
        </p>
        <CodeBlock language="typescript">{`import { changeSubscription, setAutoRenew } from './iap'; // see initConnection

await changeSubscription('premium_yearly'); // upgrade now, downgrade at renewal
await setAutoRenew(false); // cancel at period end; true reactivates`}</CodeBlock>
        <p>
          <code>subscriptionTier</code> in the catalog orders the plans: moving
          to a higher tier switches now with a prorated charge, and moving to a
          lower tier takes effect at the renewal. After a cancel, turn renewal
          back on before you change the plan: the server refuses the change with{' '}
          <Link to="/docs/guides/hosted-checkout-reference#errors">
            <code>purchase-error</code>
          </Link>
          .
        </p>
        <p>
          When a renewal payment fails, the subscription stays active while the
          provider retries, and <code>entitlements()</code> reports its state as{' '}
          <code>InGracePeriod</code>. Ask the buyer to update the payment method
          on the management page. Once the retries end, or the subscription is
          paused, it no longer grants access and is no longer listed.
        </p>

        <AnchorLink id="microsoft-store-subscriptions" level="h3">
          Microsoft Store
        </AnchorLink>
        <p>
          A Microsoft Store subscription is an add-on with a license that
          expires. The Store gives an app no call that changes or cancels a
          plan;{' '}
          <Link to="/docs/setup/platform/windows#add-on-types">
            Choose the add-on type
          </Link>{' '}
          says where the buyer does that.
        </p>
      </section>

      <section>
        <AnchorLink id="see-also" level="h2">
          See Also
        </AnchorLink>
        <ul>
          <li>
            <Link to="/docs/features/subscription/upgrade-downgrade">
              Subscription Upgrade/Downgrade
            </Link>{' '}
            - Change subscription plans
          </li>
          <li>
            <Link to="/docs/lifecycle/subscription">
              Subscription Lifecycle
            </Link>{' '}
            - Understand subscription states and transitions
          </li>
          <li>
            <Link to="/tutorials#verification-guides">Server verification</Link>{' '}
            - App Store and Google Play verification references
          </li>
        </ul>
      </section>

      <section>
        <AnchorLink id="references" level="h2">
          Native References
        </AnchorLink>
        <ul>
          <li>
            Apple ·{' '}
            <a
              href="https://developer.apple.com/app-store/subscriptions/"
              target="_blank"
              rel="noopener noreferrer"
            >
              App Store Subscriptions overview
            </a>
          </li>
          <li>
            Apple ·{' '}
            <a
              href="https://developer.apple.com/documentation/storekit/product/subscriptioninfo"
              target="_blank"
              rel="noopener noreferrer"
            >
              Product.SubscriptionInfo
            </a>
          </li>
          <li>
            Google ·{' '}
            <a
              href="https://developer.android.com/google/play/billing/subscriptions"
              target="_blank"
              rel="noopener noreferrer"
            >
              Add subscription support
            </a>
          </li>
          <li>
            Google ·{' '}
            <a
              href="https://developer.android.com/google/play/billing/subscriptions#lifecycle"
              target="_blank"
              rel="noopener noreferrer"
            >
              Subscription lifecycle
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default Subscription;
