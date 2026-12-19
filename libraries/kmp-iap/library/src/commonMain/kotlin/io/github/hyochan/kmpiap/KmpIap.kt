package io.github.hyochan.kmpiap

import io.github.hyochan.kmpiap.openiap.*
import io.github.hyochan.kmpiap.dsl.*
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow

/**
 * KMP IAP Library
 * Main entry point that exports all public APIs
 * 
 * This library provides a unified API for in-app purchases across iOS and Android,
 * matching the API design of flutter_inapp_purchase and expo-iap
 */

// Re-export all types
typealias Product = io.github.hyochan.kmpiap.openiap.Product
typealias ProductAndroid = io.github.hyochan.kmpiap.openiap.ProductAndroid
typealias ProductIOS = io.github.hyochan.kmpiap.openiap.ProductIOS
typealias SubscriptionProduct = io.github.hyochan.kmpiap.openiap.ProductSubscription
typealias SubscriptionProductAndroid = io.github.hyochan.kmpiap.openiap.ProductSubscriptionAndroid
typealias SubscriptionProductIOS = io.github.hyochan.kmpiap.openiap.ProductSubscriptionIOS
typealias Purchase = io.github.hyochan.kmpiap.openiap.Purchase
typealias PurchaseAndroid = io.github.hyochan.kmpiap.openiap.PurchaseAndroid
typealias PurchaseIOS = io.github.hyochan.kmpiap.openiap.PurchaseIOS
typealias PurchaseError = io.github.hyochan.kmpiap.openiap.PurchaseError
typealias ActiveSubscription = io.github.hyochan.kmpiap.openiap.ActiveSubscription

typealias AppOwnershipVerificationResult = io.github.hyochan.kmpiap.openiap.AppOwnershipVerificationResult
typealias VerifyAppOwnershipProps = io.github.hyochan.kmpiap.openiap.VerifyAppOwnershipProps
typealias PlayIntegrityParamsAndroid = io.github.hyochan.kmpiap.openiap.PlayIntegrityParamsAndroid
typealias AppOwnershipStatus = io.github.hyochan.kmpiap.openiap.AppOwnershipStatus
typealias AppOwnershipVerificationReason = io.github.hyochan.kmpiap.openiap.AppOwnershipVerificationReason

// Re-export enums
typealias IapPlatform = io.github.hyochan.kmpiap.openiap.IapPlatform

// Re-export error codes
typealias ErrorCode = io.github.hyochan.kmpiap.openiap.ErrorCode

// Re-export Android types
typealias PricingPhaseAndroid = io.github.hyochan.kmpiap.openiap.PricingPhaseAndroid
typealias PricingPhasesAndroid = io.github.hyochan.kmpiap.openiap.PricingPhasesAndroid
typealias AndroidSubscriptionOfferInput = io.github.hyochan.kmpiap.openiap.AndroidSubscriptionOfferInput

// Re-export iOS types
typealias DiscountOfferInputIOS = io.github.hyochan.kmpiap.openiap.DiscountOfferInputIOS
typealias PaymentModeIOS = io.github.hyochan.kmpiap.openiap.PaymentModeIOS
typealias SubscriptionStatusIOS = io.github.hyochan.kmpiap.openiap.SubscriptionStatusIOS
typealias SubscriptionPeriodValueIOS = io.github.hyochan.kmpiap.openiap.SubscriptionPeriodValueIOS
typealias SubscriptionOfferTypeIOS = io.github.hyochan.kmpiap.openiap.SubscriptionOfferTypeIOS
typealias AppTransaction = io.github.hyochan.kmpiap.openiap.AppTransaction
typealias PromotionalOfferJWSInputIOS = io.github.hyochan.kmpiap.openiap.PromotionalOfferJWSInputIOS
typealias WinBackOfferInputIOS = io.github.hyochan.kmpiap.openiap.WinBackOfferInputIOS

// Re-export Android types (new in 1.3.13+)
typealias ProductStatusAndroid = io.github.hyochan.kmpiap.openiap.ProductStatusAndroid
typealias SubResponseCodeAndroid = io.github.hyochan.kmpiap.openiap.SubResponseCodeAndroid
typealias BillingResultAndroid = io.github.hyochan.kmpiap.openiap.BillingResultAndroid

/**
 * Re-export the main interface
 */
typealias InAppPurchase = io.github.hyochan.kmpiap.KmpInAppPurchase

// Re-export request types
typealias ProductType = io.github.hyochan.kmpiap.openiap.ProductType
typealias ProductQueryType = io.github.hyochan.kmpiap.openiap.ProductQueryType
typealias ProductRequest = io.github.hyochan.kmpiap.openiap.ProductRequest
typealias RequestPurchaseIosProps = io.github.hyochan.kmpiap.openiap.RequestPurchaseIosProps
typealias RequestPurchaseAndroidProps = io.github.hyochan.kmpiap.openiap.RequestPurchaseAndroidProps
typealias RequestSubscriptionAndroidProps = io.github.hyochan.kmpiap.openiap.RequestSubscriptionAndroidProps
typealias PurchaseOptions = io.github.hyochan.kmpiap.openiap.PurchaseOptions
typealias PurchaseUpdatedListenerOptions = io.github.hyochan.kmpiap.openiap.PurchaseUpdatedListenerOptions
typealias DeepLinkOptions = io.github.hyochan.kmpiap.openiap.DeepLinkOptions
typealias VerifyPurchaseResultAndroid = io.github.hyochan.kmpiap.openiap.VerifyPurchaseResultAndroid
typealias VerifyPurchaseResultIOS = io.github.hyochan.kmpiap.openiap.VerifyPurchaseResultIOS

// Re-export verifyPurchaseWithProvider types
typealias PurchaseVerificationProvider = io.github.hyochan.kmpiap.openiap.PurchaseVerificationProvider
typealias VerifyPurchaseWithProviderProps = io.github.hyochan.kmpiap.openiap.VerifyPurchaseWithProviderProps
typealias VerifyPurchaseWithProviderResult = io.github.hyochan.kmpiap.openiap.VerifyPurchaseWithProviderResult
typealias RequestVerifyPurchaseWithIapkitProps = io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitProps
typealias RequestVerifyPurchaseWithIapkitAmazonProps = io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitAmazonProps
typealias RequestVerifyPurchaseWithIapkitAppleProps = io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitAppleProps
typealias RequestVerifyPurchaseWithIapkitGoogleProps = io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitGoogleProps
typealias RequestVerifyPurchaseWithIapkitHorizonProps = io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitHorizonProps
typealias RequestVerifyPurchaseWithIapkitResult = io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitResult
typealias IapkitPurchaseState = io.github.hyochan.kmpiap.openiap.IapkitPurchaseState
typealias IapStore = io.github.hyochan.kmpiap.openiap.IapStore

// Re-export DSL builders
typealias ProductsRequestBuilder = io.github.hyochan.kmpiap.dsl.ProductsRequestBuilder
typealias PurchaseRequestBuilder = io.github.hyochan.kmpiap.dsl.PurchaseRequestBuilder

/**
 * Main interface for In-App Purchase operations across all platforms.
 * Designed to match Flutter InApp Purchase and expo-iap APIs.
 */
interface KmpInAppPurchase : MutationResolver, QueryResolver, SubscriptionResolver {
    /**
     * Returns the version of the KMP-IAP library.
     * Format: "KMP-IAP v{version} ({platform})"
     */
    fun getVersion(): String

    // ===== Event Listeners =====
    
    /**
     * Listener for observing purchase updates
     * Collect this Flow to receive purchase completion events
     */
    val purchaseUpdatedListener: Flow<Purchase>

    /**
     * Listener for observing purchase updates with subscription options.
     *
     * On iOS, set [PurchaseUpdatedListenerOptions.dedupeTransactionIOS]
     * to false to also receive StoreKit replay events for transaction IDs
     * already delivered during the current connection session. Android ignores
     * this flag.
     */
    fun purchaseUpdatedListener(options: PurchaseUpdatedListenerOptions? = null): Flow<Purchase>

    /**
     * Listener for observing purchase errors
     * Collect this Flow to receive error events
     */
    val purchaseErrorListener: Flow<PurchaseError>

    /**
     * Listener for observing promoted products (iOS only)
     * Collect this Flow to receive promoted product events
     */
    val promotedProductListener: Flow<String?>

    /**
     * Listener for subscription billing-issue events (cross-platform).
     *
     * Emits once per affected purchase when:
     * - iOS / Mac Catalyst 16.4+: StoreKit delivers `Message.Reason.billingIssue` for a subscription
     *   whose RenewalState is `.inBillingRetryPeriod` or `.inGracePeriod`.
     * - Android (Play Billing 8.1+): `getAvailablePurchases` encounters a purchase
     *   with `isSuspendedAndroid == true` (deduped by purchase token).
     *
     * NOT emitted on the Horizon flavor — the Horizon Billing Compatibility SDK
     * targets Play Billing 7.0 and does not expose a suspended-subscription signal.
     *
     * Recommended UX: on emission, direct the user to `deepLinkToSubscriptions`
     * so they can update their payment method in the platform subscription center.
     */
    val subscriptionBillingIssueListener: Flow<Purchase>

    /**
     * Android User Choice Billing selections, one per choice; empty on other platforms.
     * Requires `enableBillingProgramAndroid = UserChoiceBilling`.
     */
    val userChoiceBillingListenerAndroid: Flow<UserChoiceBillingDetails>
        get() = emptyFlow()

    /**
     * Android developer-provided billing selections (External Payments, Billing Choice),
     * one per choice; empty on other platforms. Collect it before `initConnection`.
     */
    val developerProvidedBillingListenerAndroid: Flow<DeveloperProvidedBillingDetailsAndroid>
        get() = emptyFlow()

    /** The store this build talks to. */
    fun getStore(): Store

    /**
     * iOS: true once connected on a device that allows purchases. Android: always true.
     * [canMakePaymentsIOS] needs no connection and returns false on Android.
     */
    @Deprecated("Use canMakePaymentsIOS. Removed in the next major release.")
    suspend fun canMakePayments(): Boolean
}

/**
 * KMP In-App Purchase class.
 * 
 * Usage:
 * ```kotlin
 * import io.github.hyochan.kmpiap.KmpIAP
 * import io.github.hyochan.kmpiap.kmpIapInstance
 *
 * // Option 1: Use global instance
 * kmpIapInstance.initConnection()
 * kmpIapInstance.fetchProducts(...)
 * 
 * // Option 2: Create your own instance
 * val kmpIAP = KmpIAP()
 * kmpIAP.initConnection()
 * kmpIAP.fetchProducts(...)
 * ```
 */
class KmpIAP(
    private val delegate: KmpInAppPurchase = createPlatformInAppPurchase()
) : KmpInAppPurchase by delegate {
    // What the user asked to buy, for the purchase flow's wasRequested.
    internal val purchaseRequests = PurchaseRequests()

    override suspend fun requestPurchase(params: RequestPurchaseProps): RequestPurchaseResult? {
        val unmark = purchaseRequests.mark(params)
        return try {
            delegate.requestPurchase(params)
        } catch (error: CancellationException) {
            throw error
        } catch (error: Throwable) {
            unmark()
            throw error
        }
    }
}

/**
 * Creates platform-specific InAppPurchase implementation
 */
expect fun createPlatformInAppPurchase(): KmpInAppPurchase

/**
 * Global singleton instance of KmpIAP for convenience.
 * 
 * This provides a pre-created instance for developers who prefer using a singleton pattern.
 * 
 * Usage:
 * ```kotlin
 * import io.github.hyochan.kmpiap.kmpIapInstance
 * 
 * // Use the global instance
 * kmpIapInstance.initConnection()
 * kmpIapInstance.fetchProducts(...)
 * ```
 * 
 * Note: For better testability and dependency injection,
 * consider creating your own instance with `KmpIAP()`. Keep one live client
 * per process; on Meta Horizon a second live client kills the process when it
 * queries purchases.
 */
val kmpIapInstance: KmpIAP by lazy { KmpIAP() }
