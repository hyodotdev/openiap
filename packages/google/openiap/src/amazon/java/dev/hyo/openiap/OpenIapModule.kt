package dev.hyo.openiap

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import com.amazon.device.iap.PurchasingListener
import com.amazon.device.iap.PurchasingService
import com.amazon.device.iap.model.FulfillmentResult
import com.amazon.device.iap.model.ProductDataResponse
import com.amazon.device.iap.model.PurchaseResponse
import com.amazon.device.iap.model.PurchaseUpdatesResponse
import com.amazon.device.iap.model.UserData
import com.amazon.device.iap.model.UserDataResponse
import dev.hyo.openiap.helpers.PurchaseTokenSettler
import dev.hyo.openiap.helpers.isSubscriptionReplacementTargetCountValid
import dev.hyo.openiap.helpers.requireAuthoritativeStorefrontCountry
import dev.hyo.openiap.helpers.onPurchaseError
import dev.hyo.openiap.helpers.onPurchaseUpdated
import dev.hyo.openiap.helpers.toAndroidPurchaseArgs
import dev.hyo.openiap.listener.OpenIapConnectionStateListener
import dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener
import dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener
import dev.hyo.openiap.utils.activeSubscriptions
import dev.hyo.openiap.utils.verifyPurchaseWithIapkit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.lang.ref.WeakReference
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.NumberFormat
import java.text.ParsePosition
import java.util.Currency
import java.util.Collections
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicReference
import com.amazon.device.iap.model.Product as AmazonProduct
import com.amazon.device.iap.model.ProductType as AmazonProductType
import com.amazon.device.iap.model.Receipt as AmazonReceipt

private const val TAG = "OpenIapAmazon"
private const val AMAZON_REQUEST_TIMEOUT_MS = 60_000L
private const val AMAZON_PURCHASE_REQUEST_TIMEOUT_MS = 5 * 60_000L
private const val AMAZON_PURCHASE_CANCEL_FALLBACK_MS = 2_000L
private const val AMAZON_PRODUCT_DATA_BATCH_SIZE = 100
private const val AMAZON_PURCHASE_UPDATES_MAX_PAGES = 100
private const val AMAZON_EARLY_RESPONSE_CACHE_MAX = 128
private const val AMAZON_FALLBACK_CANCELLED_PURCHASES_MAX = 32

internal fun withResolvedAmazonUserId(
    options: RequestVerifyPurchaseWithIapkitProps,
    userId: String,
): RequestVerifyPurchaseWithIapkitProps {
    val amazon = requireNotNull(options.amazon)
    return RequestVerifyPurchaseWithIapkitProps(
        amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
            expectedProductId = amazon.expectedProductId,
            receiptId = amazon.receiptId,
            sandbox = amazon.sandbox,
            userId = userId,
        ),
        apiKey = options.apiKey,
        apple = options.apple,
        baseUrl = options.baseUrl,
        google = options.google,
        includeClientPayload = options.includeClientPayload,
    )
}

internal fun shouldIncludeAmazonReceipt(
    isCanceled: Boolean,
    hasCancelDate: Boolean,
): Boolean = !isCanceled && !hasCancelDate

internal fun configureAmazonPurchasingService(
    registerListener: () -> Unit,
    enablePendingPurchases: () -> Unit,
) {
    registerListener()
    enablePendingPurchases()
}

internal data class AmazonIssuedRequest(
    val requestId: String,
    val generation: Long,
)

internal data class AmazonNativeIssue(
    val generation: Long,
    val request: Any?,
)

private data class AmazonPurchaseIssuance(
    val sku: String,
    val generation: Long,
)

/**
 * Correlates Amazon request IDs with the logical OpenIAP connection that
 * issued them. Amazon can invoke a callback before the awaiting coroutine has
 * installed its Deferred, so endConnection must invalidate both issued and
 * already-pending requests atomically.
 */
internal class AmazonRequestLifecycle {
    private val lock = Any()
    private var generation = 0L
    private val issuesInProgressByGeneration = mutableMapOf<Long, Int>()
    private val issuedGenerations = mutableMapOf<String, Long>()

    fun beginIssue(): Long = synchronized(lock) {
        issuesInProgressByGeneration[generation] =
            (issuesInProgressByGeneration[generation] ?: 0) + 1
        generation
    }

    fun currentGeneration(): Long = synchronized(lock) { generation }

    fun isGenerationCurrent(capturedGeneration: Long): Boolean = synchronized(lock) {
        generation == capturedGeneration
    }

    /** Runs [action] unless that connection has ended; [endGeneration] waits for it, then clears. */
    fun runIfGenerationCurrent(capturedGeneration: Long, action: () -> Unit) {
        synchronized(lock) { if (generation == capturedGeneration) action() }
    }

    fun issueIfCurrent(
        expectedGeneration: Long? = null,
        issue: () -> Any?,
    ): AmazonNativeIssue? = synchronized(lock) {
        if (expectedGeneration != null && generation != expectedGeneration) {
            return@synchronized null
        }
        val capturedGeneration = generation
        issuesInProgressByGeneration[capturedGeneration] =
            (issuesInProgressByGeneration[capturedGeneration] ?: 0) + 1
        try {
            AmazonNativeIssue(capturedGeneration, issue())
        } catch (error: Throwable) {
            finishIssueLocked(capturedGeneration)
            throw error
        }
    }

    fun cancelIssue(capturedGeneration: Long) {
        synchronized(lock) { finishIssueLocked(capturedGeneration) }
    }

    fun registerIssued(
        requestId: String,
        capturedGeneration: Long,
        onRegistered: (String) -> Unit = {},
    ): AmazonIssuedRequest? =
        synchronized(lock) {
            finishIssueLocked(capturedGeneration)
            if (generation != capturedGeneration) return@synchronized null
            AmazonIssuedRequest(requestId, capturedGeneration).also {
                issuedGenerations[requestId] = capturedGeneration
                onRegistered(requestId)
            }
        }

    fun isCurrent(request: AmazonIssuedRequest): Boolean = synchronized(lock) {
        generation == request.generation &&
            issuedGenerations[request.requestId] == request.generation
    }

    fun cacheIfCurrent(requestId: String, cache: () -> Unit): Boolean = synchronized(lock) {
        if (
            (issuesInProgressByGeneration[generation] ?: 0) <= 0 &&
            issuedGenerations[requestId] != generation
        ) {
            return@synchronized false
        }
        cache()
        true
    }

    fun installIfCurrent(request: AmazonIssuedRequest, install: () -> Unit): Boolean =
        synchronized(lock) {
            if (
                generation != request.generation ||
                issuedGenerations[request.requestId] != request.generation
            ) {
                return@synchronized false
            }
            install()
            true
        }

    fun completeIfCurrent(requestId: String, complete: () -> Unit = {}): Boolean =
        synchronized(lock) {
            if (issuedGenerations[requestId] != generation) return@synchronized false
            issuedGenerations.remove(requestId)
            complete()
            true
        }

    fun complete(requestId: String) {
        synchronized(lock) { issuedGenerations.remove(requestId) }
    }

    fun endGeneration(clearEarlyResponses: () -> Unit = {}): Set<String> = synchronized(lock) {
        generation += 1
        issuedGenerations.keys.toSet().also {
            issuedGenerations.clear()
            clearEarlyResponses()
        }
    }

    private fun finishIssueLocked(capturedGeneration: Long) {
        val remaining = (issuesInProgressByGeneration[capturedGeneration] ?: 0) - 1
        if (remaining > 0) {
            issuesInProgressByGeneration[capturedGeneration] = remaining
        } else {
            issuesInProgressByGeneration.remove(capturedGeneration)
        }
    }
}

internal class BoundedAmazonRequestIds(
    private val maximumSize: Int = 2_048,
) {
    private val lock = Any()
    private val ids = linkedSetOf<String>()

    fun add(requestId: String) {
        synchronized(lock) {
            ids.remove(requestId)
            ids.add(requestId)
            while (ids.size > maximumSize) ids.remove(ids.first())
        }
    }

    fun addAll(requestIds: Collection<String>) {
        for (requestId in requestIds) add(requestId)
    }

    fun remove(requestId: String): Boolean = synchronized(lock) { ids.remove(requestId) }

    internal fun size(): Int = synchronized(lock) { ids.size }
}

internal class AmazonPurchaseUpdatesSession {
    private val mutex = Mutex()

    suspend fun <T> run(block: suspend () -> T): T = mutex.withLock { block() }
}

internal fun <T> deduplicateAmazonPurchaseUpdates(
    items: List<T>,
    receiptId: (T) -> String,
): List<T> {
    val seenReceiptIds = mutableSetOf<String>()
    return items.filter { item ->
        val id = receiptId(item)
        id.isBlank() || seenReceiptIds.add(id)
    }
}

internal fun resolveAmazonStorefront(marketplace: String?): String =
    requireAuthoritativeStorefrontCountry(marketplace)

internal object AmazonPriceParser {
    fun toPriceAmount(displayPrice: String?): Double {
        val value = displayPrice?.trim().orEmpty()
        if (value.isEmpty()) return 0.0

        // The store formats a price for its marketplace, not for the device, so the
        // separators decide. Only a price with no ASCII digits needs the device's format.
        val numeric = value.replace(Regex("[^0-9,.-]"), "")
        if (numeric.none { it in '0'..'9' }) return parseLocalizedPrice(value) ?: 0.0

        val lastDot = numeric.lastIndexOf('.')
        val lastComma = numeric.lastIndexOf(',')
        val decimalIndex = maxOf(lastDot, lastComma)
        val hasMixedSeparators = lastDot >= 0 && lastComma >= 0
        val fractionLength = if (decimalIndex >= 0) {
            numeric.length - decimalIndex - 1
        } else {
            0
        }
        val currencyFractionDigits = value.currencyFractionDigits()
        val separatorMatchesCurrency = currencyFractionDigits != null &&
            fractionLength == currencyFractionDigits
        val hasDecimalSeparator = decimalIndex >= 0 &&
            (hasMixedSeparators || fractionLength in 1..2 || separatorMatchesCurrency)
        val normalized = if (hasDecimalSeparator) {
            val integerPart = numeric.substring(0, decimalIndex).replace(Regex("[^0-9-]"), "")
            val fractionPart = numeric.substring(decimalIndex + 1).replace(Regex("[^0-9]"), "")
            "$integerPart.$fractionPart"
        } else {
            numeric.replace(Regex("[^0-9-]"), "")
        }
        return normalized.toDoubleOrNull() ?: 0.0
    }

    // A price in non-ASCII digits, such as Arabic-Indic ones, which only the device's
    // currency format can read.
    private fun parseLocalizedPrice(value: String): Double? {
        val position = ParsePosition(0)
        val parsed = NumberFormat.getCurrencyInstance(Locale.getDefault()).parse(value, position)
        return if (
            parsed != null &&
            position.index > 0 &&
            !value.hasUnparsedPriceCharacters(position.index)
        ) {
            parsed.toDouble()
        } else {
            null
        }
    }

    private fun String.hasUnparsedPriceCharacters(startIndex: Int): Boolean {
        return drop(startIndex).any { it.isDigit() || it == '.' || it == ',' || it == '-' }
    }

    private fun String.currencyFractionDigits(): Int? {
        val code = Regex("\\b[A-Z]{3}\\b").find(this)?.value ?: return null
        return runCatching { Currency.getInstance(code).defaultFractionDigits }
            .getOrNull()
            ?.takeIf { it >= 0 }
    }
}

internal fun buildAmazonPurchase(
    packageName: String,
    receiptId: String,
    receiptSku: String,
    isSubscription: Boolean,
    purchaseDateMillis: Double,
    isCanceled: Boolean,
    isDeferred: Boolean,
    deferredSku: String? = null,
    termSku: String? = null,
    productIdOverride: String? = null,
    userIdAmazon: String? = null,
    userMarketplaceAmazon: String? = null
): PurchaseAndroid {
    val resolvedProductId = productIdOverride?.takeIf { it.isNotBlank() } ?: receiptSku
    val resolvedCurrentPlanId = termSku?.takeIf { it.isNotBlank() } ?: resolvedProductId
    val state = if (isCanceled) PurchaseState.Unknown else PurchaseState.Purchased
    val pendingSubscriptionUpdate = deferredSku
        ?.takeIf { isDeferred && it.isNotBlank() }
        ?.let { pendingSku ->
            PendingPurchaseUpdateAndroid(
                products = listOf(pendingSku),
                // Amazon exposes the deferred SKU/date on the current receipt,
                // but no separate token for the future renewal. Retain the
                // current receipt ID as the stable tracking token.
                purchaseToken = receiptId,
            )
        }
    return PurchaseAndroid(
        // The device Receipt does not report subscription renewal preferences.
        autoRenewingAndroid = if (isSubscription) null else false,
        currentPlanId = if (isSubscription) resolvedCurrentPlanId else null,
        dataAndroid = "",
        id = receiptId,
        ids = listOf(resolvedProductId),
        isAcknowledgedAndroid = null,
        isAutoRenewing = false,
        isSuspendedAndroid = false,
        packageNameAndroid = packageName,
        pendingPurchaseUpdateAndroid = pendingSubscriptionUpdate,
        productId = resolvedProductId,
        purchaseState = state,
        purchaseToken = receiptId,
        quantity = 1,
        signatureAndroid = null,
        store = IapStore.Amazon,
        storeId = "amazon",
        transactionDate = purchaseDateMillis,
        transactionId = receiptId,
        userIdAmazon = userIdAmazon,
        userMarketplaceAmazon = userMarketplaceAmazon
    )
}

private val isoBillingPeriod = Regex("""^P(\d+)([DWMY])$""")

internal fun String?.toIsoBillingPeriod(): String {
    val value = this?.trim().orEmpty()
    if (value.isEmpty() || value.startsWith("P")) return value

    return when (value.lowercase(Locale.ROOT)) {
        "weekly", "week", "1 week" -> "P1W"
        "biweekly", "bi-weekly", "bi weekly", "2 week", "2 weeks" -> "P2W"
        "monthly", "month", "1 month" -> "P1M"
        "bi-monthly", "bimonthly", "2 month", "2 months" -> "P2M"
        "quarterly", "quarter", "3 months" -> "P3M"
        "semiannual", "semiannually", "semi-annual", "semi-annually", "6 months" -> "P6M"
        "annual", "annually", "yearly", "year", "1 year" -> "P1Y"
        else -> value
    }
}

internal fun String.toSubscriptionPeriod(): SubscriptionPeriod? {
    val match = isoBillingPeriod.matchEntire(this) ?: return null
    val unit = when (match.groupValues[2]) {
        "D" -> SubscriptionPeriodUnit.Day
        "W" -> SubscriptionPeriodUnit.Week
        "M" -> SubscriptionPeriodUnit.Month
        else -> SubscriptionPeriodUnit.Year
    }
    return match.groupValues[1].toIntOrNull()?.let { SubscriptionPeriod(unit, it) }
}

// Amazon returns freeTrialPeriod only when a trial is configured and the customer is eligible; it is a duration word.
internal fun buildAmazonFreeTrialOffer(sku: String, freeTrialPeriod: String?): SubscriptionOffer? {
    val period = freeTrialPeriod.toIsoBillingPeriod().toSubscriptionPeriod() ?: return null
    return SubscriptionOffer(
        basePlanIdAndroid = sku,
        currency = "",
        displayPrice = "",
        // Amazon names no offer; matches the iOS introductory offer.
        id = "",
        paymentMode = PaymentMode.FreeTrial,
        period = period,
        periodCount = 1,
        price = 0.0,
        type = DiscountOfferType.Introductory
    )
}

internal fun buildAmazonSubscriptionProduct(
    sku: String,
    title: String?,
    description: String?,
    price: String?,
    subscriptionPeriod: String?,
    freeTrialPeriod: String?
): ProductSubscriptionAndroid {
    val billingPeriod = subscriptionPeriod.toIsoBillingPeriod()
    val priceAmount = AmazonPriceParser.toPriceAmount(price)
    val phase = PricingPhaseAndroid(
        billingCycleCount = 0,
        billingPeriod = billingPeriod,
        formattedPrice = price.orEmpty(),
        // Cross-platform trial checks read zero micros as free, so carry the real price.
        priceAmountMicros = BigDecimal.valueOf(priceAmount).movePointRight(6)
            .setScale(0, RoundingMode.HALF_UP).toPlainString(),
        priceCurrencyCode = "",
        recurrenceMode = 1
    )
    val baseOffer = SubscriptionOffer(
        basePlanIdAndroid = sku,
        currency = "",
        displayPrice = price.orEmpty(),
        id = sku,
        offerTagsAndroid = emptyList(),
        offerTokenAndroid = "",
        paymentMode = PaymentMode.PayAsYouGo,
        period = billingPeriod.toSubscriptionPeriod(),
        price = priceAmount,
        pricingPhasesAndroid = PricingPhasesAndroid(listOf(phase)),
        type = DiscountOfferType.Introductory
    )
    return ProductSubscriptionAndroid(
        currency = "",
        debugDescription = description,
        description = description.orEmpty(),
        displayName = title,
        displayPrice = price.orEmpty(),
        id = sku,
        nameAndroid = title.orEmpty(),
        platform = IapPlatform.Android,
        price = priceAmount,
        productStatusAndroid = ProductStatusAndroid.Ok,
        subscriptionOffers = listOfNotNull(
            baseOffer,
            buildAmazonFreeTrialOffer(sku, freeTrialPeriod)
        ),
        title = title.orEmpty(),
        type = ProductType.Subs
    )
}

internal suspend fun unsupportedRedeemOfferCode(): Boolean = false

// Mirrors horizonUnsupportedPurchaseError: dropping these would buy something other than what was asked.
internal fun amazonUnsupportedPurchaseError(
    offerToken: String?,
    originalExternalTransactionId: String?,
    hasDeveloperBillingOption: Boolean,
): OpenIapError? = when {
    !originalExternalTransactionId.isNullOrBlank() -> OpenIapError.FeatureNotSupported(
        "originalExternalTransactionId is only supported by Google Play Billing 9.1+"
    )
    hasDeveloperBillingOption -> OpenIapError.FeatureNotSupported(
        "developerBillingOption is only supported by Google Play Billing 8.3+"
    )
    !offerToken.isNullOrBlank() -> OpenIapError.FeatureNotSupported(
        "One-time product offer tokens are not supported by the Amazon Appstore SDK"
    )
    else -> null
}

internal fun amazonPurchaseError(
    status: String?,
    sku: String,
): OpenIapError? = when (status) {
    "SUCCESSFUL" -> null
    "ALREADY_PURCHASED" ->
        OpenIapError.ItemAlreadyOwned("Amazon reported the item is already purchased").withProductId(sku)
    "INVALID_SKU" -> OpenIapError.SkuNotFound(sku)
    "NOT_SUPPORTED" ->
        OpenIapError.FeatureNotSupported("Amazon Appstore IAP is not supported on this device").withProductId(sku)
    "INACTIVE_BASE_SUBSCRIPTION" ->
        OpenIapError.ItemUnavailable("Amazon add-on purchase requires an active base subscription").withProductId(sku)
    "PENDING" -> OpenIapError.DeferredPurchase().withProductId(sku)
    "FAILED" ->
        OpenIapError.PurchaseFailed("Amazon purchase did not complete successfully").withProductId(sku)
    else -> OpenIapError.UnknownError("Unrecognized Amazon purchase response").withProductId(sku)
}

/**
 * OpenIapModule for Amazon Appstore SDK IAP.
 *
 * Amazon's native IAP API is listener based instead of connection based. The
 * OpenIAP connection lifecycle registers the listener, while individual API
 * calls await the matching RequestId callback.
 */
class OpenIapModule(
    private val context: Context,
) : OpenIapProtocol, PurchasingListener, PurchaseTokenSettler {

    private class AmazonPurchaseRequestFailure(
        val requestId: String,
        val purchaseError: OpenIapError,
    ) : Exception(purchaseError.message, purchaseError)

    private var currentActivityRef: WeakReference<Activity>? = null
    private val registrationLock = Any()
    private var isRegistered = false
    private val mainHandler by lazy(LazyThreadSafetyMode.NONE) { Handler(Looper.getMainLooper()) }
    private var pendingPurchaseRequestId: String? = null
    private var purchaseCancelFallback: Runnable? = null
    // Requested SKU of each purchase that ended before Amazon answered (cancel fallback, timeout,
    // or a cancelled caller); a late success still reaches listeners.
    private val unansweredPurchaseSkus: MutableMap<String, String> = Collections.synchronizedMap(
        object : LinkedHashMap<String, String>() {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, String>) =
                size > AMAZON_FALLBACK_CANCELLED_PURCHASES_MAX
        }
    )
    private var purchaseLifecycleCallbacks: Application.ActivityLifecycleCallbacks? = null

    private val productDataRequests = ConcurrentHashMap<String, CompletableDeferred<ProductDataResponse>>()
    private val purchaseRequests = ConcurrentHashMap<String, CompletableDeferred<PurchaseResponse>>()
    private val purchaseUpdatesRequests = ConcurrentHashMap<String, CompletableDeferred<PurchaseUpdatesResponse>>()
    private val userDataRequests = ConcurrentHashMap<String, CompletableDeferred<UserDataResponse>>()
    // Amazon userId/marketplace are needed for server-side RVS verification.
    // Purchase mapping prefers the userData carried on each Purchase(Updates)Response;
    // this cached snapshot (refreshed only by lifecycle-accepted responses and
    // cleared on endConnection) is the fallback for responses without userData.
    // One immutable snapshot keeps userId/marketplace from mixing across users.
    @Volatile private var cachedAmazonUserData: UserData? = null
    private val earlyProductDataResponses = ConcurrentHashMap<String, ProductDataResponse>()
    private val earlyPurchaseResponses = ConcurrentHashMap<String, PurchaseResponse>()
    private val earlyPurchaseUpdatesResponses = ConcurrentHashMap<String, PurchaseUpdatesResponse>()
    private val earlyUserDataResponses = ConcurrentHashMap<String, UserDataResponse>()
    private val timedOutRequestIds = BoundedAmazonRequestIds()
    private val requestLifecycle = AmazonRequestLifecycle()
    private val purchaseUpdatesSession = AmazonPurchaseUpdatesSession()
    private val purchaseTypeByReceiptId = ConcurrentHashMap<String, AmazonProductType>()
    private val purchaseSkuByRequestId = ConcurrentHashMap<String, String>()
    private val purchaseErrorsPublishedAtEnd: MutableSet<String> =
        Collections.newSetFromMap(ConcurrentHashMap())
    private val activePurchaseSku = AtomicReference<String?>(null)
    private val purchaseIssuance = AtomicReference<AmazonPurchaseIssuance?>(null)
    private val purchaseIssuanceErrorsPublishedAtEnd: MutableSet<String> =
        Collections.newSetFromMap(ConcurrentHashMap())
    private val productTypeBySku = ConcurrentHashMap<String, AmazonProductType>()

    private val purchaseUpdateListeners: MutableSet<OpenIapPurchaseUpdateListener> =
        Collections.newSetFromMap(ConcurrentHashMap())
    private val purchaseErrorListeners: MutableSet<OpenIapPurchaseErrorListener> =
        Collections.newSetFromMap(ConcurrentHashMap())

    private fun ensureRegistered() {
        synchronized(registrationLock) {
            if (isRegistered) return
            configureAmazonPurchasingService(
                registerListener = {
                    PurchasingService.registerListener(context.applicationContext, this)
                },
                enablePendingPurchases = PurchasingService::enablePendingPurchases,
            )
            isRegistered = true
        }
    }

    override fun setActivity(activity: Activity?) {
        currentActivityRef = activity?.let { WeakReference(it) }
    }

    override val initConnection: MutationInitConnectionHandler = {
        withContext(Dispatchers.Main) {
            try {
                ensureRegistered()
                val response = requestUserData()
                when (response.requestStatus) {
                    UserDataResponse.RequestStatus.SUCCESSFUL -> true
                    UserDataResponse.RequestStatus.NOT_SUPPORTED -> {
                        OpenIapLog.warn("Amazon initConnection not supported on this device", TAG)
                        false
                    }
                    UserDataResponse.RequestStatus.FAILED -> {
                        OpenIapLog.warn("Amazon initConnection user data request failed", TAG)
                        false
                    }
                }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Throwable) {
                OpenIapLog.error("Amazon initConnection failed: ${error.message}", error, TAG)
                false
            }
        }
    }

    override val endConnection: MutationEndConnectionHandler = {
        withContext(Dispatchers.IO) {
            val disconnectMessage =
                "Amazon Appstore connection ended while a request was in progress"
            // Mark issued IDs before touching pending maps. A request may have
            // returned its native ID but not installed its Deferred yet.
            val abortedRequestIds = requestLifecycle.endGeneration {
                earlyProductDataResponses.clear()
                earlyPurchaseResponses.clear()
                earlyPurchaseUpdatesResponses.clear()
                earlyUserDataResponses.clear()
                clearPurchaseRequestTracking()
                unansweredPurchaseSkus.clear()
                cachedAmazonUserData = null
            }
            timedOutRequestIds.addAll(abortedRequestIds)
            val abortedMappedSkus = mutableSetOf<String>()
            for (requestId in abortedRequestIds) {
                purchaseSkuByRequestId[requestId]?.let { sku ->
                    abortedMappedSkus += sku
                    if (purchaseErrorsPublishedAtEnd.add(requestId)) {
                        emitPurchaseError(
                            OpenIapError.ServiceDisconnected(
                                "Amazon Appstore connection ended during purchase"
                            ).withProductId(sku)
                        )
                    }
                }
            }
            purchaseIssuance.get()
                ?.takeUnless { requestLifecycle.isGenerationCurrent(it.generation) }
                ?.sku
                ?.takeUnless { it in abortedMappedSkus }
                ?.let { sku ->
                    if (purchaseIssuanceErrorsPublishedAtEnd.add(sku)) {
                        emitPurchaseError(
                            OpenIapError.ServiceDisconnected(
                                "Amazon Appstore connection ended while issuing purchase"
                            ).withProductId(sku)
                        )
                    }
                }
            failPendingAmazonRequests(productDataRequests, abortedRequestIds, disconnectMessage)
            failPendingAmazonRequests(purchaseRequests, abortedRequestIds, disconnectMessage)
            failPendingAmazonRequests(purchaseUpdatesRequests, abortedRequestIds, disconnectMessage)
            failPendingAmazonRequests(userDataRequests, abortedRequestIds, disconnectMessage)
            true
        }
    }

    override val fetchProducts: QueryFetchProductsHandler = { params ->
        withContext(Dispatchers.IO) {
            val queryType = params.type ?: ProductQueryType.InApp
            if (params.skus.isEmpty()) {
                throw OpenIapError.EmptySkuList
            }
            val operationGeneration = requestLifecycle.currentGeneration()

            val responses = params.skus
                .chunked(AMAZON_PRODUCT_DATA_BATCH_SIZE)
                .let { batches ->
                    coroutineScope {
                        batches.map { batch ->
                            async { requestProductData(batch, operationGeneration) }
                        }.awaitAll()
                    }
                }
            val failedResponse = responses.firstOrNull {
                it.requestStatus != ProductDataResponse.RequestStatus.SUCCESSFUL
            }

            when (failedResponse?.requestStatus ?: ProductDataResponse.RequestStatus.SUCCESSFUL) {
                ProductDataResponse.RequestStatus.SUCCESSFUL -> {
                    val products = responses.flatMap { response ->
                        response.productData.orEmpty().values
                    }
                        .sortedWith(compareBy { product ->
                            params.skus.indexOf(product.sku).takeIf { it >= 0 } ?: Int.MAX_VALUE
                        })
                    products.forEach(::cacheProductType)

                    val inApps = products
                        .filter { it.productType != AmazonProductType.SUBSCRIPTION }
                        .map { it.toInAppProduct() }
                    val subscriptions = products
                        .filter { it.productType == AmazonProductType.SUBSCRIPTION }
                        .map { it.toSubscriptionProduct() }

                    when (queryType) {
                        ProductQueryType.InApp -> FetchProductsResultProducts(inApps)
                        ProductQueryType.Subs -> FetchProductsResultSubscriptions(subscriptions)
                        ProductQueryType.All -> {
                            val allItems = buildList {
                                inApps.forEach { add(ProductOrSubscription.ProductItem(it)) }
                                subscriptions.forEach { add(ProductOrSubscription.ProductSubscriptionItem(it)) }
                            }
                            FetchProductsResultAll(allItems)
                        }
                    }
                }
                ProductDataResponse.RequestStatus.NOT_SUPPORTED -> {
                    throw OpenIapError.FeatureNotSupported("Amazon Appstore IAP is not supported on this device")
                }
                ProductDataResponse.RequestStatus.FAILED -> {
                    throw OpenIapError.QueryProduct.withDiagnostics(
                        debugMessage = "Amazon getProductData failed",
                        productIds = params.skus,
                        productType = queryType.rawValue,
                        isEmptyProductList = responses.all { it.productData.isNullOrEmpty() }
                    )
                }
            }
        }
    }

    override val getAvailablePurchases: QueryGetAvailablePurchasesHandler = { options ->
        withContext(Dispatchers.IO) {
            val purchases = getAvailableItems(ProductQueryType.All)
            if (options?.includeSuspendedAndroid == true) {
                purchases
            } else {
                purchases.filterNot { (it as? PurchaseAndroid)?.isSuspendedAndroid == true }
            }
        }
    }

    override val getActiveSubscriptions: QueryGetActiveSubscriptionsHandler = { subscriptionIds ->
        withContext(Dispatchers.IO) {
            val ids = subscriptionIds.orEmpty().toSet()
            getAvailablePurchases(null).activeSubscriptions(ids)
        }
    }

    override val hasActiveSubscriptions: QueryHasActiveSubscriptionsHandler = { subscriptionIds ->
        getActiveSubscriptions(subscriptionIds).isNotEmpty()
    }

    override val requestPurchase: MutationRequestPurchaseHandler = { props ->
        val purchases = try {
            withContext(Dispatchers.IO) {
                // A purchase in flight refuses this request before its own errors can reach listeners.
                if (activePurchaseSku.get() != null) {
                    val sku = runCatching { props.toAndroidPurchaseArgs().skus.singleOrNull() }.getOrNull()
                    emitPurchaseErrorAndThrow(OpenIapError.PurchaseInProgress().withProductId(sku))
                }
                val androidArgs = try {
                    props.toAndroidPurchaseArgs()
                } catch (error: IllegalArgumentException) {
                    emitPurchaseErrorAndThrow(OpenIapError.DeveloperError(error.message))
                }
                if (androidArgs.skus.isEmpty()) {
                    emitPurchaseErrorAndThrow(OpenIapError.EmptySkuList)
                }
                if (!isSubscriptionReplacementTargetCountValid(
                        targetSkuCount = androidArgs.skus.size,
                        hasProductLevelReplacementParams =
                            androidArgs.subscriptionProductReplacementParams != null,
                    )
                ) {
                    emitPurchaseErrorAndThrow(
                        OpenIapError.DeveloperError(
                            "subscriptionProductReplacementParams requires exactly one target SKU"
                        )
                    )
                }
                if (androidArgs.subscriptionProductReplacementParams != null) {
                    emitPurchaseErrorAndThrow(
                        OpenIapError.FeatureNotSupported(
                            "subscriptionProductReplacementParams is only supported by Google Play"
                        )
                    )
                }
                amazonUnsupportedPurchaseError(
                    offerToken = androidArgs.offerToken,
                    originalExternalTransactionId = androidArgs.originalExternalTransactionId,
                    hasDeveloperBillingOption = androidArgs.developerBillingOption != null,
                )?.let { emitPurchaseErrorAndThrow(it) }
                if (androidArgs.skus.size != 1) {
                    emitPurchaseErrorAndThrow(
                        OpenIapError.DeveloperError("Amazon Appstore SDK purchases one SKU at a time")
                    )
                }
                ensureRegistered()

                val sku = androidArgs.skus.first()
                if (!activePurchaseSku.compareAndSet(null, sku)) {
                    emitPurchaseErrorAndThrow(OpenIapError.PurchaseInProgress().withProductId(sku))
                }
                val purchaseGeneration = requestLifecycle.currentGeneration()
                val response = try {
                    requestAmazonPurchase(sku)
                } catch (error: CancellationException) {
                    purchaseIssuanceErrorsPublishedAtEnd.remove(sku)
                    throw error
                } catch (error: Throwable) {
                    val correlated = error as? AmazonPurchaseRequestFailure
                    val requestId = correlated?.requestId
                    val purchaseError = correlated?.purchaseError
                        ?: error.toOpenIapError("Amazon purchase request failed")
                            .withProductId(sku)
                    val alreadyPublished = if (requestId != null) {
                        purchaseErrorsPublishedAtEnd.remove(requestId)
                    } else {
                        purchaseIssuanceErrorsPublishedAtEnd.remove(sku)
                    }
                    requestId?.let(purchaseSkuByRequestId::remove)
                    if (alreadyPublished) throw purchaseError
                    emitPurchaseErrorAndThrow(purchaseError)
                } finally {
                    activePurchaseSku.compareAndSet(sku, null)
                }
                purchaseSkuByRequestId.remove(response.requestId.toString())
                purchaseErrorsPublishedAtEnd.remove(response.requestId.toString())
                when (response.requestStatus) {
                    PurchaseResponse.RequestStatus.SUCCESSFUL -> listOf(
                        deliverSuccessfulPurchase(
                            response = response,
                            sku = sku,
                            generation = purchaseGeneration,
                        ) ?: emitPurchaseErrorAndThrow(
                            OpenIapError.PurchaseFailed("Amazon purchase response did not include a receipt")
                                .withProductId(sku)
                        )
                    )
                    else -> emitPurchaseErrorAndThrow(
                        checkNotNull(amazonPurchaseError(response.requestStatus.name, sku))
                    )
                }
            }
        } catch (error: OpenIapError) {
            // The error was already published by emitPurchaseErrorAndThrow.
            // A refused double tap also fails its call, as on Play and Horizon.
            if (error is OpenIapError.PurchaseInProgress) throw error
            emptyList()
        }
        RequestPurchaseResultPurchases(purchases)
    }

    override suspend fun getAvailableItems(type: ProductQueryType): List<Purchase> = withContext(Dispatchers.IO) {
        requestPurchaseUpdates(reset = true).filter { purchase ->
            val receiptId = purchase.purchaseToken ?: purchase.id
            val productType = purchaseTypeByReceiptId[receiptId]
                ?: productTypeBySku[purchase.productId]
            when (type) {
                ProductQueryType.All -> true
                ProductQueryType.Subs -> productType == AmazonProductType.SUBSCRIPTION
                ProductQueryType.InApp -> productType != AmazonProductType.SUBSCRIPTION
            }
        }
    }

    override val finishTransaction: MutationFinishTransactionHandler = { purchase, _ ->
        val receiptId = purchase.purchaseToken ?: purchase.id
        if (receiptId.isBlank()) {
            throw OpenIapError.PurchaseFailed("Missing Amazon receiptId")
        }
        notifyFulfilled(receiptId)
    }

    // Amazon has one fulfillment call for both kinds, and no refusal code to map.
    override suspend fun settlePurchaseToken(purchaseToken: String, isConsumable: Boolean) =
        notifyFulfilled(purchaseToken)

    override val acknowledgePurchaseAndroid: MutationAcknowledgePurchaseAndroidHandler = { purchaseToken ->
        acknowledgePurchase(purchaseToken)
    }

    override val consumePurchaseAndroid: MutationConsumePurchaseAndroidHandler = { purchaseToken ->
        consumePurchase(purchaseToken)
    }

    override val restorePurchases: MutationRestorePurchasesHandler = {
        withContext(Dispatchers.IO) {
            requestPurchaseUpdates(reset = true)
        }
    }

    override val deepLinkToSubscriptions: MutationDeepLinkToSubscriptionsHandler = {
        withContext(Dispatchers.Main) {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("amzn://apps/android?p=${context.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                context.startActivity(intent)
            } catch (error: RuntimeException) {
                throw OpenIapError.UnknownError("Failed to open the Amazon Appstore page: ${error.message}")
            }
        }
    }

    override val verifyPurchase: MutationVerifyPurchaseHandler = {
        throw OpenIapError.FeatureNotSupported(
            "Amazon receipt verification requires server-side RVS integration"
        )
    }

    override val verifyPurchaseWithProvider: MutationVerifyPurchaseWithProviderHandler = {
        if (it.provider != PurchaseVerificationProvider.Iapkit) {
            throw OpenIapError.FeatureNotSupported()
        }
        val options = it.iapkit ?: throw OpenIapError.DeveloperError(
            "Missing IAPKit verification parameters"
        )
        val payloadCount = listOfNotNull(options.apple, options.google, options.amazon).size
        val amazon = options.amazon
        if (payloadCount != 1 || amazon == null) {
            throw OpenIapError.DeveloperError(
                "Amazon IAPKit verification requires exactly one amazon payload"
            )
        }
        val resolvedOptions = if (amazon.userId.isNullOrBlank()) {
            val userDataResponse = requestUserData()
            val userId = userDataResponse.userData?.userId
                ?: throw OpenIapError.PurchaseVerificationFailed("Amazon returned no user id")
            withResolvedAmazonUserId(options, userId)
        } else {
            options
        }

        VerifyPurchaseWithProviderResult(
            iapkit = verifyPurchaseWithIapkit(resolvedOptions, TAG),
            provider = it.provider
        )
    }

    private val purchaseError: SubscriptionPurchaseErrorHandler = {
        onPurchaseError(this::addPurchaseErrorListener, this::removePurchaseErrorListener)
    }

    private val purchaseUpdated: SubscriptionPurchaseUpdatedHandler = {
        onPurchaseUpdated(this::addPurchaseUpdateListener, this::removePurchaseUpdateListener)
    }

    private val subscriptionBillingIssue: SubscriptionSubscriptionBillingIssueHandler = {
        // Amazon Appstore SDK does not expose a suspended-subscription event, so
        // fail immediately instead of leaving consumers waiting forever.
        throw OpenIapError.FeatureNotSupported()
    }

    private val userChoiceBillingAndroid: SubscriptionUserChoiceBillingAndroidHandler = {
        throw OpenIapError.FeatureNotSupported(
            "Amazon Appstore does not support User Choice Billing events",
        )
    }

    private val developerProvidedBillingAndroid: SubscriptionDeveloperProvidedBillingAndroidHandler = {
        throw OpenIapError.FeatureNotSupported(
            "Amazon Appstore does not support Developer Provided Billing events",
        )
    }

    override val verifyAppOwnership: QueryVerifyAppOwnershipHandler = { _ ->
        AppOwnershipVerificationResult(reason = AppOwnershipVerificationReason.Unsupported, status = AppOwnershipStatus.Unknown, storeId = StoreIds.Amazon)
    }

    override val queryHandlers: QueryHandlers = QueryHandlers(
        isExternalPurchaseLinkAvailable = { isExternalPurchaseLinkAvailable() },
        verifyAppOwnership = verifyAppOwnership,
        fetchProducts = fetchProducts,
        getActiveSubscriptions = getActiveSubscriptions,
        getAvailablePurchases = getAvailablePurchases,
        getBillingChoiceInfoAndroid = { params ->
            getBillingChoiceInfo(params)
        },
        getStorefront = { getStorefront() },
        hasActiveSubscriptions = hasActiveSubscriptions
    )

    override val mutationHandlers: MutationHandlers = MutationHandlers(
        openExternalPurchaseLink = { request ->
            val activity = currentActivityRef?.get()
            when {
                activity != null -> openExternalPurchaseLink(activity, request)
                // Nothing will be shown, so no activity is needed to say so.
                !isExternalPurchaseLinkAvailable() -> ExternalPurchaseLinkResult(
                    platform = IapPlatform.Android,
                    status = ExternalPurchaseLinkStatus.Unavailable,
                )
                else -> throw OpenIapError.MissingCurrentActivity
            }
        },
        acknowledgePurchaseAndroid = acknowledgePurchaseAndroid,
        consumePurchaseAndroid = consumePurchaseAndroid,
        createBillingProgramReportingDetailsAndroid = { program, developerBillingType ->
            createBillingProgramReportingDetails(program, developerBillingType)
        },
        deepLinkToSubscriptions = deepLinkToSubscriptions,
        endConnection = endConnection,
        finishTransaction = finishTransaction,
        initConnection = initConnection,
        isBillingProgramAvailableAndroid = { program -> isBillingProgramAvailable(program) },
        launchExternalLinkAndroid = { params ->
            val activity = currentActivityRef?.get()
                ?: throw OpenIapError.MissingCurrentActivity
            launchExternalLink(activity, params)
        },
        // Amazon has no redemption surface and needs no Activity.
        openRedeemOfferCode = { null },
        requestPurchase = requestPurchase,
        restorePurchases = restorePurchases,
        showAlternativeBillingOnlyInformationDialogAndroid = {
            throw OpenIapError.FeatureNotSupported("Alternative Billing Only requires Google Play")
        },
        showBillingProgramInformationDialogAndroid = { params ->
            val activity = currentActivityRef?.get()
                ?: throw OpenIapError.MissingCurrentActivity
            showBillingProgramInformationDialog(activity, params)
        },
        showInAppMessagesAndroid = { params ->
            val activity = currentActivityRef?.get()
                ?: throw OpenIapError.MissingCurrentActivity
            showInAppMessages(activity, params)
        },
        verifyPurchase = verifyPurchase,
        verifyPurchaseWithProvider = verifyPurchaseWithProvider
    )

    override val subscriptionHandlers: SubscriptionHandlers = SubscriptionHandlers(
        developerProvidedBillingAndroid = developerProvidedBillingAndroid,
        purchaseError = purchaseError,
        purchaseUpdated = purchaseUpdated,
        subscriptionBillingIssue = subscriptionBillingIssue,
        userChoiceBillingAndroid = userChoiceBillingAndroid,
    )

    override suspend fun getStorefront(): String = withContext(Dispatchers.IO) {
        try {
            val response = requestUserData()
            when (response.requestStatus) {
                UserDataResponse.RequestStatus.SUCCESSFUL ->
                    resolveAmazonStorefront(response.userData?.marketplace)
                UserDataResponse.RequestStatus.NOT_SUPPORTED ->
                    throw OpenIapError.FeatureNotSupported(
                        "Amazon Appstore storefront is not supported on this device"
                    )
                UserDataResponse.RequestStatus.FAILED ->
                    throw OpenIapError.ServiceUnavailable(
                        "Amazon Appstore user data request failed"
                    )
            }
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            throw error as? OpenIapError ?: OpenIapError.ServiceUnavailable(error.message)
        }
    }

    override fun addPurchaseUpdateListener(listener: OpenIapPurchaseUpdateListener) {
        purchaseUpdateListeners.add(listener)
    }

    override fun removePurchaseUpdateListener(listener: OpenIapPurchaseUpdateListener) {
        purchaseUpdateListeners.remove(listener)
    }

    override fun addPurchaseErrorListener(listener: OpenIapPurchaseErrorListener) {
        purchaseErrorListeners.add(listener)
    }

    override fun removePurchaseErrorListener(listener: OpenIapPurchaseErrorListener) {
        purchaseErrorListeners.remove(listener)
    }

    override fun addUserChoiceBillingListener(listener: OpenIapUserChoiceBillingListener) = Unit

    override fun removeUserChoiceBillingListener(listener: OpenIapUserChoiceBillingListener) = Unit

    override fun addDeveloperProvidedBillingListener(listener: OpenIapDeveloperProvidedBillingListener) = Unit

    override fun removeDeveloperProvidedBillingListener(listener: OpenIapDeveloperProvidedBillingListener) = Unit

    override fun addSubscriptionBillingIssueListener(listener: OpenIapSubscriptionBillingIssueListener) = Unit

    override fun removeSubscriptionBillingIssueListener(listener: OpenIapSubscriptionBillingIssueListener) = Unit

    // Amazon holds no long-lived billing connection, so nothing can drop.
    override fun addConnectionStateListener(listener: OpenIapConnectionStateListener) = Unit

    override fun removeConnectionStateListener(listener: OpenIapConnectionStateListener) = Unit

    override fun enableBillingProgram(program: BillingProgramAndroid) {
        OpenIapLog.warn("enableBillingProgram is not supported on Amazon Appstore (no-op)", TAG)
    }

    override suspend fun isBillingProgramAvailable(
        program: BillingProgramAndroid
    ): BillingProgramAvailabilityResultAndroid = BillingProgramAvailabilityResultAndroid(
        billingProgram = program,
        isAvailable = false
    )

    override suspend fun createBillingProgramReportingDetails(
        program: BillingProgramAndroid,
        developerBillingType: DeveloperBillingTypeAndroid?
    ): BillingProgramReportingDetailsAndroid {
        throw OpenIapError.FeatureNotSupported("Amazon Appstore does not support Google Play billing programs")
    }

    override suspend fun launchExternalLink(
        activity: Activity,
        params: LaunchExternalLinkParamsAndroid
    ): Boolean = false

    override suspend fun openRedeemOfferCode(activity: Activity): Boolean {
        // No-op: offer-code redemption is a Google Play feature, not supported on Amazon Appstore
        OpenIapLog.warn("openRedeemOfferCode is not supported on Amazon (no-op)", TAG)
        return unsupportedRedeemOfferCode()
    }

    override suspend fun getBillingChoiceInfo(params: GetBillingChoiceInfoParamsAndroid): BillingChoiceInfoAndroid {
        throw OpenIapError.FeatureNotSupported("Amazon Appstore does not support Google Play Billing Choice")
    }

    override suspend fun showBillingProgramInformationDialog(
        activity: Activity,
        params: BillingProgramInformationDialogParamsAndroid
    ): BillingResultAndroid {
        throw OpenIapError.FeatureNotSupported("Amazon Appstore does not support Google Play Billing Choice")
    }

    override suspend fun showInAppMessages(
        activity: Activity,
        params: InAppMessageParamsAndroid?
    ): InAppMessageResultAndroid {
        throw OpenIapError.FeatureNotSupported("Amazon Appstore does not support Google Play billing in-app messages")
    }

    private fun rememberAmazonUserData(userData: UserData, generation: Long) {
        if (userData.userId.isNullOrBlank()) return
        requestLifecycle.runIfGenerationCurrent(generation) { cachedAmazonUserData = userData }
    }

    override fun onUserDataResponse(userDataResponse: UserDataResponse) {
        val generation = requestLifecycle.currentGeneration()
        val accepted = completeOrCache(
            userDataRequests,
            earlyUserDataResponses,
            userDataResponse.requestId.toString(),
            userDataResponse
        )
        // Cache only lifecycle-accepted callbacks so a late response cannot
        // overwrite the active identity after endConnection or a newer request.
        if (accepted && userDataResponse.requestStatus == UserDataResponse.RequestStatus.SUCCESSFUL) {
            userDataResponse.userData?.let { rememberAmazonUserData(it, generation) }
        }
    }

    override fun onProductDataResponse(productDataResponse: ProductDataResponse) {
        completeOrCache(
            productDataRequests,
            earlyProductDataResponses,
            productDataResponse.requestId.toString(),
            productDataResponse
        )
    }

    override fun onPurchaseResponse(purchaseResponse: PurchaseResponse) {
        val requestId = purchaseResponse.requestId.toString()
        clearPurchaseRequestTracking(requestId)
        if (deliverUnansweredPurchase(purchaseResponse)) return
        val accepted =
            completeOrCache(purchaseRequests, earlyPurchaseResponses, requestId, purchaseResponse)
        // The wait can end between the two calls above.
        if (!accepted) deliverUnansweredPurchase(purchaseResponse)
    }

    /** Handles the answer to a purchase nobody waits for anymore; false when a caller still does. */
    private fun deliverUnansweredPurchase(response: PurchaseResponse): Boolean {
        val requestId = response.requestId.toString()
        // Read first: ending the connection clears the SKU, so a found one is from this generation.
        val generation = requestLifecycle.currentGeneration()
        val sku = unansweredPurchaseSkus.remove(requestId) ?: return false
        if (response.requestStatus == PurchaseResponse.RequestStatus.SUCCESSFUL) {
            OpenIapLog.warn("Amazon purchase $requestId succeeded after its request ended", TAG)
            deliverSuccessfulPurchase(response, sku, generation)
        }
        return true
    }

    /**
     * Maps a successful purchase response and notifies listeners; null when it has no receipt.
     * The response is correlated by Amazon request ID, so the requested [sku] is safe even when
     * callbacks arrive out of order.
     */
    private fun deliverSuccessfulPurchase(
        response: PurchaseResponse,
        sku: String,
        generation: Long,
    ): PurchaseAndroid? {
        val receipt = response.receipt ?: return null
        if (!receipt.sku.isNullOrBlank() && receipt.sku != sku) {
            OpenIapLog.warn(
                "Amazon receipt SKU '${receipt.sku}' differs from requested SKU '$sku'. " +
                    "Using the requested SKU for the OpenIAP purchase productId; " +
                    "align the Amazon catalog and App Tester data for restore and server verification.",
                TAG
            )
        }
        cacheReceiptProduct(receipt, receipt.productTypeOrNull())
        response.userData?.let { rememberAmazonUserData(it, generation) }
        val purchase = receipt.toPurchase(
            productTypeOverride = receipt.productTypeOrNull(),
            productIdOverride = sku,
            userData = response.userData
        )
        for (listener in purchaseUpdateListeners) {
            runCatching { listener.onPurchaseUpdated(purchase) }
        }
        return purchase
    }

    private fun trackPurchaseRequest(requestId: String) {
        pendingPurchaseRequestId = requestId
        registerPurchaseLifecycleCallbacks()
    }

    private fun registerPurchaseLifecycleCallbacks() {
        if (purchaseLifecycleCallbacks != null) return
        val application = context.applicationContext as? Application ?: return
        val callbacks = object : Application.ActivityLifecycleCallbacks {
            override fun onActivityResumed(activity: Activity) {
                schedulePurchaseCancelFallback()
            }

            override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
            override fun onActivityStarted(activity: Activity) = Unit
            override fun onActivityPaused(activity: Activity) = Unit
            override fun onActivityStopped(activity: Activity) = Unit
            override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
            override fun onActivityDestroyed(activity: Activity) = Unit
        }
        application.registerActivityLifecycleCallbacks(callbacks)
        purchaseLifecycleCallbacks = callbacks
    }

    private fun schedulePurchaseCancelFallback() {
        val generation = requestLifecycle.currentGeneration()
        val requestId = pendingPurchaseRequestId ?: return
        purchaseCancelFallback?.let(mainHandler::removeCallbacks)
        val fallback = Runnable {
            val pending = purchaseRequests[requestId] ?: return@Runnable
            purchaseSkuByRequestId[requestId]?.let { sku ->
                requestLifecycle.runIfGenerationCurrent(generation) { unansweredPurchaseSkus[requestId] = sku }
            }
            val cancelled = pending.completeExceptionally(
                OpenIapError.UserCancelled("Amazon purchase failed or was cancelled")
            )
            if (!cancelled) unansweredPurchaseSkus.remove(requestId)
        }
        purchaseCancelFallback = fallback
        mainHandler.postDelayed(fallback, AMAZON_PURCHASE_CANCEL_FALLBACK_MS)
    }

    private fun clearPurchaseRequestTracking(requestId: String? = null) {
        val pendingRequestId = pendingPurchaseRequestId
        if (requestId != null && pendingRequestId != null && requestId != pendingRequestId) {
            return
        }
        purchaseCancelFallback?.let(mainHandler::removeCallbacks)
        purchaseCancelFallback = null
        pendingPurchaseRequestId = null
        val callbacks = purchaseLifecycleCallbacks ?: return
        (context.applicationContext as? Application)?.unregisterActivityLifecycleCallbacks(callbacks)
        purchaseLifecycleCallbacks = null
    }

    override fun onPurchaseUpdatesResponse(purchaseUpdatesResponse: PurchaseUpdatesResponse) {
        completeOrCache(
            purchaseUpdatesRequests,
            earlyPurchaseUpdatesResponses,
            purchaseUpdatesResponse.requestId.toString(),
            purchaseUpdatesResponse
        )
    }

    private fun emitPurchaseError(error: OpenIapError) {
        for (listener in purchaseErrorListeners) {
            runCatching { listener.onPurchaseError(error) }
        }
    }

    private fun emitPurchaseErrorAndThrow(error: OpenIapError): Nothing {
        emitPurchaseError(error)
        throw error
    }

    private fun issueAmazonRequest(
        operation: String,
        missingRequestError: () -> OpenIapError,
        onRegistered: (String) -> Unit = {},
        expectedGeneration: Long? = null,
        issue: () -> Any?,
    ): AmazonIssuedRequest {
        val nativeIssue = requestLifecycle.issueIfCurrent(expectedGeneration, issue)
            ?: throw OpenIapError.ServiceDisconnected(
                "Amazon Appstore connection ended before issuing $operation"
            )
        val generation = nativeIssue.generation
        val request = nativeIssue.request
        if (request == null) {
            requestLifecycle.cancelIssue(generation)
            throw missingRequestError()
        }
        val requestId = request.toString()
        return requestLifecycle.registerIssued(requestId, generation, onRegistered)
            ?: run {
                timedOutRequestIds.add(requestId)
                discardEarlyAmazonResponse(requestId)
                throw OpenIapError.ServiceDisconnected(
                    "Amazon Appstore connection ended while issuing $operation"
                )
            }
    }

    private fun discardEarlyAmazonResponse(requestId: String) {
        earlyProductDataResponses.remove(requestId)
        earlyPurchaseResponses.remove(requestId)
        earlyPurchaseUpdatesResponses.remove(requestId)
        earlyUserDataResponses.remove(requestId)
    }

    private suspend fun requestUserData(): UserDataResponse {
        val operationGeneration = requestLifecycle.currentGeneration()
        val issuedRequest = withContext(Dispatchers.Main) {
            ensureRegistered()
            issueAmazonRequest(
                operation = "getUserData",
                missingRequestError = { OpenIapError.StoreConnectionFailure("amazon") },
                expectedGeneration = operationGeneration,
            ) {
                runCatching { PurchasingService.getUserData() }
                    .getOrElse {
                    throw OpenIapError.StoreConnectionFailure("amazon")
                }
            }
        }
        return awaitAmazonResponse(issuedRequest, userDataRequests, earlyUserDataResponses)
    }

    private suspend fun requestProductData(
        skus: List<String>,
        expectedGeneration: Long,
    ): ProductDataResponse {
        val issuedRequest = withContext(Dispatchers.Main) {
            ensureRegistered()
            issueAmazonRequest(
                operation = "getProductData",
                missingRequestError = {
                    OpenIapError.QueryProduct.withDiagnostics(
                    debugMessage = "Amazon getProductData failed to return a requestId",
                    productIds = skus
                    )
                },
                expectedGeneration = expectedGeneration,
            ) {
                runCatching { PurchasingService.getProductData(skus.toSet()) }
                    .getOrElse { error ->
                        throw error.toOpenIapError("Amazon getProductData request failed")
                    }
            }
        }
        return awaitAmazonResponse(issuedRequest, productDataRequests, earlyProductDataResponses)
    }

    private suspend fun requestAmazonPurchase(sku: String): PurchaseResponse {
        val issuance = AmazonPurchaseIssuance(
            sku = sku,
            generation = requestLifecycle.currentGeneration(),
        )
        check(purchaseIssuance.compareAndSet(null, issuance)) {
            "Amazon purchase issuance must be single-flight"
        }
        val caller = currentCoroutineContext()
        val issuedRequest = try {
            // Once Amazon has the request, a cancelled caller still has to reach the wait below,
            // which keeps the SKU for a late success. A context that also switches dispatcher
            // checks for cancellation on the way back, so NonCancellable stays outside.
            withContext(NonCancellable) {
                withContext(Dispatchers.Main) {
                    caller.ensureActive()
                    ensureRegistered()
                    issueAmazonRequest(
                        operation = "purchase",
                        missingRequestError = {
                            OpenIapError.PurchaseFailed(
                                "Amazon purchase request did not return a requestId"
                            ).withProductId(sku)
                        },
                        onRegistered = { requestId ->
                            purchaseSkuByRequestId[requestId] = sku
                            trackPurchaseRequest(requestId)
                        },
                        expectedGeneration = issuance.generation,
                    ) {
                        runCatching { PurchasingService.purchase(sku) }
                            .getOrElse { error ->
                                throw error.toOpenIapError("Amazon purchase request failed")
                                    .withProductId(sku)
                            }
                    }
                }
            }
        } finally {
            purchaseIssuance.compareAndSet(issuance, null)
        }
        return try {
            awaitAmazonResponse(
                issuedRequest,
                purchaseRequests,
                earlyPurchaseResponses,
                timeoutMs = AMAZON_PURCHASE_REQUEST_TIMEOUT_MS,
                onUnanswered = { unansweredPurchaseSkus[issuedRequest.requestId] = sku },
                onAnswerUnread = ::deliverUnansweredPurchase,
            )
        } catch (error: CancellationException) {
            purchaseSkuByRequestId.remove(issuedRequest.requestId)
            purchaseErrorsPublishedAtEnd.remove(issuedRequest.requestId)
            throw error
        } catch (error: Throwable) {
            val purchaseError = error.toOpenIapError("Amazon purchase request failed")
                .withProductId(sku)
            throw AmazonPurchaseRequestFailure(
                requestId = issuedRequest.requestId,
                purchaseError = purchaseError,
            )
        } finally {
            clearPurchaseRequestTracking(issuedRequest.requestId)
        }
    }

    private suspend fun requestPurchaseUpdates(reset: Boolean): List<Purchase> =
        purchaseUpdatesSession.run {
            val operationGeneration = requestLifecycle.currentGeneration()
            val receipts = mutableListOf<AmazonReceipt>()
            var shouldReset = reset
            var pageCount = 0
            var hasMore = false
            var responseUserData: UserData? = null
            do {
                if (pageCount >= AMAZON_PURCHASE_UPDATES_MAX_PAGES) {
                    throw OpenIapError.ServiceTimeout(
                        "Amazon purchase updates exceeded pagination limit ($AMAZON_PURCHASE_UPDATES_MAX_PAGES pages)"
                    )
                }
                pageCount += 1
                val response = awaitPurchaseUpdates(shouldReset, operationGeneration)
                shouldReset = false
                when (response.requestStatus) {
                    PurchaseUpdatesResponse.RequestStatus.SUCCESSFUL -> {
                        response.userData?.let {
                            responseUserData = it
                            rememberAmazonUserData(it, operationGeneration)
                        }
                        receipts += response.receipts.orEmpty()
                            .filter {
                                shouldIncludeAmazonReceipt(
                                    isCanceled = it.isCanceled,
                                    hasCancelDate = it.cancelDate != null,
                                )
                            }
                    }
                    PurchaseUpdatesResponse.RequestStatus.NOT_SUPPORTED -> {
                        throw OpenIapError.FeatureNotSupported("Amazon Appstore IAP is not supported on this device")
                    }
                    PurchaseUpdatesResponse.RequestStatus.FAILED -> {
                        throw OpenIapError.RestoreFailed
                    }
                }
                hasMore = response.hasMore()
            } while (hasMore)
            val uniqueReceipts = deduplicateAmazonPurchaseUpdates(receipts) {
                it.receiptId.orEmpty()
            }
            hydrateProductTypesForReceipts(uniqueReceipts, operationGeneration)
            uniqueReceipts.map { receipt ->
                val productType = receipt.productTypeOrNull()
                    ?: productTypeBySku[receipt.sku.orEmpty()]
                cacheReceiptProduct(receipt, productType)
                receipt.toPurchase(
                    productTypeOverride = productType,
                    userData = responseUserData,
                )
            }
        }

    private suspend fun hydrateProductTypesForReceipts(
        receipts: List<AmazonReceipt>,
        expectedGeneration: Long,
    ) {
        val missingSkus = linkedSetOf<String>()
        for (receipt in receipts) {
            val sku = receipt.sku.orEmpty()
            if (sku.isBlank()) continue

            val productType = receipt.productTypeOrNull()
            if (productType != null) {
                cacheReceiptProduct(receipt, productType)
            } else if (!productTypeBySku.containsKey(sku)) {
                missingSkus += sku
            }
        }
        if (missingSkus.isEmpty()) return

        missingSkus.chunked(AMAZON_PRODUCT_DATA_BATCH_SIZE).forEach { batch ->
            val response = requestProductData(batch, expectedGeneration)
            when (response.requestStatus) {
                ProductDataResponse.RequestStatus.SUCCESSFUL -> {
                    response.productData.orEmpty().values.forEach { product ->
                        cacheProductType(product)
                    }
                }
                ProductDataResponse.RequestStatus.NOT_SUPPORTED -> {
                    throw OpenIapError.FeatureNotSupported("Amazon Appstore IAP is not supported on this device")
                }
                ProductDataResponse.RequestStatus.FAILED -> {
                    throw OpenIapError.QueryProduct.withDiagnostics(
                        debugMessage = "Amazon getProductData failed while hydrating purchase types",
                        productIds = batch,
                        productType = ProductQueryType.All.rawValue,
                        isEmptyProductList = response.productData.isNullOrEmpty()
                    )
                }
            }
        }
    }

    private fun cacheReceiptProduct(
        receipt: AmazonReceipt,
        productType: AmazonProductType?,
    ) {
        val receiptId = receipt.receiptId.orEmpty()
        val sku = receipt.sku.orEmpty()
        if (productType != null && receiptId.isNotBlank()) {
            purchaseTypeByReceiptId[receiptId] = productType
        }
        if (productType != null && sku.isNotBlank()) {
            productTypeBySku[sku] = productType
        }
    }

    private fun cacheProductType(product: AmazonProduct) {
        val sku = runCatching { product.sku }.getOrNull()
            ?.takeIf { it.isNotBlank() }
            ?: return
        val productType = runCatching { product.productType }.getOrNull() ?: return
        productTypeBySku[sku] = productType
    }

    private fun AmazonReceipt.productTypeOrNull(): AmazonProductType? {
        return runCatching { productType }.getOrNull()
    }

    private fun Throwable.toOpenIapError(defaultMessage: String): OpenIapError {
        return this as? OpenIapError
            ?: OpenIapError.PurchaseFailed("$defaultMessage: ${message ?: javaClass.simpleName}")
    }

    private suspend fun awaitPurchaseUpdates(
        reset: Boolean,
        expectedGeneration: Long,
    ): PurchaseUpdatesResponse {
        val issuedRequest = withContext(Dispatchers.Main) {
            ensureRegistered()
            issueAmazonRequest(
                operation = "getPurchaseUpdates",
                missingRequestError = { OpenIapError.RestoreFailed },
                expectedGeneration = expectedGeneration,
            ) {
                runCatching { PurchasingService.getPurchaseUpdates(reset) }
                    .getOrElse { throw OpenIapError.RestoreFailed }
            }
        }
        return awaitAmazonResponse(
            issuedRequest,
            purchaseUpdatesRequests,
            earlyPurchaseUpdatesResponses
        )
    }

    private suspend fun <T> awaitAmazonResponse(
        issuedRequest: AmazonIssuedRequest,
        pending: ConcurrentHashMap<String, CompletableDeferred<T>>,
        earlyResponses: ConcurrentHashMap<String, T>,
        timeoutMs: Long = AMAZON_REQUEST_TIMEOUT_MS,
        onUnanswered: () -> Unit = {},
        onAnswerUnread: (T) -> Unit = {},
    ): T {
        val requestId = issuedRequest.requestId
        if (!requestLifecycle.isCurrent(issuedRequest)) {
            timedOutRequestIds.add(requestId)
            throw OpenIapError.ServiceDisconnected(
                "Amazon Appstore connection ended before the response wait was installed"
            )
        }
        val earlyResponse = earlyResponses.remove(requestId)
        if (earlyResponse != null) {
            if (requestLifecycle.completeIfCurrent(requestId)) return earlyResponse
            timedOutRequestIds.add(requestId)
            throw OpenIapError.ServiceDisconnected(
                "Amazon Appstore connection ended before the early response was claimed"
            )
        }

        val deferred = CompletableDeferred<T>()
        val installed = requestLifecycle.installIfCurrent(issuedRequest) {
            pending[requestId] = deferred
        }
        if (!installed) {
            pending.remove(requestId, deferred)
            timedOutRequestIds.add(requestId)
            throw OpenIapError.ServiceDisconnected(
                "Amazon Appstore connection ended while the response wait was being installed"
            )
        }
        earlyResponses.remove(requestId)?.let { response ->
            pending.remove(requestId, deferred)
            if (requestLifecycle.completeIfCurrent(requestId)) return response
            timedOutRequestIds.add(requestId)
            throw OpenIapError.ServiceDisconnected(
                "Amazon Appstore connection ended before the early response was claimed"
            )
        }

        suspend fun abandon(cause: CancellationException) {
            requestLifecycle.runIfGenerationCurrent(issuedRequest.generation, onUnanswered)
            // Losing this race means Amazon answered before the caller could read it.
            if (!deferred.completeExceptionally(cause)) {
                withContext(NonCancellable) { runCatching { deferred.await() } }.onSuccess(onAnswerUnread)
            }
            timedOutRequestIds.add(requestId)
            earlyResponses.remove(requestId)
        }

        return try {
            withTimeout(timeoutMs) { deferred.await() }
        } catch (error: TimeoutCancellationException) {
            abandon(error)
            throw OpenIapError.ServiceTimeout("Amazon Appstore request timed out")
        } catch (error: CancellationException) {
            abandon(error)
            throw error
        } finally {
            pending.remove(requestId, deferred)
            requestLifecycle.complete(requestId)
        }
    }

    /**
     * Returns true when the response was accepted by the current request
     * lifecycle (delivered to its Deferred or cached as an early response),
     * false when it was ignored as timed-out, ended, or unknown.
     */
    private fun <T> completeOrCache(
        pending: ConcurrentHashMap<String, CompletableDeferred<T>>,
        earlyResponses: ConcurrentHashMap<String, T>,
        requestId: String,
        value: T
    ): Boolean {
        if (timedOutRequestIds.remove(requestId)) {
            requestLifecycle.complete(requestId)
            OpenIapLog.warn(
                "Ignoring late Amazon Appstore response for aborted request $requestId",
                TAG
            )
            return false
        }
        val deferred = pending[requestId]
        if (deferred != null) {
            var accepted = false
            requestLifecycle.completeIfCurrent(requestId) {
                pending.remove(requestId, deferred)
                accepted = deferred.complete(value)
            }
            if (!accepted) {
                OpenIapLog.warn(
                    "Ignoring Amazon Appstore response for an ended request $requestId",
                    TAG,
                )
            }
            return accepted
        }
        val cached = requestLifecycle.cacheIfCurrent(requestId) {
            if (earlyResponses.size >= AMAZON_EARLY_RESPONSE_CACHE_MAX) {
                earlyResponses.keys.firstOrNull()?.let(earlyResponses::remove)
            }
            earlyResponses[requestId] = value
        }
        if (!cached) {
            OpenIapLog.warn(
                "Ignoring Amazon Appstore response for unknown request $requestId",
                TAG,
            )
        }
        return cached
    }

    private fun <T> failPendingAmazonRequests(
        pending: ConcurrentHashMap<String, CompletableDeferred<T>>,
        abortedRequestIds: Set<String>,
        debugMessage: String,
    ) {
        for (requestId in abortedRequestIds) {
            pending.remove(requestId)?.let { deferred ->
                // Reuse the late-response suppression set so a store callback
                // arriving after endConnection cannot be retained as an early
                // response for a future logical connection.
                timedOutRequestIds.add(requestId)
                deferred.completeExceptionally(
                    OpenIapError.ServiceDisconnected(debugMessage)
                )
            }
        }
    }

    private suspend fun acknowledgePurchase(purchaseToken: String): Boolean = fulfillPurchase(
        purchaseToken = purchaseToken,
        operation = "acknowledge"
    )

    private suspend fun consumePurchase(purchaseToken: String): Boolean = fulfillPurchase(
        purchaseToken = purchaseToken,
        operation = "consume"
    )

    private suspend fun fulfillPurchase(
        purchaseToken: String,
        operation: String
    ): Boolean = try {
        notifyFulfilled(purchaseToken)
        true
    } catch (error: OpenIapError) {
        OpenIapLog.warn("Amazon $operation failed: ${error.message}", TAG)
        false
    }

    /** Amazon's only finish call; failures surface as [OpenIapError] like the other stores. */
    private suspend fun notifyFulfilled(receiptId: String) = withContext(Dispatchers.IO) {
        try {
            ensureRegistered()
            PurchasingService.notifyFulfillment(receiptId, FulfillmentResult.FULFILLED)
        } catch (error: RuntimeException) {
            throw error.toOpenIapError("Amazon fulfillment failed")
        }
    }

    private fun AmazonProduct.toInAppProduct(): ProductAndroid {
        return ProductAndroid(
            currency = "",
            debugDescription = description,
            description = description.orEmpty(),
            displayName = title,
            displayPrice = price.orEmpty(),
            id = sku,
            nameAndroid = title.orEmpty(),
            platform = IapPlatform.Android,
            price = price.toPriceAmount(),
            productStatusAndroid = ProductStatusAndroid.Ok,
            title = title.orEmpty(),
            type = ProductType.InApp
        )
    }

    private fun AmazonProduct.toSubscriptionProduct(): ProductSubscriptionAndroid =
        buildAmazonSubscriptionProduct(
            sku = sku,
            title = title,
            description = description,
            price = price,
            subscriptionPeriod = subscriptionPeriod,
            freeTrialPeriod = freeTrialPeriod
        )

    private fun String?.toPriceAmount(): Double {
        return AmazonPriceParser.toPriceAmount(this)
    }

    private fun AmazonReceipt.toPurchase(
        productTypeOverride: AmazonProductType? = productTypeOrNull(),
        productIdOverride: String? = null,
        userData: UserData? = null
    ): PurchaseAndroid {
        val dateMillis = purchaseDate?.time?.toDouble() ?: 0.0
        val receiptCanceled = isCanceled || cancelDate != null
        val receiptDeferred = isDeferred
        // The response's own userData is authoritative for this purchase; the
        // cached snapshot is the fallback. Never mix fields across snapshots.
        val resolvedUserData = userData ?: cachedAmazonUserData
        return buildAmazonPurchase(
            packageName = context.packageName,
            receiptId = receiptId,
            receiptSku = sku,
            isSubscription = productTypeOverride == AmazonProductType.SUBSCRIPTION,
            purchaseDateMillis = dateMillis,
            isCanceled = receiptCanceled,
            isDeferred = receiptDeferred,
            deferredSku = deferredSku,
            termSku = termSku,
            productIdOverride = productIdOverride,
            userIdAmazon = resolvedUserData?.userId,
            userMarketplaceAmazon = resolvedUserData?.marketplace
        ).copy(dataAndroid = toJSON().toString())
    }

}
