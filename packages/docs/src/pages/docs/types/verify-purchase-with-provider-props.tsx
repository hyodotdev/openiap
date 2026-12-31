import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';
import { IAPKIT_URL, trackIapKitClick } from '../../../lib/config';

function VerifyPurchaseWithProviderProps() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="VerifyPurchaseWithProviderProps"
        description="VerifyPurchaseWithProviderProps field reference, including IAPKit client payload opt-in behavior."
        path="/docs/types/verify-purchase-with-provider-props"
        keywords="VerifyPurchaseWithProviderProps, OpenIAP types, Verify Purchase With Provider Props"
      />
      <h1>VerifyPurchaseWithProviderProps</h1>
      <section>
        <AnchorLink id="verify-purchase-with-provider-props" level="h2">
          VerifyPurchaseWithProviderProps
        </AnchorLink>
        <p>
          Input type for <code>verifyPurchaseWithProvider()</code> - used to
          verify purchases through external providers like{' '}
          <a
            href={IAPKIT_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={trackIapKitClick}
          >
            IAPKit
          </a>
          .
        </p>
        <p>
          Input to <code>verifyPurchaseWithProvider</code> — pick a managed
          validator. The <code>PurchaseVerificationProvider</code> enum
          currently exposes only IAPKit (open source under MIT — source at{' '}
          <a
            href="https://github.com/hyodotdev/openiap/tree/main/packages/kit"
            target="_blank"
            rel="noopener noreferrer"
          >
            <code>packages/kit</code>
          </a>
          {`).`} See{' '}
          <a
            href="https://openiap.dev/docs/features/validation"
            target="_blank"
            rel="noopener noreferrer"
          >
            Validation docs
          </a>
          .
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
                <code>provider</code>
              </td>
              <td>
                <code>PurchaseVerificationProvider</code>
              </td>
              <td>
                The verification provider to use. Currently only{' '}
                <code>'iapkit'</code> is supported.
              </td>
            </tr>
            <tr>
              <td>
                <code>iapkit</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitProps?</code>
              </td>
              <td>IAPKit-specific verification parameters.</td>
            </tr>
          </tbody>
        </table>

        <AnchorLink id="request-verify-purchase-with-iapkit-props" level="h3">
          RequestVerifyPurchaseWithIapkitProps
        </AnchorLink>
        <p>
          Parameters for IAPKit verification. Product client payload enrichment
          is opt-in, so existing integrations keep the same response shape and
          bandwidth by default.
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
                <code>apiKey</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                API key used for the Authorization header (Bearer {'{apiKey}'}
                ).
              </td>
            </tr>
            <tr>
              <td>
                <code>baseUrl</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                Available in OpenIAP 2.3.1 / openiap-apple 2.4.0 /
                openiap-google 2.4.0. IAPKit server origin. Defaults to{' '}
                <a
                  href={IAPKIT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={trackIapKitClick}
                >
                  <code>{IAPKIT_URL}</code>
                </a>
                {'; '}
                set it to a reachable HTTP(S) origin for self-hosted or local
                IAPKit verification. The <code>apiKey</code> must be issued by
                the same IAPKit/Convex deployment that this origin uses.
              </td>
            </tr>
            <tr>
              <td>
                <code>includeClientPayload</code>
              </td>
              <td>
                <code>boolean?</code>
              </td>
              <td>
                Defaults to <code>false</code>. When <code>true</code>, a valid
                Apple or Google verification may include the public product{' '}
                <code>clientPayload</code> stored in IAPKit. Invalid receipts,
                products without an active catalog row, removed products,
                products without a payload, and Horizon or Amazon responses omit
                it.
              </td>
            </tr>
            <tr>
              <td>
                <code>apple</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitAppleProps?</code>
              </td>
              <td>Apple/iOS verification parameters.</td>
            </tr>
            <tr>
              <td>
                <code>google</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitGoogleProps?</code>
              </td>
              <td>Google/Android verification parameters.</td>
            </tr>
            <tr>
              <td>
                <code>amazon</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitAmazonProps?</code>
              </td>
              <td>
                Amazon Appstore verification parameters for Fire OS and Vega OS
                purchase receipts.
              </td>
            </tr>
            <tr>
              <td>
                <code>horizon</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitHorizonProps?</code>
              </td>
              <td>Meta Horizon (Quest) verification parameters.</td>
            </tr>
            <tr>
              <td>
                <code>stripe</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitStripeProps?</code>
              </td>
              <td>
                Experimental. Available in Client Protocol 2.0.0. Stripe
                hosted-checkout verification parameters.
              </td>
            </tr>
            <tr>
              <td>
                <code>paddle</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitPaddleProps?</code>
              </td>
              <td>
                Experimental. Available in Client Protocol 2.0.0. Paddle
                hosted-checkout verification parameters.
              </td>
            </tr>
            <tr>
              <td>
                <code>microsoft</code>
              </td>
              <td>
                <code>RequestVerifyPurchaseWithIapkitMicrosoftProps?</code>
              </td>
              <td>
                Experimental. Available in Client Protocol 2.0.0. Microsoft
                Store add-on verification parameters.
              </td>
            </tr>
          </tbody>
        </table>

        <Callout kind="note" title="Stripe, Paddle, and Microsoft Store">
          The mobile and framework SDKs (react-native-iap, expo-iap,
          crosstive-iap, flutter_inapp_purchase, godot-iap, kmp-iap, and
          OpenIap.Maui) never hold a Stripe, Paddle, or Microsoft Store
          purchase. Their <code>confirmWithIapkit</code> refuses one with{' '}
          <code>FeatureNotSupported</code>, and a direct{' '}
          <code>verifyPurchaseWithProvider</code> call with these payloads is
          not supported and fails; the error code depends on the SDK and
          platform. Verify those purchases with{' '}
          <code>verifyPurchaseWithProvider</code> from{' '}
          <code>@hyodotdev/openiap-web</code>, or from your server with
          IAPKit&apos;s REST API.{' '}
          <Link to="/docs/features/validation#hosted-checkout">
            Stripe and Paddle purchases
          </Link>{' '}
          and{' '}
          <Link to="/docs/features/validation#microsoft-store">
            Microsoft Store purchases
          </Link>{' '}
          show each payload. The IAPKit deployment needs the store&apos;s
          credentials.
        </Callout>

        <Callout kind="warning" title="Client-visible data only">
          Product client payloads can be retrieved by apps and must never
          contain credentials, signing keys, or server-authoritative rules. The
          body is limited to 16 KiB measured as UTF-8 bytes. Use an{' '}
          <code>openiap-kit_pk_</code> publishable key in the app. It is
          extractable and consumes project quota, but cannot perform
          administrative operations. Never embed an <code>openiap-kit_sk_</code>{' '}
          secret key.
        </Callout>

        <p>
          See the{' '}
          <Link to="/docs/types/verify-purchase-with-provider-result#iapkit-product-client-payload">
            <code>IapkitProductClientPayload</code> result shape
          </Link>{' '}
          and the{' '}
          <a
            href="https://kit.openiap.dev/docs/products"
            target="_blank"
            rel="noreferrer"
          >
            IAPKit product client payload guide
          </a>
          .
        </p>

        <AnchorLink
          id="request-verify-purchase-with-iapkit-apple-props"
          level="h4"
        >
          RequestVerifyPurchaseWithIapkitAppleProps
        </AnchorLink>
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
                <code>jws</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>The JWS token returned with the purchase response.</td>
            </tr>
          </tbody>
        </table>

        <AnchorLink
          id="request-verify-purchase-with-iapkit-google-props"
          level="h4"
        >
          RequestVerifyPurchaseWithIapkitGoogleProps
        </AnchorLink>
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
                <code>purchaseToken</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>
                The token provided to the user's device when the product or
                subscription was purchased.
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink
          id="request-verify-purchase-with-iapkit-amazon-props"
          level="h4"
        >
          RequestVerifyPurchaseWithIapkitAmazonProps
        </AnchorLink>
        <p>
          Amazon Appstore receipt verification parameters. Fire OS and Vega OS
          both use this <code>amazon</code> payload when verifying through
          IAPKit. Amazon App Tester receipts also require the project-level{' '}
          <strong>Allow Amazon App Tester / RVS Cloud Sandbox</strong> opt-in.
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
                <code>expectedProductId</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                Available in OpenIAP 3.2.0 / openiap-apple 3.2.0 /
                openiap-google 3.3.0. Optional product ID that must exactly
                match the product ID returned by Amazon RVS.
              </td>
            </tr>
            <tr>
              <td>
                <code>userId</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                Amazon Appstore user id returned by{' '}
                <code>PurchaseResponse.getUserData().getUserId()</code>.
              </td>
            </tr>
            <tr>
              <td>
                <code>receiptId</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>
                Amazon Appstore receipt id returned by{' '}
                <code>PurchaseResponse.getReceipt().getReceiptId()</code>.
              </td>
            </tr>
            <tr>
              <td>
                <code>sandbox</code>
              </td>
              <td>
                <code>boolean?</code>
              </td>
              <td>
                Use Amazon RVS Cloud Sandbox for Amazon App Tester receipts. The
                IAPKit project opt-in is disabled by default.
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink
          id="request-verify-purchase-with-iapkit-horizon-props"
          level="h4"
        >
          RequestVerifyPurchaseWithIapkitHorizonProps
        </AnchorLink>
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
                <code>sku</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>Meta Horizon product or subscription SKU.</td>
            </tr>
            <tr>
              <td>
                <code>userId</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                Meta app-scoped user ID. The openiap-google Horizon module
                resolves the signed-in user when you leave it out.
              </td>
            </tr>
            <tr>
              <td>
                <code>sandbox</code>
              </td>
              <td>
                <code>boolean?</code>
              </td>
              <td>
                Available in Client Protocol 1.6.0 / openiap-apple 4.3.0 /
                openiap-google 4.3.0. Marks a purchase verified from a
                development build: <code>true</code> makes IAPKit show it as
                Sandbox, and <code>false</code> clears that. The openiap-google
                Horizon module sets it from whether the app is debuggable when
                you leave it out. The app declares it and anyone with the
                publishable key can send it, so it is a dashboard label: it
                never changes <code>isValid</code>, and must not be used for
                access decisions.
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink
          id="request-verify-purchase-with-iapkit-stripe-props"
          level="h4"
        >
          RequestVerifyPurchaseWithIapkitStripeProps
        </AnchorLink>
        <p>
          Experimental. Available in Client Protocol 2.0.0. Verifies a
          hosted-checkout purchase paid through Stripe.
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
                <code>checkoutSessionId</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>
                The Stripe Checkout Session id (<code>cs_…</code>) the purchase
                was paid in: the purchase&apos;s{' '}
                <Link to="/docs/types/purchase#purchase-web">
                  <code>purchaseToken</code>
                </Link>
                .
              </td>
            </tr>
            <tr>
              <td>
                <code>expectedProductId</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                When set, verification fails unless the session paid for this
                product id, as for Amazon.
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink
          id="request-verify-purchase-with-iapkit-paddle-props"
          level="h4"
        >
          RequestVerifyPurchaseWithIapkitPaddleProps
        </AnchorLink>
        <p>
          Experimental. Available in Client Protocol 2.0.0. Verifies a
          hosted-checkout purchase paid through Paddle.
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
                <code>transactionId</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>
                The Paddle transaction id (<code>txn_…</code>) that paid the
                purchase: the purchase&apos;s{' '}
                <Link to="/docs/types/purchase#purchase-web">
                  <code>purchaseToken</code>
                </Link>
                .
              </td>
            </tr>
            <tr>
              <td>
                <code>expectedProductId</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                When set, verification fails unless the transaction paid for
                this product id, as for Amazon.
              </td>
            </tr>
          </tbody>
        </table>

        <AnchorLink
          id="request-verify-purchase-with-iapkit-microsoft-props"
          level="h4"
        >
          RequestVerifyPurchaseWithIapkitMicrosoftProps
        </AnchorLink>
        <p>
          Experimental. Available in Client Protocol 2.0.0. Verifies a Microsoft
          Store add-on through the Store&apos;s collection and purchase
          services. The Store client API issues no receipt, so the app sends
          Store ID keys for the signed-in Microsoft account instead: it asks
          IAPKit for service tickets (
          <code>POST /v1/microsoft/service-tickets</code>) and turns them into
          keys on the device (<code>store_id_keys</code> in the{' '}
          <a href="https://github.com/hyodotdev/openiap/tree/main/packages/win">
            <code>openiap-win</code> crate
          </a>
          ). A Store ID key is valid for 30 days.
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
                <code>productId</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>The add-on&apos;s product id as set in Partner Center.</td>
            </tr>
            <tr>
              <td>
                <code>storeProductId</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>
                The add-on&apos;s 12-character Store ID, which the Store&apos;s
                services report instead of the product id.
              </td>
            </tr>
            <tr>
              <td>
                <code>collectionsKey</code>
              </td>
              <td>
                <code>string</code>
              </td>
              <td>
                Store ID key from{' '}
                <code>StoreContext.GetCustomerCollectionsIdAsync</code>.
              </td>
            </tr>
            <tr>
              <td>
                <code>purchaseKey</code>
              </td>
              <td>
                <code>string?</code>
              </td>
              <td>
                Store ID key from{' '}
                <code>StoreContext.GetCustomerPurchaseIdAsync</code>. Required
                for a subscription add-on.
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default VerifyPurchaseWithProviderProps;
