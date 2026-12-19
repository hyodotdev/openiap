import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import PlatformTabs from '../../../components/PlatformTabs';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';

function SubscriptionProduct() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="ProductSubscription"
        description="ProductSubscription type definition and field reference."
        path="/docs/types/subscription-product"
        keywords="ProductSubscription, SubscriptionProduct, OpenIAP types"
      />
      <h1>ProductSubscription</h1>
      <section>
        <AnchorLink id="product-subscription" level="h2">
          ProductSubscription
        </AnchorLink>
        <p>
          Represents a subscription product available for purchase. Extends the
          base Product type with subscription-specific fields like pricing
          phases, introductory offers, and billing periods.
        </p>
        <p>
          Cross-platform subscription product shape. <strong>iOS:</strong>{' '}
          derived from <code>Product</code> with <code>subscription</code>{' '}
          populated (
          <a
            href="https://developer.apple.com/documentation/storekit/product/subscriptioninfo"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apple docs
          </a>
          ). <strong>Android:</strong> derived from <code>ProductDetails</code>{' '}
          with <code>subscriptionOfferDetails</code> (
          <a
            href="https://developer.android.com/google/play/billing/subscriptions"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google docs
          </a>
          ).
        </p>
        <p className="type-link">
          <strong>Native references:</strong>{' '}
          <a
            href="https://developer.apple.com/documentation/storekit/product/subscriptioninfo"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apple · Product.SubscriptionInfo
          </a>
          {' · '}
          <a
            href="https://developer.android.com/reference/com/android/billingclient/api/ProductDetails.SubscriptionOfferDetails"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google · ProductDetails.SubscriptionOfferDetails
          </a>
        </p>

        <AnchorLink id="subscription-product-common" level="h3">
          Common Fields
        </AnchorLink>
        <p>
          Inherits every field from{' '}
          <Link to="/docs/types/product#product-common">
            <code>Product</code> common fields
          </Link>{' '}
          (<code>id</code>, <code>title</code>, <code>description</code>,{' '}
          <code>displayName</code>, <code>displayPrice</code>,{' '}
          <code>currency</code>, <code>price</code>,{' '}
          <code>debugDescription</code>), plus the subscription-only override
          and standardized subscription offer array below.
        </p>

        <table className="doc-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>type</code>
              </td>
              <td>
                <code>"subs"</code>
              </td>
              <td>
                Always <code>"subs"</code> for subscription products (overrides
                the parent <code>type</code> discriminator).
              </td>
            </tr>
            <tr>
              <td>
                <code>subscriptionOffers</code>
              </td>
              <td>
                <Link to="/docs/types/subscription-offer">
                  <code>SubscriptionOffer[]</code>
                </Link>
              </td>
              <td>
                Cross-platform offer list. Populated from StoreKit 2 promotional
                offers on iOS and from Play Billing offer details on Android.
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink id="subscription-product-platform" level="h3">
          Platform-Specific Fields
        </AnchorLink>
        <PlatformTabs>
          {{
            ios: (
              <>
                <AnchorLink id="subscription-product-ios" level="h4">
                  ProductSubscriptionIOS
                </AnchorLink>
                <p>Additional fields available on iOS subscriptions:</p>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>introductoryPriceIOS</code>
                      </td>
                      <td>Formatted introductory price (e.g., "$0.99")</td>
                    </tr>
                    <tr>
                      <td>
                        <code>introductoryPriceAsAmountIOS</code>
                      </td>
                      <td>Numeric introductory price value</td>
                    </tr>
                    <tr>
                      <td>
                        <code>introductoryPricePaymentModeIOS</code>
                      </td>
                      <td>
                        Payment mode for intro offer (FreeTrial, PayAsYouGo,
                        PayUpFront)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>introductoryPriceNumberOfPeriodsIOS</code>
                      </td>
                      <td>Number of periods for intro pricing</td>
                    </tr>
                    <tr>
                      <td>
                        <code>introductoryPriceSubscriptionPeriodIOS</code>
                      </td>
                      <td>
                        Period unit for intro pricing (Day, Week, Month, Year)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionPeriodNumberIOS</code>
                      </td>
                      <td>Number of units in a subscription period</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionPeriodUnitIOS</code>
                      </td>
                      <td>Period unit (Day, Week, Month, Year)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionGroupIdIOS</code>
                      </td>
                      <td>
                        App Store subscription group identifier used by{' '}
                        <code>isEligibleForIntroOfferIOS</code>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>pricingTermsIOS</code>
                      </td>
                      <td>
                        StoreKit 26.4 billing plan choices for this
                        subscription. Each term includes billing price, billing
                        period, <code>monthly</code> or <code>up-front</code>{' '}
                        plan type, commitment info, and plan-specific
                        subscription offers. See{' '}
                        <Link to="/docs/types/ios/subscription-billing-plan-ios#subscription-pricing-terms-ios">
                          <code>SubscriptionPricingTermsIOS</code>
                        </Link>
                        .
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>typeIOS</code>
                      </td>
                      <td>
                        Detailed{' '}
                        <Link to="/docs/types/product#product-type-ios">
                          <code>ProductTypeIOS</code>
                        </Link>{' '}
                        — for subscriptions this is almost always{' '}
                        <code>auto-renewable-subscription</code> (or{' '}
                        <code>non-renewing-subscription</code>).
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>displayNameIOS</code>
                      </td>
                      <td>iOS-specific display name</td>
                    </tr>
                    <tr>
                      <td>
                        <code>isFamilyShareableIOS</code>
                      </td>
                      <td>Whether the subscription supports Family Sharing</td>
                    </tr>
                    <tr>
                      <td>
                        <code>bundledSubscriptionsIOS</code>
                      </td>
                      <td>
                        Component subscriptions of an Apple Subscription Bundle
                        or Suite as{' '}
                        <a href="#bundled-subscription-ios">
                          <code>BundledSubscriptionIOS</code>
                        </a>{' '}
                        entries. Requires an Xcode 27 build and Apple 27
                        runtime; otherwise <code>null</code>.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>jsonRepresentationIOS</code>
                      </td>
                      <td>Raw StoreKit 2 JWS payload</td>
                    </tr>
                  </tbody>
                </table>

                <AnchorLink id="bundled-subscription-ios" level="h4">
                  BundledSubscriptionIOS
                </AnchorLink>
                <p>
                  One auto-renewable subscription inside an Apple Subscription
                  Bundle or Suite:
                </p>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>id</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>Product identifier of the component subscription</td>
                    </tr>
                    <tr>
                      <td>
                        <code>displayName</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>Localized name</td>
                    </tr>
                    <tr>
                      <td>
                        <code>description</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>Localized description</td>
                    </tr>
                    <tr>
                      <td>
                        <code>price</code>
                      </td>
                      <td>
                        <code>number</code>
                      </td>
                      <td>Price as a number</td>
                    </tr>
                    <tr>
                      <td>
                        <code>displayPrice</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>Localized price string</td>
                    </tr>
                    <tr>
                      <td>
                        <code>isFamilyShareable</code>
                      </td>
                      <td>
                        <code>boolean</code>
                      </td>
                      <td>Whether the subscription supports Family Sharing</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionGroupId</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>Subscription group identifier</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionGroupLevel</code>
                      </td>
                      <td>
                        <code>number</code>
                      </td>
                      <td>Service level within the subscription group</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionGroupDisplayName</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>Localized subscription group name</td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            android: (
              <>
                <AnchorLink id="subscription-product-android" level="h4">
                  ProductSubscriptionAndroid
                </AnchorLink>
                <p>Additional fields available on Android subscriptions:</p>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>nameAndroid</code>
                      </td>
                      <td>Android-specific product name</td>
                    </tr>
                    <tr>
                      <td>
                        <code>productStatusAndroid</code>
                      </td>
                      <td>
                        Product fetch status as a{' '}
                        <Link to="/docs/types/product#product-status-android">
                          <code>ProductStatusAndroid</code>
                        </Link>{' '}
                        wire value — Billing Library 8.0+
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionOffers</code>
                      </td>
                      <td>
                        Array of subscription offers. Each contains:{' '}
                        <code>basePlanIdAndroid</code>, <code>id</code>,{' '}
                        <code>offerTokenAndroid</code>,{' '}
                        <code>pricingPhasesAndroid</code>, and{' '}
                        <code>offerTagsAndroid</code>.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            web: (
              <>
                <AnchorLink id="subscription-product-web" level="h4">
                  Web Fields
                </AnchorLink>
                <p>
                  Experimental. The <code>web</code> platform is the hosted
                  checkout an app runs itself, with Stripe or Paddle as the
                  store. It covers a browser, Linux, and a Windows app
                  distributed directly: <code>platform</code> names the purchase
                  API, not the operating system, and the store is on the
                  purchase as <code>store</code> and <code>storeId</code>.
                </p>
                <p>
                  <code>ProductSubscriptionWeb</code> is a subscription plan
                  sold through hosted checkout. Available in Client Protocol
                  2.0.0.
                </p>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>subscriptionPeriodWeb</code>
                      </td>
                      <td>
                        <code>SubscriptionPeriod</code>
                      </td>
                      <td>Billing period of the plan</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionTierWeb</code>
                      </td>
                      <td>
                        <code>number?</code>
                      </td>
                      <td>
                        Orders the plans of one subscription: moving to a higher
                        tier is an upgrade. Null when plans are unordered
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionOffers</code>
                      </td>
                      <td>
                        <code>SubscriptionOffer[]?</code>
                      </td>
                      <td>
                        Standardized offers, such as a trial; null when the plan
                        has none
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            windows: (
              <>
                <AnchorLink id="subscription-product-windows" level="h4">
                  Windows Fields
                </AnchorLink>
                <p>
                  Experimental. The <code>windows</code> platform is the
                  Microsoft Store only, in a Windows app installed from the
                  Store. A Windows app sold directly uses the <code>web</code>{' '}
                  platform: <code>platform</code> names the purchase API, not
                  the operating system, and the store is on the purchase as{' '}
                  <code>store</code> and <code>storeId</code>.
                </p>
                <p>
                  <code>ProductSubscriptionWindows</code> is a subscription
                  add-on sold through the Microsoft Store. Available in Client
                  Protocol 2.0.0.
                </p>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>storeProductIdWindows</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>
                        Store ID of the add-on, the id the Store APIs take
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionPeriodWindows</code>
                      </td>
                      <td>
                        <code>SubscriptionPeriod</code>
                      </td>
                      <td>
                        Billing period; a unit shorter than a day reads as
                        unknown
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionOffers</code>
                      </td>
                      <td>
                        <code>SubscriptionOffer[]?</code>
                      </td>
                      <td>
                        Standardized offers; null when the add-on has none
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
          }}
        </PlatformTabs>
      </section>
    </div>
  );
}

export default SubscriptionProduct;
