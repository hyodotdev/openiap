import { Link } from 'react-router-dom';
import CodeBlock from '../../components/CodeBlock';
import LanguageTabs from '../../components/LanguageTabs';
import PlatformTabs from '../../components/PlatformTabs';
import SEO from '../../components/SEO';
import { useScrollToHash } from '../../hooks/useScrollToHash';

function Errors() {
  useScrollToHash();

  return (
    <div className="doc-page">
      <SEO
        title="Error Codes"
        description="OpenIAP error codes reference. Handle PurchaseError, user cancellation, network errors, and platform-specific error codes for iOS and Android."
        path="/docs/errors"
        keywords="IAP errors, PurchaseError, error codes, user cancelled, network error, billing unavailable, item already owned, IAP troubleshooting"
      />
      <h1>Error Codes</h1>

      <section>
        <h2 id="error-structure">Error Structure</h2>
        <p>
          All purchase errors follow a consistent structure for easy handling.
          The <code>PurchaseError</code> shape is defined below. Web and desktop
          purchases use the same codes; the references for{' '}
          <Link to="/docs/guides/hosted-checkout-reference#errors">
            hosted checkout
          </Link>{' '}
          and the{' '}
          <Link to="/docs/guides/microsoft-store-reference#errors">
            Microsoft Store
          </Link>{' '}
          list what causes each one.
        </p>
        <p>
          React Native IAP rejects with an <code>Error</code> carrying these
          structured fields. Read <code>error.code</code> and the diagnostic
          properties directly; <code>error.message</code> is human-readable
          text. Rebuild the native app after upgrading to 17.3.0 to enable
          structured error transport. Older native binaries use the
          compatibility decoder through 17.x. The string parser{' '}
          <code>parseErrorStringToJsonObj</code> and cancellation detection from
          strings or <code>Error.message</code> without a <code>code</code> are
          deprecated and removed in react-native-iap 18.0.0. Pass structured
          errors to <code>isUserCancelledError</code>; these remain supported.
        </p>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`interface PurchaseError {
  code: ErrorCode;        // Generated kebab-case error enum
  message: string;        // Human-readable message
  productId?: string;     // Related product SKU (if applicable)
  debugMessage?: string;  // Raw diagnostic from the billing layer (e.g. Play's BillingResult.debugMessage)
  responseCode?: number;  // Android QueryProduct BillingResult.responseCode
  productIds?: string[];  // Android QueryProduct requested IDs
  productType?: string;   // Android BillingClient product type
  isEmptyProductList?: boolean; // Android QueryProduct returned no products
  subResponseCodeAndroid?: SubResponseCodeAndroid; // Play purchase-update detail
}`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`struct PurchaseError: Codable {
    let code: ErrorCode    // Generated error enum
    let message: String    // Human-readable message
    let productId: String? // Related product SKU (if applicable)
    let debugMessage: String? // Raw diagnostic (e.g. StoreKit error.localizedDescription)
    let responseCode: Int? // Android QueryProduct BillingResult.responseCode
    let productIds: [String]? // Android QueryProduct requested IDs
    let productType: String? // Android BillingClient product type
    let isEmptyProductList: Bool? // Android QueryProduct returned no products
    let subResponseCodeAndroid: SubResponseCodeAndroid? // Play purchase-update detail
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`data class PurchaseError(
    val code: ErrorCode,            // Generated error enum
    val message: String,            // Human-readable message
    val productId: String? = null,  // Related product SKU (if applicable)
    val debugMessage: String? = null, // Raw BillingResult.debugMessage from Google Play
    val responseCode: Int? = null,   // Android QueryProduct BillingResult.responseCode
    val productIds: List<String>? = null, // Android QueryProduct requested IDs
    val productType: String? = null, // Android BillingClient product type
    val isEmptyProductList: Boolean? = null, // Android returned no products
    val subResponseCodeAndroid: SubResponseCodeAndroid? = null // Play purchase-update detail
)`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`data class PurchaseError(
    val code: ErrorCode,            // Generated error enum
    val message: String,            // Human-readable message
    val productId: String? = null,  // Related product SKU (if applicable)
    val debugMessage: String? = null, // Raw diagnostic from the underlying billing layer
    val responseCode: Int? = null,   // Android QueryProduct BillingResult.responseCode
    val productIds: List<String>? = null, // Android QueryProduct requested IDs
    val productType: String? = null, // Android BillingClient product type
    val isEmptyProductList: Boolean? = null, // Android returned no products
    val subResponseCodeAndroid: SubResponseCodeAndroid? = null // Play purchase-update detail
)`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`class PurchaseError {
  final ErrorCode code;     // Generated error enum
  final String message;     // Human-readable message
  final String? productId;  // Related product SKU (if applicable)
  final String? debugMessage; // Raw BillingResult.debugMessage on Android
  final int? responseCode;  // Android QueryProduct BillingResult.responseCode
  final List<String>? productIds; // Android QueryProduct requested IDs
  final String? productType; // Android BillingClient product type
  final bool? isEmptyProductList; // Android returned no products
  final SubResponseCodeAndroid? subResponseCodeAndroid; // Play purchase-update detail
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;
using OpenIap.Maui;

public sealed record PurchaseError
{
    public required ErrorCode Code { get; init; } // Error code constant
    public required string Message { get; init; } // Human-readable message
    public string? ProductId { get; init; } // Related product SKU
    public string? DebugMessage { get; init; } // Raw billing diagnostic
    public int? ResponseCode { get; init; } // Android QueryProduct responseCode
    public IReadOnlyList<string>? ProductIds { get; init; } // Android requested IDs
    public string? ProductType { get; init; } // Android BillingClient product type
    public bool? IsEmptyProductList { get; init; } // Android returned no products
    public SubResponseCodeAndroid? SubResponseCodeAndroid { get; init; } // Play purchase-update detail
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`class PurchaseError:

	var code: ErrorCode              # Generated error enum
	var message: String              # Human-readable message
	var product_id: Variant = null   # Related product SKU (if applicable)
	var debug_message: Variant = null # Raw diagnostic from the billing layer
	var response_code: Variant = null # Android QueryProduct BillingResult.responseCode
	var product_ids: Array[String] = [] # Android QueryProduct requested IDs
	var product_type: Variant = null  # Android BillingClient product type
	var is_empty_product_list: Variant = null # Android returned no products
	var sub_response_code_android: Variant = null # SubResponseCodeAndroid when present`}</CodeBlock>
            ),
          }}
        </LanguageTabs>
      </section>

      <section>
        <h2>Common Error Codes</h2>

        <h3>User Action Errors</h3>
        <table className="error-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Description</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>UserCancelled</code>
              </td>
              <td>User cancelled the purchase flow</td>
              <td>No action needed, expected behavior</td>
            </tr>
            <tr>
              <td>
                <code>UserError</code>
              </td>
              <td>User-related error during purchase</td>
              <td>Check user account status</td>
            </tr>
            <tr>
              <td>
                <code>DeferredPayment</code>
              </td>
              <td>Payment was deferred (pending family approval, etc.)</td>
              <td>Wait for payment approval</td>
            </tr>
            <tr>
              <td>
                <code>Interrupted</code>
              </td>
              <td>Purchase flow was interrupted</td>
              <td>Retry the purchase</td>
            </tr>
          </tbody>
        </table>

        <h3>Product Errors</h3>
        <table className="error-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Description</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>ItemUnavailable</code>
              </td>
              <td>Product not available in store</td>
              <td>Check product configuration in store console</td>
            </tr>
            <tr>
              <td>
                <code>SkuNotFound</code>
              </td>
              <td>SKU not found in product list</td>
              <td>Verify SKU exists in store configuration</td>
            </tr>
            <tr>
              <td>
                <code>SkuOfferMismatch</code>
              </td>
              <td>
                The store cannot sell the offer you asked for, or the
                subscription has no offers
              </td>
              <td>
                Android: fetch the product again and send one of its offer
                tokens, only one per SKU on Meta Horizon. iOS: check that the
                user is eligible and that the offer ID, price and signed
                parameters are right
              </td>
            </tr>
            <tr>
              <td>
                <code>QueryProduct</code>
              </td>
              <td>Failed to query product details</td>
              <td>Check product IDs and retry</td>
            </tr>
            <tr>
              <td>
                <code>AlreadyOwned</code>
              </td>
              <td>Item already owned by user</td>
              <td>Restore purchases to unlock content</td>
            </tr>
            <tr>
              <td>
                <code>ItemNotOwned</code>
              </td>
              <td>Item not owned by user</td>
              <td>Purchase the item first</td>
            </tr>
            <tr>
              <td>
                <code>PurchaseInProgress</code>
              </td>
              <td>
                A second purchase request while one is still running, such as a
                double tap on Buy (Android). The first purchase continues.
              </td>
              <td>
                Nothing to undo: ignore it, or keep the Buy button disabled
                while a purchase runs
              </td>
            </tr>
            <tr>
              <td>
                <code>DuplicatePurchase</code>
              </td>
              <td>
                Deprecated: no store reports it. Scheduled for removal in client
                protocol 3.0.0.
              </td>
              <td>
                Handle <code>PurchaseInProgress</code> instead
              </td>
            </tr>
          </tbody>
        </table>

        <div className="info-note">
          <strong>User cancellation:</strong> The canonical serialized value is{' '}
          <code>user-cancelled</code>. Some wrappers still normalize legacy{' '}
          <code>E_USER_CANCELLED</code> aliases for compatibility, but new app
          code should compare the generated <code>ErrorCode.UserCancelled</code>{' '}
          enum value or the <code>user-cancelled</code> wire value. The Amazon
          Appstore reports a cancelled purchase as a failed one, so on Amazon a
          cancel arrives as <code>purchase-error</code>. It arrives as{' '}
          <code>user-cancelled</code> only when the app comes back with no
          Appstore answer.
        </div>

        <div className="info-note">
          <strong>Android diagnostics:</strong> <code>QueryProduct</code> errors
          from <code>openiap-google</code> 2.1.4 and later include the Google
          Play Billing <code>responseCode</code>, <code>debugMessage</code>,
          requested <code>productIds</code>, requested <code>productType</code>,
          and <code>isEmptyProductList</code> when available. Use these
          diagnostics to distinguish Play Console product setup issues from
          transient BillingClient failures. In OpenIAP 2.3.0 /{' '}
          <code>openiap-google</code> 2.3.1, purchase-update failures also carry{' '}
          <code>subResponseCodeAndroid</code> (requires Play Billing 8.0+) when
          Play Billing provides a more specific reason such as insufficient
          funds or offer ineligibility.
        </div>

        <div className="info-note">
          <strong>Android provider codes:</strong> the wrappers forward the
          provider&apos;s Android error code where they returned fixed codes;
          handle specific codes such as <code>not-prepared</code>. See the{' '}
          <Link to="/docs/updates/migration#provider-contract-error-codes">
            error-code upgrade notes
          </Link>
          .
        </div>

        <h3>Network & Service Errors</h3>
        <table className="error-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Description</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>NetworkError</code>
              </td>
              <td>Network connection error</td>
              <td>Check internet connection and retry</td>
            </tr>
            <tr>
              <td>
                <code>ServiceError</code>
              </td>
              <td>Store service error</td>
              <td>Wait and retry, check store service status</td>
            </tr>
            <tr>
              <td>
                <code>RemoteError</code>
              </td>
              <td>Remote server error</td>
              <td>Check server logs, retry request</td>
            </tr>
            <tr>
              <td>
                <code>InitConnection</code>
              </td>
              <td>Failed to initialize store connection</td>
              <td>Check store service availability and retry</td>
            </tr>
            <tr>
              <td>
                <code>ServiceDisconnected</code>
              </td>
              <td>Store service disconnected</td>
              <td>Reconnect to the store service</td>
            </tr>
            <tr>
              <td>
                <code>ServiceTimeout</code>
              </td>
              <td>
                Request reached the billing service timeout (Google Play 8.x+),
                or a launched Android purchase reported no result: Google Play
                after 15 minutes and an owned-purchase check, Meta Horizon after
                about 5 minutes. On iOS, kmp-iap throws it when{' '}
                <code>initConnection</code> or <code>endConnection</code> gets
                no answer within 15 seconds
              </td>
              <td>
                Retry the call after a short delay; before retrying a purchase,
                call <code>getAvailablePurchases</code> in case it completed
              </td>
            </tr>
            <tr>
              <td>
                <code>ConnectionClosed</code>
              </td>
              <td>Connection to store service was closed</td>
              <td>Reinitialize connection and retry</td>
            </tr>
            <tr>
              <td>
                <code>IapNotAvailable</code>
              </td>
              <td>In-app purchase service not available</td>
              <td>Check device settings and IAP availability</td>
            </tr>
            <tr>
              <td>
                <code>BillingUnavailable</code>
              </td>
              <td>Billing service is unavailable</td>
              <td>Check Google Play/App Store availability</td>
            </tr>
            <tr>
              <td>
                <code>FeatureNotSupported</code>
              </td>
              <td>Requested feature not supported</td>
              <td>Check device/OS version compatibility</td>
            </tr>
            <tr>
              <td>
                <code>SyncError</code>
              </td>
              <td>Synchronization error with store</td>
              <td>Retry synchronization</td>
            </tr>
          </tbody>
        </table>

        <h3>Validation Errors</h3>
        <table className="error-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Description</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>PurchaseVerificationFailed</code>
              </td>
              <td>Purchase verification failed</td>
              <td>Check verification logic, retry validation</td>
            </tr>
            <tr>
              <td>
                <code>PurchaseVerificationFinished</code>
              </td>
              <td>Purchase verification already completed</td>
              <td>Verification already completed, check records</td>
            </tr>
            <tr>
              <td>
                <code>PurchaseVerificationFinishFailed</code>
              </td>
              <td>Failed to finish purchase verification</td>
              <td>Check verification state and retry</td>
            </tr>
            <tr>
              <td>
                <code>TransactionValidationFailed</code>
              </td>
              <td>Transaction validation failed</td>
              <td>Verify transaction data and retry</td>
            </tr>
            <tr>
              <td>
                <code>EmptySkuList</code>
              </td>
              <td>Empty SKU list provided</td>
              <td>Provide at least one SKU to query</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Error Handling Examples</h2>

        <h3>Error Handling Pattern</h3>
        <p>
          Implement error handlers that respond appropriately to each error
          type:
        </p>
        <ul>
          <li>
            <strong>User Cancellation</strong> - Silent handling, no alerts
          </li>
          <li>
            <strong>Product Issues</strong> - Inform user about availability
          </li>
          <li>
            <strong>Ownership Conflicts</strong> - Trigger purchase restoration
          </li>
          <li>
            <strong>Network Errors</strong> - Suggest retry with backoff
          </li>
          <li>
            <strong>Unknown Errors</strong> - Generic fallback message
          </li>
        </ul>

        <h3>User Cancellation</h3>
        <p>
          Treat user cancellation as an expected result of the purchase flow. Do
          not show an error alert, retry automatically, or report it as a
          service failure.
        </p>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`import { ErrorCode } from 'react-native-iap';

function isUserCancellation(error: { code?: unknown }) {
  return error.code === ErrorCode.UserCancelled || error.code === 'user-cancelled';
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`try {
    // Call a purchase or iOS-only API.
} catch (error: PurchaseException) {
    if (error.error.code == ErrorCode.UserCancelled) return
    throw error
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`try {
  // Call a purchase or iOS-only API.
} on PurchaseError catch (error) {
  if (error.code == ErrorCode.UserCancelled) return;
  rethrow;
}`}</CodeBlock>
            ),
          }}
        </LanguageTabs>

        <h3 id="retry-strategy">Retry Strategy</h3>
        <p>Implement retry logic for transient errors:</p>
        <div className="info-note">
          Choose a recovery strategy for the failed operation and store. These
          are app-level suggestions, not automatic retries for every SDK call.
          Before retrying a purchase, reconcile pending receipts, completed or
          owned purchases, and your app&apos;s purchase records. A lost reply
          can follow a successful payment.
        </div>
        <table className="error-table">
          <thead>
            <tr>
              <th>Error Type</th>
              <th>Can Retry</th>
              <th>Strategy</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>NetworkError</td>
              <td>Yes</td>
              <td>Exponential backoff (2^n seconds)</td>
            </tr>
            <tr>
              <td>ServiceError</td>
              <td>Yes</td>
              <td>Linear backoff (n * 5 seconds)</td>
            </tr>
            <tr>
              <td>RemoteError</td>
              <td>Yes</td>
              <td>Fixed delay (10 seconds)</td>
            </tr>
            <tr>
              <td>ConnectionClosed</td>
              <td>Yes</td>
              <td>Reinitialize and retry</td>
            </tr>
            <tr>
              <td>SyncError</td>
              <td>Yes</td>
              <td>Exponential backoff</td>
            </tr>
            <tr>
              <td>UserCancelled</td>
              <td>No</td>
              <td>Do not retry</td>
            </tr>
            <tr>
              <td>PurchaseInProgress</td>
              <td>No</td>
              <td>Ignore it and show no failure</td>
            </tr>
            <tr>
              <td>AlreadyOwned</td>
              <td>No</td>
              <td>Restore instead</td>
            </tr>
            <tr>
              <td>DeferredPayment</td>
              <td>No</td>
              <td>Wait for approval</td>
            </tr>
            <tr>
              <td>NotPrepared</td>
              <td>No</td>
              <td>Initialize connection first</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Platform-Specific Error Handling</h2>

        <PlatformTabs>
          {{
            ios: (
              <>
                <h3>iOS Error Codes</h3>
                <table className="error-table">
                  <thead>
                    <tr>
                      <th>Native Code</th>
                      <th>Mapped Error</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>0</td>
                      <td>Unknown</td>
                      <td>Unknown error</td>
                    </tr>
                    <tr>
                      <td>1</td>
                      <td>UserCancelled</td>
                      <td>User cancelled transaction</td>
                    </tr>
                    <tr>
                      <td>2</td>
                      <td>NetworkError</td>
                      <td>Network unavailable</td>
                    </tr>
                    <tr>
                      <td>3</td>
                      <td>ItemUnavailable</td>
                      <td>Product not available</td>
                    </tr>
                    <tr>
                      <td>4</td>
                      <td>ServiceError</td>
                      <td>App Store service error</td>
                    </tr>
                    <tr>
                      <td>5</td>
                      <td>PurchaseVerificationFailed</td>
                      <td>Purchase verification failed</td>
                    </tr>
                    <tr>
                      <td>6</td>
                      <td>AlreadyOwned</td>
                      <td>Product already purchased</td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
            android: (
              <>
                <h3>Android Response Codes</h3>
                <table className="error-table">
                  <thead>
                    <tr>
                      <th>Response Code</th>
                      <th>Mapped Error</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>0</td>
                      <td>OK</td>
                      <td>Success</td>
                    </tr>
                    <tr>
                      <td>1</td>
                      <td>UserCancelled</td>
                      <td>User pressed back or cancelled</td>
                    </tr>
                    <tr>
                      <td>2</td>
                      <td>ServiceError</td>
                      <td>Network connection down</td>
                    </tr>
                    <tr>
                      <td>3</td>
                      <td>ServiceError</td>
                      <td>Billing API unavailable</td>
                    </tr>
                    <tr>
                      <td>4</td>
                      <td>ItemUnavailable</td>
                      <td>Requested product not available</td>
                    </tr>
                    <tr>
                      <td>5</td>
                      <td>DeveloperError</td>
                      <td>Invalid arguments provided</td>
                    </tr>
                    <tr>
                      <td>6</td>
                      <td>Unknown</td>
                      <td>Fatal error during API action</td>
                    </tr>
                    <tr>
                      <td>7</td>
                      <td>AlreadyOwned</td>
                      <td>Item already owned</td>
                    </tr>
                    <tr>
                      <td>8</td>
                      <td>ItemNotOwned</td>
                      <td>Item not owned</td>
                    </tr>
                  </tbody>
                </table>
              </>
            ),
          }}
        </PlatformTabs>

        <h3>ErrorCode Enum (Unified)</h3>
        <p>
          Complete list of error codes that can be returned by the IAP library.
        </p>
        <LanguageTabs>
          {{
            typescript: (
              <CodeBlock language="typescript">{`enum ErrorCode {
  Unknown = 'unknown',
  UserCancelled = 'user-cancelled',
  UserError = 'user-error',
  ItemUnavailable = 'item-unavailable',
  RemoteError = 'remote-error',
  NetworkError = 'network-error',
  ServiceError = 'service-error',
  PurchaseVerificationFailed = 'purchase-verification-failed',
  PurchaseVerificationFinished = 'purchase-verification-finished',
  PurchaseVerificationFinishFailed = 'purchase-verification-finish-failed',
  NotPrepared = 'not-prepared',
  NotEnded = 'not-ended',
  AlreadyOwned = 'already-owned',
  DeveloperError = 'developer-error',
  BillingResponseJsonParseError = 'billing-response-json-parse-error',
  DeferredPayment = 'deferred-payment',
  Interrupted = 'interrupted',
  IapNotAvailable = 'iap-not-available',
  PurchaseError = 'purchase-error',
  SyncError = 'sync-error',
  TransactionValidationFailed = 'transaction-validation-failed',
  ActivityUnavailable = 'activity-unavailable',
  AlreadyPrepared = 'already-prepared',
  Pending = 'pending',
  ConnectionClosed = 'connection-closed',
  InitConnection = 'init-connection',
  ServiceDisconnected = 'service-disconnected',
  ServiceTimeout = 'service-timeout',
  QueryProduct = 'query-product',
  SkuNotFound = 'sku-not-found',
  SkuOfferMismatch = 'sku-offer-mismatch',
  ItemNotOwned = 'item-not-owned',
  BillingUnavailable = 'billing-unavailable',
  FeatureNotSupported = 'feature-not-supported',
  EmptySkuList = 'empty-sku-list',
  DuplicatePurchase = 'duplicate-purchase', // Deprecated; removal scheduled for client protocol 3.0.0
  PurchaseInProgress = 'purchase-in-progress',
}`}</CodeBlock>
            ),
            swift: (
              <CodeBlock language="swift">{`enum ErrorCode {
    case unknown
    case userCancelled
    case userError
    case itemUnavailable
    case remoteError
    case networkError
    case serviceError
    case purchaseVerificationFailed
    case purchaseVerificationFinished
    case purchaseVerificationFinishFailed
    case notPrepared
    case notEnded
    case alreadyOwned
    case developerError
    case billingResponseJsonParseError
    case deferredPayment
    case interrupted
    case iapNotAvailable
    case purchaseError
    case syncError
    case transactionValidationFailed
    case activityUnavailable
    case alreadyPrepared
    case pending
    case connectionClosed
    case initConnection
    case serviceDisconnected
    case serviceTimeout
    case queryProduct
    case skuNotFound
    case skuOfferMismatch
    case itemNotOwned
    case billingUnavailable
    case featureNotSupported
    case emptySkuList
    case duplicatePurchase // Deprecated; removal scheduled for client protocol 3.0.0
    case purchaseInProgress
}`}</CodeBlock>
            ),
            kotlin: (
              <CodeBlock language="kotlin">{`enum class ErrorCode {
    Unknown,
    UserCancelled,
    UserError,
    ItemUnavailable,
    RemoteError,
    NetworkError,
    ServiceError,
    PurchaseVerificationFailed,
    PurchaseVerificationFinished,
    PurchaseVerificationFinishFailed,
    NotPrepared,
    NotEnded,
    AlreadyOwned,
    DeveloperError,
    BillingResponseJsonParseError,
    DeferredPayment,
    Interrupted,
    IapNotAvailable,
    PurchaseError,
    SyncError,
    TransactionValidationFailed,
    ActivityUnavailable,
    AlreadyPrepared,
    Pending,
    ConnectionClosed,
    InitConnection,
    ServiceDisconnected,
    ServiceTimeout,
    QueryProduct,
    SkuNotFound,
    SkuOfferMismatch,
    ItemNotOwned,
    BillingUnavailable,
    FeatureNotSupported,
    EmptySkuList,
    DuplicatePurchase, // Deprecated; removal scheduled for client protocol 3.0.0
    PurchaseInProgress,
}`}</CodeBlock>
            ),
            kmp: (
              <CodeBlock language="kotlin">{`enum class ErrorCode {
    Unknown,
    UserCancelled,
    UserError,
    ItemUnavailable,
    RemoteError,
    NetworkError,
    ServiceError,
    PurchaseVerificationFailed,
    PurchaseVerificationFinished,
    PurchaseVerificationFinishFailed,
    NotPrepared,
    NotEnded,
    AlreadyOwned,
    DeveloperError,
    BillingResponseJsonParseError,
    DeferredPayment,
    Interrupted,
    IapNotAvailable,
    PurchaseError,
    SyncError,
    TransactionValidationFailed,
    ActivityUnavailable,
    AlreadyPrepared,
    Pending,
    ConnectionClosed,
    InitConnection,
    ServiceDisconnected,
    ServiceTimeout,
    QueryProduct,
    SkuNotFound,
    SkuOfferMismatch,
    ItemNotOwned,
    BillingUnavailable,
    FeatureNotSupported,
    EmptySkuList,
    DuplicatePurchase, // Deprecated; removal scheduled for client protocol 3.0.0
    PurchaseInProgress,
}`}</CodeBlock>
            ),
            dart: (
              <CodeBlock language="dart">{`enum ErrorCode {
  Unknown,
  UserCancelled,
  UserError,
  ItemUnavailable,
  RemoteError,
  NetworkError,
  ServiceError,
  PurchaseVerificationFailed,
  PurchaseVerificationFinished,
  PurchaseVerificationFinishFailed,
  NotPrepared,
  NotEnded,
  AlreadyOwned,
  DeveloperError,
  BillingResponseJsonParseError,
  DeferredPayment,
  Interrupted,
  IapNotAvailable,
  PurchaseError,
  SyncError,
  TransactionValidationFailed,
  ActivityUnavailable,
  AlreadyPrepared,
  Pending,
  ConnectionClosed,
  InitConnection,
  ServiceDisconnected,
  ServiceTimeout,
  QueryProduct,
  SkuNotFound,
  SkuOfferMismatch,
  ItemNotOwned,
  BillingUnavailable,
  FeatureNotSupported,
  EmptySkuList,
  DuplicatePurchase, // Deprecated; removal scheduled for client protocol 3.0.0
  PurchaseInProgress,
}`}</CodeBlock>
            ),
            csharp: (
              <CodeBlock language="csharp">{`using OpenIap;

public enum ErrorCode
{
    Unknown,
    UserCancelled,
    UserError,
    ItemUnavailable,
    RemoteError,
    NetworkError,
    ServiceError,
    PurchaseVerificationFailed,
    PurchaseVerificationFinished,
    PurchaseVerificationFinishFailed,
    NotPrepared,
    NotEnded,
    AlreadyOwned,
    DeveloperError,
    BillingResponseJsonParseError,
    DeferredPayment,
    Interrupted,
    IapNotAvailable,
    PurchaseError,
    SyncError,
    TransactionValidationFailed,
    ActivityUnavailable,
    AlreadyPrepared,
    Pending,
    ConnectionClosed,
    InitConnection,
    ServiceDisconnected,
    ServiceTimeout,
    QueryProduct,
    SkuNotFound,
    SkuOfferMismatch,
    ItemNotOwned,
    BillingUnavailable,
    FeatureNotSupported,
    EmptySkuList,
    DuplicatePurchase, // Deprecated; removal scheduled for client protocol 3.0.0
    PurchaseInProgress,
}`}</CodeBlock>
            ),
            gdscript: (
              <CodeBlock language="gdscript">{`enum ErrorCode {
    UNKNOWN,
    USER_CANCELLED,
    USER_ERROR,
    ITEM_UNAVAILABLE,
    REMOTE_ERROR,
    NETWORK_ERROR,
    SERVICE_ERROR,
    PURCHASE_VERIFICATION_FAILED,
    PURCHASE_VERIFICATION_FINISHED,
    PURCHASE_VERIFICATION_FINISH_FAILED,
    NOT_PREPARED,
    NOT_ENDED,
    ALREADY_OWNED,
    DEVELOPER_ERROR,
    BILLING_RESPONSE_JSON_PARSE_ERROR,
    DEFERRED_PAYMENT,
    INTERRUPTED,
    IAP_NOT_AVAILABLE,
    PURCHASE_ERROR,
    SYNC_ERROR,
    TRANSACTION_VALIDATION_FAILED,
    ACTIVITY_UNAVAILABLE,
    ALREADY_PREPARED,
    PENDING,
    CONNECTION_CLOSED,
    INIT_CONNECTION,
    SERVICE_DISCONNECTED,
    SERVICE_TIMEOUT,
    QUERY_PRODUCT,
    SKU_NOT_FOUND,
    SKU_OFFER_MISMATCH,
    ITEM_NOT_OWNED,
    BILLING_UNAVAILABLE,
    FEATURE_NOT_SUPPORTED,
    EMPTY_SKU_LIST,
    DUPLICATE_PURCHASE, # Deprecated; removal scheduled for client protocol 3.0.0
    PURCHASE_IN_PROGRESS,
}`}</CodeBlock>
            ),
          }}
        </LanguageTabs>
      </section>

      <section>
        <h2>Testing Error Scenarios</h2>

        <h3>Testing Error Scenarios</h3>
        <h4>iOS Sandbox Testing</h4>
        <table className="error-table">
          <thead>
            <tr>
              <th>Test Account</th>
              <th>Simulated Error</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>test.purchase.failed@example.com</td>
              <td>PurchaseVerificationFailed</td>
            </tr>
            <tr>
              <td>test.purchase.cancelled@example.com</td>
              <td>UserCancelled</td>
            </tr>
            <tr>
              <td>test.purchase.unavailable@example.com</td>
              <td>ItemUnavailable</td>
            </tr>
          </tbody>
        </table>

        <h4>Android Testing Methods</h4>
        <table className="error-table">
          <thead>
            <tr>
              <th>Test Method</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>License Testing</td>
              <td>
                Add test accounts in Google Play Console for real purchases
                without charges
              </td>
            </tr>
            <tr>
              <td>Internal Testing Track</td>
              <td>Deploy to internal testers for production-like testing</td>
            </tr>
            <tr>
              <td>Closed Testing</td>
              <td>
                Test with limited group of users before production release
              </td>
            </tr>
            <tr>
              <td>Test Cards (Sandbox)</td>
              <td>Use test payment methods configured in Play Console</td>
            </tr>
          </tbody>
        </table>
        <div
          style={{
            background: 'rgba(255, 200, 0, 0.1)',
            border: '1px solid rgba(255, 200, 0, 0.3)',
            borderRadius: '0.5rem',
            padding: '1rem',
            marginTop: '1rem',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.875rem' }}>
            <strong>⚠️ Important:</strong> Static test product IDs like{' '}
            <code>android.test.purchased</code> are <strong>deprecated</strong>{' '}
            and no longer work. Use real product IDs with test accounts instead.{' '}
            <Link to="/docs/updates/releases">
              See Releases page for details →
            </Link>
          </p>
        </div>

        <h3>Development Testing</h3>
        <p>
          For development testing, consider implementing mock error generators
          that can simulate various error conditions without requiring actual
          purchases. This allows you to:
        </p>
        <ul>
          <li>Test error handling UI flows</li>
          <li>Verify analytics tracking</li>
          <li>Validate retry logic</li>
          <li>Ensure proper error recovery</li>
        </ul>
      </section>
    </div>
  );
}

export default Errors;
