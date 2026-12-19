import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import PlatformTabs from '../../../components/PlatformTabs';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';

function Product() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Product"
        description="Product type definition and field reference."
        path="/docs/types/product"
        keywords="Product, OpenIAP types, Product"
      />
      <h1>Product</h1>
      <section>
        <AnchorLink id="product" level="h2">
          Product
        </AnchorLink>
        <p>
          Represents a product available for purchase in the store. The type is
          a union of{' '}
          <Link to="/docs/types/product#product-ios">
            <code>ProductIOS</code>
          </Link>
          ,{' '}
          <Link to="/docs/types/product#product-android">
            <code>ProductAndroid</code>
          </Link>
          ,{' '}
          <Link to="/docs/types/product#product-web">
            <code>ProductWeb</code>
          </Link>
          , and{' '}
          <Link to="/docs/types/product#product-windows">
            <code>ProductWindows</code>
          </Link>
          , discriminated by the <code>platform</code> field.
        </p>
        <p>
          Cross-platform one-time product shape returned by{' '}
          <code>fetchProducts</code>. <strong>iOS:</strong> derived from{' '}
          <code>Product</code> (
          <a
            href="https://developer.apple.com/documentation/storekit/product"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apple docs
          </a>
          ). <strong>Android:</strong> derived from <code>ProductDetails</code>{' '}
          (
          <a
            href="https://developer.android.com/reference/com/android/billingclient/api/ProductDetails"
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
            href="https://developer.apple.com/documentation/storekit/product"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apple · StoreKit Product
          </a>
          {' · '}
          <a
            href="https://developer.android.com/reference/com/android/billingclient/api/ProductDetails"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google · ProductDetails
          </a>
        </p>

        <AnchorLink id="product-common" level="h3">
          Common Fields
        </AnchorLink>
        <p>These fields are available on every platform:</p>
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
                <code>id</code>
              </td>
              <td>
                Unique product identifier configured in App Store Connect or
                Google Play Console
              </td>
            </tr>
            <tr>
              <td>
                <code>title</code>
              </td>
              <td>Localized product title</td>
            </tr>
            <tr>
              <td>
                <code>description</code>
              </td>
              <td>Localized product description</td>
            </tr>
            <tr>
              <td>
                <code>type</code>
              </td>
              <td>
                Product type: <code>"in-app"</code> for
                consumables/non-consumables, <code>"subs"</code> for
                subscriptions
              </td>
            </tr>
            <tr>
              <td>
                <code>displayName</code>
              </td>
              <td>Display-friendly product name (optional)</td>
            </tr>
            <tr>
              <td>
                <code>displayPrice</code>
              </td>
              <td>
                Formatted price with currency symbol (e.g., "$9.99", "₩12,000")
              </td>
            </tr>
            <tr>
              <td>
                <code>currency</code>
              </td>
              <td>ISO 4217 currency code (e.g., "USD", "KRW")</td>
            </tr>
            <tr>
              <td>
                <code>price</code>
              </td>
              <td>Numeric price value (e.g., 9.99)</td>
            </tr>
            <tr>
              <td>
                <code>debugDescription</code>
              </td>
              <td>Debug-friendly description (optional)</td>
            </tr>
          </tbody>
        </table>

        <AnchorLink id="product-platform" level="h3">
          Platform-Specific Fields
        </AnchorLink>
        <PlatformTabs>
          {{
            ios: (
              <>
                <AnchorLink id="product-ios" level="h4">
                  ProductIOS
                </AnchorLink>
                <p>Additional fields available on iOS:</p>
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
                        <code>typeIOS</code>
                      </td>
                      <td>
                        Detailed product type as a{' '}
                        <a href="#product-type-ios">
                          <code>ProductTypeIOS</code>
                        </a>{' '}
                        wire value.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>isFamilyShareableIOS</code>
                      </td>
                      <td>Whether the product supports Family Sharing</td>
                    </tr>
                    <tr>
                      <td>
                        <code>displayNameIOS</code>
                      </td>
                      <td>iOS-specific display name</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionOffers</code>
                      </td>
                      <td>
                        Cross-platform array of{' '}
                        <Link to="/docs/types/subscription-offer">
                          <code>SubscriptionOffer</code>
                        </Link>{' '}
                        — unified across iOS/Android.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>pricingTermsIOS</code>
                      </td>
                      <td>
                        StoreKit 26.4 subscription billing plans, including
                        monthly commitment and up-front pricing terms. See{' '}
                        <Link to="/docs/types/ios/subscription-billing-plan-ios#subscription-pricing-terms-ios">
                          <code>SubscriptionPricingTermsIOS</code>
                        </Link>
                        .
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>bundledSubscriptionsIOS</code>
                      </td>
                      <td>
                        Only on <code>ProductSubscriptionIOS</code>: the
                        component subscriptions of an Apple Subscription Bundle
                        or Suite. See{' '}
                        <Link to="/docs/types/subscription-product#bundled-subscription-ios">
                          <code>BundledSubscriptionIOS</code>
                        </Link>
                        .
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>jsonRepresentationIOS</code>
                      </td>
                      <td>Raw StoreKit 2 JWS payload as a JSON string.</td>
                    </tr>
                  </tbody>
                </table>

                <AnchorLink id="product-type-ios" level="h4">
                  ProductTypeIOS
                </AnchorLink>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Value</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>'consumable'</code>
                      </td>
                      <td>Consumable in-app purchase</td>
                    </tr>
                    <tr>
                      <td>
                        <code>'non-consumable'</code>
                      </td>
                      <td>Non-consumable in-app purchase</td>
                    </tr>
                    <tr>
                      <td>
                        <code>'auto-renewable-subscription'</code>
                      </td>
                      <td>Auto-renewable subscription</td>
                    </tr>
                    <tr>
                      <td>
                        <code>'non-renewing-subscription'</code>
                      </td>
                      <td>Non-renewing subscription</td>
                    </tr>
                    <tr>
                      <td>
                        <code>'subscription-bundle'</code>
                      </td>
                      <td>
                        Independently purchasable subscriptions sold together.
                        Requires an Xcode 27 build and Apple 27 runtime
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>'subscription-suite'</code>
                      </td>
                      <td>
                        Subscriptions available only as one suite. Requires an
                        Xcode 27 build and Apple 27 runtime
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            android: (
              <>
                <AnchorLink id="product-android" level="h4">
                  ProductAndroid
                </AnchorLink>
                <p>Additional fields available on Android:</p>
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
                        <code>subscriptionOffers</code>
                      </td>
                      <td>
                        Standardized subscription-offer metadata when a store
                        adapter provides it; normally empty for one-time
                        products. Use <code>discountOffers</code> for Google
                        Play one-time purchase options.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>productStatusAndroid</code>
                      </td>
                      <td>
                        Product fetch status as a{' '}
                        <a href="#product-status-android">
                          <code>ProductStatusAndroid</code>
                        </a>{' '}
                        wire value. Requires{' '}
                        <a
                          href="https://developer.android.com/google/play/billing/release-notes#8-0-0"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Billing Library 8.0+
                        </a>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>discountOffers</code>
                      </td>
                      <td>
                        Standardized Android one-time product purchase options
                        and offers as{' '}
                        <Link to="/docs/types/discount-offer">
                          <code>DiscountOffer</code>
                        </Link>{' '}
                        entries. Populated from Google Play Billing 8.0+{' '}
                        <code>OneTimePurchaseOfferDetails</code>.
                      </td>
                    </tr>
                  </tbody>
                </table>

                <AnchorLink id="product-status-android" level="h4">
                  ProductStatusAndroid
                </AnchorLink>
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th>Value</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>'ok'</code>
                      </td>
                      <td>Product was fetched</td>
                    </tr>
                    <tr>
                      <td>
                        <code>'not-found'</code>
                      </td>
                      <td>The SKU does not exist in Play Console</td>
                    </tr>
                    <tr>
                      <td>
                        <code>'no-offers-available'</code>
                      </td>
                      <td>
                        The product exists but the user is not eligible for any
                        offer
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>'unknown'</code>
                      </td>
                      <td>The fetch failed for an unknown reason</td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            web: (
              <>
                <AnchorLink id="product-web" level="h4">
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
                  <code>ProductWeb</code> is a one-time product sold through
                  hosted checkout. Available in Client Protocol 2.0.0.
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
                        <code>isConsumableWeb</code>
                      </td>
                      <td>
                        <code>boolean</code>
                      </td>
                      <td>
                        Whether finishing the purchase consumes it, so the
                        product can be bought again
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionOffers</code>
                      </td>
                      <td>
                        <code>SubscriptionOffer[]?</code>
                      </td>
                      <td>Always null for a one-time product</td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            windows: (
              <>
                <AnchorLink id="product-windows" level="h4">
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
                  <code>ProductWindows</code> is a one-time add-on sold through
                  the Microsoft Store. Its <code>id</code> is the add-on’s
                  product ID in Partner Center. Available in Client Protocol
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
                        <code>storeProductIdWindows</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>
                        Store ID of the add-on, the id the Store’s own APIs take
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>isConsumableWindows</code>
                      </td>
                      <td>
                        <code>boolean</code>
                      </td>
                      <td>
                        Whether the add-on is a consumable; finishing its
                        purchase reports it fulfilled, so it can be bought again
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionOffers</code>
                      </td>
                      <td>
                        <code>SubscriptionOffer[]?</code>
                      </td>
                      <td>Always null for a one-time product</td>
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

export default Product;
