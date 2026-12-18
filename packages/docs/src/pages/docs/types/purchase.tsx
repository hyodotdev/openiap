import { Link } from 'react-router-dom';
import AnchorLink from '../../../components/AnchorLink';
import Callout from '../../../components/Callout';
import PlatformTabs from '../../../components/PlatformTabs';
import SEO from '../../../components/SEO';
import { useScrollToHash } from '../../../hooks/useScrollToHash';

function Purchase() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Purchase"
        description="Purchase type definition and field reference."
        path="/docs/types/purchase"
        keywords="Purchase, OpenIAP types, Purchase"
      />
      <h1>Purchase</h1>
      <section>
        <AnchorLink id="purchase" level="h2">
          Purchase
        </AnchorLink>
        <p>
          Represents a completed or pending purchase transaction. The type is a
          union of{' '}
          <Link to="/docs/types/purchase#purchase-ios">
            <code>PurchaseIOS</code>
          </Link>
          ,{' '}
          <Link to="/docs/types/purchase#purchase-android">
            <code>PurchaseAndroid</code>
          </Link>
          ,{' '}
          <Link to="/docs/types/purchase#purchase-web">
            <code>PurchaseWeb</code>
          </Link>
          , and{' '}
          <Link to="/docs/types/purchase#purchase-windows">
            <code>PurchaseWindows</code>
          </Link>
          . The union has no single tag in TypeScript: read <code>store</code>{' '}
          for an Apple or Android purchase, and check for{' '}
          <code>isFinishedWeb</code> or <code>isFinishedWindows</code> to
          recognize a web or Microsoft Store purchase.
        </p>
        <p>
          Normalized purchase / transaction record. <strong>iOS:</strong>{' '}
          derived from <code>Transaction</code> (
          <a
            href="https://developer.apple.com/documentation/storekit/transaction"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apple docs
          </a>
          ). <strong>Android:</strong> derived from <code>Purchase</code> (
          <a
            href="https://developer.android.com/reference/com/android/billingclient/api/Purchase"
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
            href="https://developer.apple.com/documentation/storekit/transaction"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apple · StoreKit Transaction
          </a>
          {' · '}
          <a
            href="https://developer.android.com/reference/com/android/billingclient/api/Purchase"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google · Purchase
          </a>
        </p>

        <AnchorLink id="purchase-state" level="h3">
          PurchaseState
        </AnchorLink>
        <p>Enum representing the current state of a purchase:</p>

        <table className="doc-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Summary</th>
              <th>Platform</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>Pending</code>
              </td>
              <td>Purchase initiated, awaiting completion</td>
              <td>Android</td>
            </tr>
            <tr>
              <td>
                <code>Purchased</code>
              </td>
              <td>Payment successful, needs validation</td>
              <td>iOS, Android, Web, Windows</td>
            </tr>
            <tr>
              <td>
                <code>Unknown</code>
              </td>
              <td>State could not be determined</td>
              <td>Android</td>
            </tr>
          </tbody>
        </table>
        <p
          style={{
            fontSize: '0.875rem',
            color: 'var(--text-secondary)',
            marginTop: '0.5rem',
          }}
        >
          Note: iOS StoreKit 2 only returns <code>Transaction</code> objects on
          successful purchases, so iOS purchases always have{' '}
          <code>Purchased</code> state. See{' '}
          <Link to="/docs/updates/releases#spec-1-3-11-google-1-3-21-apple-1-3-9">
            release notes
          </Link>{' '}
          for details. The experimental hosted-checkout server (<code>web</code>
          ) and Microsoft Store example (<code>windows</code>) list a purchase
          only once it is confirmed or owned, so theirs are always{' '}
          <code>Purchased</code> too.
        </p>

        <AnchorLink id="purchase-common" level="h3">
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
                Purchase identifier (primary key). Maps to orderId on Android,
                transactionId on iOS
              </td>
            </tr>
            <tr>
              <td>
                <code>productId</code>
              </td>
              <td>Product identifier that was purchased</td>
            </tr>
            <tr>
              <td>
                <code>ids</code>
              </td>
              <td>Array of SKUs for bundled purchases (optional)</td>
            </tr>
            <tr>
              <td>
                <code>transactionDate</code>
              </td>
              <td>Transaction timestamp (epoch ms)</td>
            </tr>
            <tr>
              <td>
                <code>purchaseToken</code>
              </td>
              <td>
                JWS token (iOS) or Play purchase token (Android) for server
                validation
              </td>
            </tr>
            <tr>
              <td>
                <code>store</code>
              </td>
              <td>
                Store discriminator: <code>"apple"</code>, <code>"google"</code>
                , <code>"horizon"</code>, <code>"amazon"</code>,{' '}
                <code>"microsoft"</code>, <code>"stripe"</code>,{' '}
                <code>"paddle"</code>, or <code>"unknown"</code> for any other
                provider
              </td>
            </tr>
            <tr>
              <td>
                <code>storeId</code>
              </td>
              <td>
                Required stable store id: apple, play, horizon, amazon,
                microsoft, stripe, paddle, or the community provider id.{' '}
                <Link to="/docs/guides/store-providers#identity">
                  Store identity
                </Link>{' '}
                ·{' '}
                <Link to="/docs/updates/migration#provider-contract-store-id">
                  upgrade notes
                </Link>
              </td>
            </tr>
            <tr>
              <td>
                <code>quantity</code>
              </td>
              <td>Number of items purchased</td>
            </tr>
            <tr>
              <td>
                <code>purchaseState</code>
              </td>
              <td>Current purchase state (see PurchaseState above)</td>
            </tr>
            <tr>
              <td>
                <code>isAutoRenewing</code>
              </td>
              <td>
                Legacy renewal hint that cannot represent unknown. Use nullable
                platform renewal metadata or backend status for renewal
                decisions.
              </td>
            </tr>
            <tr>
              <td>
                <code>currentPlanId</code>
              </td>
              <td>
                Unified plan identifier. On Android: basePlanId (e.g.,
                "premium"). On iOS: productId (e.g.,
                "com.example.premium_monthly"). <strong>⚠️ Android:</strong> May
                be inaccurate for multi-plan subscriptions. See{' '}
                <Link to="/docs/features/debugging#android-baseplanid-limitation">
                  limitation
                </Link>
                .
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          The shared <code>id</code> field maps to Google Play&apos;s{' '}
          <code>orderId</code>. When Play omits it—common for consumables—the
          SDK falls back to the long <code>purchaseToken</code> so you retain a
          stable primary key.
        </p>

        <AnchorLink id="purchase-platform" level="h3">
          Platform-Specific Fields
        </AnchorLink>
        <PlatformTabs>
          {{
            ios: (
              <>
                <AnchorLink id="purchase-ios" level="h4">
                  PurchaseIOS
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
                        <code>quantityIOS</code>
                      </td>
                      <td>Purchase quantity (iOS-specific)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>originalTransactionDateIOS</code>
                      </td>
                      <td>
                        Original purchase timestamp (for renewals/restores)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>originalTransactionIdentifierIOS</code>
                      </td>
                      <td>Original transaction ID (links renewal chain)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>appAccountToken</code>
                      </td>
                      <td>
                        Your server's user identifier (UUID you provided at
                        purchase). Only returned if a valid UUID format was
                        provided during purchase—non-UUID values result in{' '}
                        <code>null</code>.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>expirationDateIOS</code>
                      </td>
                      <td>Subscription expiration timestamp</td>
                    </tr>
                    <tr>
                      <td>
                        <code>webOrderLineItemIdIOS</code>
                      </td>
                      <td>Web order line item ID</td>
                    </tr>
                    <tr>
                      <td>
                        <code>environmentIOS</code>
                      </td>
                      <td>Environment: "Production", "Sandbox", or "Xcode"</td>
                    </tr>
                    <tr>
                      <td>
                        <code>storefrontCountryCodeIOS</code>
                      </td>
                      <td>Storefront country code</td>
                    </tr>
                    <tr>
                      <td>
                        <code>appBundleIdIOS</code>
                      </td>
                      <td>App bundle identifier</td>
                    </tr>
                    <tr>
                      <td>
                        <code>subscriptionGroupIdIOS</code>
                      </td>
                      <td>Subscription group identifier</td>
                    </tr>
                    <tr>
                      <td>
                        <code>isUpgradedIOS</code>
                      </td>
                      <td>True if this transaction was upgraded</td>
                    </tr>
                    <tr>
                      <td>
                        <code>ownershipTypeIOS</code>
                      </td>
                      <td>
                        Ownership type: <code>purchased</code>,{' '}
                        <code>familyShared</code>, or the Xcode 27 SDK&apos;s
                        back-deployed <code>assigned</code> value
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>reasonIOS</code>
                      </td>
                      <td>
                        StoreKit 2 transaction reason (StoreKit raw value)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>reasonStringRepresentationIOS</code>
                      </td>
                      <td>String representation of the reason value</td>
                    </tr>
                    <tr>
                      <td>
                        <code>transactionReasonIOS</code>
                      </td>
                      <td>Reason: "PURCHASE" or "RENEWAL"</td>
                    </tr>
                    <tr>
                      <td>
                        <code>revocationDateIOS</code>
                      </td>
                      <td>Revocation timestamp (if refunded)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>revocationReasonIOS</code>
                      </td>
                      <td>
                        Revocation reason, including{' '}
                        <code>upgraded_to_bundle</code> for a subscription moved
                        into an Apple Subscription Bundle
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>revocationTypeIOS</code>
                      </td>
                      <td>
                        StoreKit revocation type raw value, such as full refund,
                        prorated refund, Family Sharing revocation, or
                        assignment revocation (Apple 26.4+ with the Xcode 27
                        SDK)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>offerIOS</code>
                      </td>
                      <td>
                        Applied offer details (see{' '}
                        <a href="#purchase-offer-ios">PurchaseOfferIOS</a>{' '}
                        below)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>billingPlanTypeIOS</code>
                      </td>
                      <td>
                        StoreKit 26.4 billing plan selected for a subscription
                        transaction: <code>monthly</code>, <code>up-front</code>
                        , or <code>unknown</code>.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>commitmentInfoIOS</code>
                      </td>
                      <td>
                        Commitment state for the transaction, including current
                        billing period, total periods, expiration, and price.
                        See{' '}
                        <Link to="/docs/types/ios/subscription-billing-plan-ios#transaction-commitment-info-ios">
                          <code>TransactionCommitmentInfoIOS</code>
                        </Link>
                        .
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>bundleOriginalTransactionIdIOS</code>
                      </td>
                      <td>
                        Original transaction ID of the Subscription Bundle or
                        Suite associated with this component transaction (Xcode
                        27 SDK).
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>bundleProductIdIOS</code>
                      </td>
                      <td>Product ID of the associated bundle or suite.</td>
                    </tr>
                    <tr>
                      <td>
                        <code>bundleSubscriptionGroupIdIOS</code>
                      </td>
                      <td>
                        Subscription-group ID of the associated bundle or suite.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>bundleTransactionIdIOS</code>
                      </td>
                      <td>
                        Bundle transaction ID linked to this component
                        transaction.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>previousOriginalTransactionIdIOS</code>
                      </td>
                      <td>
                        Original transaction replaced when moving between a
                        standalone subscription and a bundle.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>currencyCodeIOS</code>
                      </td>
                      <td>ISO 4217 currency code</td>
                    </tr>
                    <tr>
                      <td>
                        <code>currencySymbolIOS</code>
                      </td>
                      <td>Currency symbol</td>
                    </tr>
                    <tr>
                      <td>
                        <code>countryCodeIOS</code>
                      </td>
                      <td>Country code</td>
                    </tr>
                    <tr>
                      <td>
                        <code>renewalInfoIOS</code>
                      </td>
                      <td>
                        Subscription renewal information — see{' '}
                        <Link to="/docs/types/ios/renewal-info-ios">
                          <code>RenewalInfoIOS</code>
                        </Link>
                        .
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>advancedCommerceInfoIOS</code>
                      </td>
                      <td>
                        Advanced Commerce API metadata (iOS 18.4+, see{' '}
                        <a href="#advanced-commerce-info-ios">
                          AdvancedCommerceInfoIOS
                        </a>{' '}
                        below)
                      </td>
                    </tr>
                  </tbody>
                </table>

                <p style={{ marginTop: '1rem' }}>
                  <code>renewalInfoIOS</code> resolves to{' '}
                  <Link to="/docs/types/ios/renewal-info-ios">
                    <code>RenewalInfoIOS</code>
                  </Link>{' '}
                  — see that page for the full field reference.
                </p>

                <AnchorLink id="purchase-offer-ios" level="h4">
                  PurchaseOfferIOS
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
                        <code>id</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>
                        Offer identifier; empty when StoreKit reports none
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>type</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>
                        <code>introductory</code>, <code>promotional</code>,{' '}
                        <code>subscription-offer-code</code>,{' '}
                        <code>win-back</code>, or <code>unknown</code>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>paymentMode</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>
                        A{' '}
                        <Link to="/docs/types/ios/payment-mode-ios">
                          <code>PaymentModeIOS</code>
                        </Link>{' '}
                        wire value; <code>empty</code> when StoreKit reports
                        none
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div style={{ marginTop: '1rem' }}>
                  <AnchorLink id="advanced-commerce-info-ios" level="h4">
                    AdvancedCommerceInfoIOS{' '}
                    <span style={{ fontSize: '0.85rem', fontWeight: 'normal' }}>
                      (iOS 18.4+, from{' '}
                      <a
                        href="https://developer.apple.com/documentation/storekit/transaction/advancedcommerceinfo"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Transaction.AdvancedCommerceInfo
                      </a>
                      )
                    </span>
                  </AnchorLink>
                  <p>
                    Present only for transactions using the Advanced Commerce
                    API with generic SKU purchases. On Apple 27, each
                    item&apos;s <code>details.jsonRepresentation</code> also
                    contains a <code>partners</code> array with partner{' '}
                    <code>id</code> and <code>name</code> values.
                  </p>
                  <table className="doc-table" style={{ marginTop: '0.5rem' }}>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <code>items</code>
                        </td>
                        <td>
                          Items purchased in this transaction, as{' '}
                          <a href="#advanced-commerce-item-ios">
                            <code>AdvancedCommerceItemIOS</code>
                          </a>{' '}
                          entries
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <code>period</code>
                        </td>
                        <td>
                          Subscription period as a{' '}
                          <Link to="/docs/types/ios/subscription-period-ios#subscription-period-value-ios">
                            <code>SubscriptionPeriodValueIOS</code>
                          </Link>{' '}
                          (optional)
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <code>requestReferenceId</code>
                        </td>
                        <td>
                          Request reference identifier for tracking (optional)
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <code>taxCode</code>
                        </td>
                        <td>Tax code for the transaction (optional)</td>
                      </tr>
                      <tr>
                        <td>
                          <code>taxExclusivePrice</code>
                        </td>
                        <td>Price excluding tax, decimal string (optional)</td>
                      </tr>
                      <tr>
                        <td>
                          <code>estimatedTax</code>
                        </td>
                        <td>Estimated tax amount, decimal string (optional)</td>
                      </tr>
                      <tr>
                        <td>
                          <code>taxRate</code>
                        </td>
                        <td>Tax rate applied, decimal string (optional)</td>
                      </tr>
                      <tr>
                        <td>
                          <code>displayName</code>
                        </td>
                        <td>Optional display name</td>
                      </tr>
                      <tr>
                        <td>
                          <code>description</code>
                        </td>
                        <td>Optional description</td>
                      </tr>
                    </tbody>
                  </table>

                  <AnchorLink id="advanced-commerce-item-ios" level="h4">
                    AdvancedCommerceItemIOS
                  </AnchorLink>
                  <table className="doc-table" style={{ marginTop: '0.5rem' }}>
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
                          <code>details</code>
                        </td>
                        <td>
                          <code>AdvancedCommerceItemDetailsIOS?</code>
                        </td>
                        <td>
                          Item details; its <code>jsonRepresentation</code> is
                          the JSON string StoreKit reports
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <code>refunds</code>
                        </td>
                        <td>
                          <code>AdvancedCommerceRefundIOS[]?</code>
                        </td>
                        <td>
                          Refunds issued for this item; each carries its own{' '}
                          <code>jsonRepresentation</code> string
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <code>revocationDate</code>
                        </td>
                        <td>
                          <code>number?</code>
                        </td>
                        <td>
                          When access to this item was revoked, in milliseconds
                          since epoch
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ),
            android: (
              <>
                <AnchorLink id="purchase-android" level="h4">
                  PurchaseAndroid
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
                        <code>dataAndroid</code>
                      </td>
                      <td>
                        Canonical raw JSON purchase data for server validation
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>transactionId</code>
                      </td>
                      <td>Transaction ID (orderId)</td>
                    </tr>
                    <tr>
                      <td>
                        <code>signatureAndroid</code>
                      </td>
                      <td>INAPP_DATA_SIGNATURE for verification</td>
                    </tr>
                    <tr>
                      <td>
                        <code>autoRenewingAndroid</code>
                      </td>
                      <td>
                        Store-reported renewal status; null when unavailable.
                        Does not establish entitlement.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>isAcknowledgedAndroid</code>
                      </td>
                      <td>
                        Whether purchase has been acknowledged (must be done
                        within 3 days)
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>packageNameAndroid</code>
                      </td>
                      <td>Application package name</td>
                    </tr>
                    <tr>
                      <td>
                        <code>developerPayloadAndroid</code>
                      </td>
                      <td>Developer-specified payload string</td>
                    </tr>
                    <tr>
                      <td>
                        <code>obfuscatedAccountIdAndroid</code>
                      </td>
                      <td>Obfuscated account ID you provided</td>
                    </tr>
                    <tr>
                      <td>
                        <code>obfuscatedProfileIdAndroid</code>
                      </td>
                      <td>Obfuscated profile ID you provided</td>
                    </tr>
                    <tr>
                      <td>
                        <code>isSuspendedAndroid</code>
                      </td>
                      <td>
                        Whether the subscription is suspended due to payment
                        failure. Suspended subscriptions should NOT grant
                        entitlements - direct users to the subscription center
                        to resolve payment issues. (
                        <a
                          href="https://developer.android.com/google/play/billing/release-notes#8-1-0"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Billing Library 8.1.0+
                        </a>
                        )
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>pendingPurchaseUpdateAndroid</code>
                      </td>
                      <td>
                        A subscription change that is not in effect yet; null
                        when none is pending. On Google Play (
                        <a
                          href="https://developer.android.com/reference/com/android/billingclient/api/Purchase.PendingPurchaseUpdate"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Billing Library 7.0+
                        </a>
                        ), a <code>purchased</code> purchase with a pending
                        update means the requested change, such as a prepaid
                        top-up, upgrade, or downgrade, is still unpaid. On
                        Amazon, it is a term change deferred to the next
                        renewal, on the current receipt. Keep the current
                        plan&apos;s access only while it stays active. Start the
                        requested change only when it takes effect: on Google
                        Play when Play reports its own token as{' '}
                        <code>purchased</code>, on Amazon at the next renewal.
                        See{' '}
                        <a href="#pending-purchase-update-android">
                          PendingPurchaseUpdateAndroid
                        </a>{' '}
                        below.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>userIdAmazon</code>
                      </td>
                      <td>
                        Amazon Appstore user id from{' '}
                        <code>PurchaseResponse.getUserData().getUserId()</code>.
                        Only populated on the Amazon flavor; required together
                        with <code>purchaseToken</code> (receiptId) for
                        server-side{' '}
                        <a
                          href="https://developer.amazon.com/docs/in-app-purchasing/iap-rvs-for-android-apps.html"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Amazon RVS
                        </a>{' '}
                        receipt verification. Null on Google Play and Horizon.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>userMarketplaceAmazon</code>
                      </td>
                      <td>
                        Amazon Appstore marketplace (for example <code>US</code>{' '}
                        or <code>FR</code>). Only populated on the Amazon
                        flavor; null on Google Play and Horizon.
                      </td>
                    </tr>
                  </tbody>
                </table>

                <Callout kind="warning" title="Flutter 10">
                  Only <code>dataAndroid</code> is accepted. Custom adapters and
                  fixtures must use the canonical field. See{' '}
                  <Link to="/docs/updates/migration#flutter-original-json-android">
                    the migration schedule
                  </Link>
                  .
                </Callout>

                <div style={{ marginTop: '1rem' }}>
                  <AnchorLink id="pending-purchase-update-android" level="h4">
                    PendingPurchaseUpdateAndroid{' '}
                    <span style={{ fontSize: '0.85rem', fontWeight: 'normal' }}>
                      (from{' '}
                      <a
                        href="https://developer.android.com/reference/com/android/billingclient/api/Purchase.PendingPurchaseUpdate"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Purchase.PendingPurchaseUpdate
                      </a>
                      )
                    </span>
                  </AnchorLink>
                  <p>
                    The new products and token of a pending subscription change
                    on Google Play (Billing Library 7.0+) or Amazon.
                  </p>
                  <table className="doc-table" style={{ marginTop: '0.5rem' }}>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <code>products</code>
                        </td>
                        <td>Product IDs of the pending change.</td>
                      </tr>
                      <tr>
                        <td>
                          <code>purchaseToken</code>
                        </td>
                        <td>
                          On Google Play, the token of the pending change; on
                          Amazon, the current receipt ID.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ),
            web: (
              <>
                <AnchorLink id="purchase-web" level="h4">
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
                  <code>PurchaseWeb</code> is a purchase the hosted-checkout
                  server confirmed with the payment provider. Its{' '}
                  <code>store</code> and <code>storeId</code> are{' '}
                  <code>stripe</code> or <code>paddle</code>; another payment
                  provider is <code>unknown</code> with its own{' '}
                  <code>storeId</code>. Available in Client Protocol 2.0.0.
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
                        Same value as <code>id</code>, so code that reads it
                        from any purchase keeps working
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>purchaseToken</code>
                      </td>
                      <td>
                        <code>string?</code>
                      </td>
                      <td>
                        The payment provider&apos;s checkout reference: a Stripe
                        Checkout Session id (<code>cs_…</code>) or a Paddle
                        transaction id (<code>txn_…</code>). Send it to IAPKit
                        as{' '}
                        <Link to="/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-stripe-props">
                          <code>stripe.checkoutSessionId</code>
                        </Link>{' '}
                        or{' '}
                        <Link to="/docs/types/verify-purchase-with-provider-props#request-verify-purchase-with-iapkit-paddle-props">
                          <code>paddle.transactionId</code>
                        </Link>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>isFinishedWeb</code>
                      </td>
                      <td>
                        <code>boolean</code>
                      </td>
                      <td>
                        False until <code>finishTransaction</code>; a finished
                        consumable leaves the available purchases
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            windows: (
              <>
                <AnchorLink id="purchase-windows" level="h4">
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
                  <code>PurchaseWindows</code> is a purchase read from the
                  Microsoft Store on the signed-in Microsoft account. Its{' '}
                  <code>store</code> and <code>storeId</code> are always{' '}
                  <code>microsoft</code>. The Store client API issues no
                  transaction id and no receipt, so <code>transactionId</code>{' '}
                  and <code>purchaseToken</code> are null. Available in Client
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
                        <code>id</code>
                      </td>
                      <td>
                        <code>string</code>
                      </td>
                      <td>
                        The Store ID of the license for an owned add-on; an id
                        the adapter generates for a consumable
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>transactionDate</code>
                      </td>
                      <td>
                        <code>number</code>
                      </td>
                      <td>
                        When the app saw the purchase complete (epoch ms); 0 for
                        a license read back from the Store
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>isFinishedWindows</code>
                      </td>
                      <td>
                        <code>boolean</code>
                      </td>
                      <td>
                        False until <code>finishTransaction</code>; true for a
                        license read back from the Store. Finishing a consumable
                        reports it fulfilled
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>expirationDateWindows</code>
                      </td>
                      <td>
                        <code>number?</code>
                      </td>
                      <td>
                        When the license expires (epoch ms); null for a license
                        that never expires
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
          }}
        </PlatformTabs>
      </section>

      <section>
        <AnchorLink id="purchase-options" level="h2">
          PurchaseOptions
        </AnchorLink>
        <p>
          Optional input to{' '}
          <Link to="/docs/apis/get-available-purchases">
            <code>getAvailablePurchases</code>
          </Link>
          . PurchaseOptions does not have its own dedicated page — it lives here
          next to <code>Purchase</code> because every field is platform-
          specific and changes which subset of purchases the query returns.
        </p>
        <p>
          All fields are optional; pass <code>null</code> / omit the argument
          entirely to use defaults. iOS-only fields are ignored on Android (and
          vice-versa).
        </p>
        <table className="doc-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Platform</th>
              <th>Default</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>alsoPublishToEventListenerIOS</code>
              </td>
              <td>iOS</td>
              <td>
                <code>false</code>
              </td>
              <td>
                When <code>true</code>, verified purchases are emitted on{' '}
                <Link to="/docs/events/purchase-updated-listener">
                  <code>purchaseUpdatedListener</code>
                </Link>{' '}
                even if another entry fails verification and the query rejects.
                See{' '}
                <Link to="/docs/apis/get-available-purchases#failure-semantics">
                  failure semantics
                </Link>
                .
              </td>
            </tr>
            <tr>
              <td>
                <code>onlyIncludeActiveItemsIOS</code>
              </td>
              <td>iOS</td>
              <td>
                <Link to="/docs/apis/get-available-purchases#parameters">
                  Varies by SDK
                </Link>
              </td>
              <td>
                Switches the query from <code>Transaction.all</code> (full
                StoreKit 2 history, including refunded / revoked entries) to{' '}
                <code>Transaction.currentEntitlements</code>, which narrows the
                result to active non-consumables and live subscriptions.
              </td>
            </tr>
            <tr>
              <td>
                <code>includeSuspendedAndroid</code>
              </td>
              <td>Android</td>
              <td>
                <code>false</code>
              </td>
              <td>
                When <code>true</code>, includes subscriptions in a paused or
                grace-period state in the returned list. Suspended subscriptions
                should not grant entitlements — see{' '}
                <code>isSuspendedAndroid</code> on the Purchase fields above.
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default Purchase;
