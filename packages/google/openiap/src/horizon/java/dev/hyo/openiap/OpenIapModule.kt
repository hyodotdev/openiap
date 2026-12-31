package dev.hyo.openiap

import android.app.Activity
import android.content.Context
import android.content.pm.ApplicationInfo
import com.meta.horizon.billingclient.api.AcknowledgePurchaseParams
import com.meta.horizon.billingclient.api.BillingClient
import com.meta.horizon.billingclient.api.BillingClientStateListener
import com.meta.horizon.billingclient.api.BillingFlowParams
import com.meta.horizon.billingclient.api.BillingResult
import com.meta.horizon.billingclient.api.ConsumeParams
import com.meta.horizon.billingclient.api.GetBillingConfigParams
import com.meta.horizon.billingclient.api.PendingPurchasesParams
import com.meta.horizon.billingclient.api.ProductDetails as HorizonProductDetails
import com.meta.horizon.billingclient.api.Purchase as HorizonPurchase
import com.meta.horizon.billingclient.api.PurchasesUpdatedListener
import com.meta.horizon.billingclient.api.QueryProductDetailsParams
import com.meta.horizon.billingclient.api.QueryPurchasesParams
import horizon.platform.users.Users
import dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener
import dev.hyo.openiap.helpers.isSubscriptionReplacementTargetCountValid
import dev.hyo.openiap.helpers.ActiveStoreConnection
import dev.hyo.openiap.helpers.ActiveStoreListenerOwner
import dev.hyo.openiap.helpers.ActiveStoreOperationRegistry
import dev.hyo.openiap.helpers.isPurchaseForPendingRequest
import dev.hyo.openiap.helpers.claimPendingPurchaseIfOwned
import dev.hyo.openiap.helpers.collectAllProductQueryResults
import dev.hyo.openiap.helpers.PurchaseDeliveryClaims
import dev.hyo.openiap.helpers.PurchaseTokenSettler
import dev.hyo.openiap.helpers.connectionClientToClose
import dev.hyo.openiap.helpers.requireAuthoritativeStorefrontCountry
import dev.hyo.openiap.helpers.onPurchaseError
import dev.hyo.openiap.helpers.onPurchaseUpdated
import dev.hyo.openiap.helpers.restorePurchasesHorizon
import dev.hyo.openiap.helpers.queryPurchasesHorizon
import dev.hyo.openiap.helpers.ProductManager
import dev.hyo.openiap.helpers.queryProductDetailsHorizon
import dev.hyo.openiap.helpers.resumeGuard
import dev.hyo.openiap.helpers.toAndroidPurchaseArgs
import dev.hyo.openiap.helpers.transitionStoreConnection
import dev.hyo.openiap.utils.HorizonBillingConverters.toActiveSubscription
import dev.hyo.openiap.utils.HorizonBillingConverters.toInAppProduct
import dev.hyo.openiap.utils.HorizonBillingConverters.toPurchase
import dev.hyo.openiap.utils.HorizonBillingConverters.toSubscriptionProduct
import dev.hyo.openiap.utils.verifyPurchaseWithHorizon
import dev.hyo.openiap.MutationVerifyPurchaseHandler
import dev.hyo.openiap.MutationVerifyPurchaseWithProviderHandler
import dev.hyo.openiap.PurchaseVerificationProvider
import dev.hyo.openiap.utils.verifyPurchaseWithIapkit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "OpenIapModule"
private const val HORIZON_APP_ID_META_DATA = "com.meta.horizon.platform.HORIZON_APP_ID"
private const val PURCHASE_QUERY_INITIAL_DELAY_MS = 500L
private const val PURCHASE_QUERY_INTERVAL_MS = 1_000L
private const val PURCHASE_QUERY_MAX_ATTEMPTS = 300

/**
 * Horizon's setup failure mapped to its OpenIAP error, such as `billing-unavailable`. `null` when
 * connected, and for DEVELOPER_ERROR, which wrappers would read as a refused rebuild.
 */
internal fun horizonSetupError(responseCode: Int, debugMessage: String?): OpenIapError? =
    when (responseCode) {
        BillingClient.BillingResponseCode.OK,
        BillingClient.BillingResponseCode.DEVELOPER_ERROR -> null
        else -> OpenIapError.fromBillingResponseCode(responseCode, debugMessage)
    }

/**
 * Starts [client] even while another client in the process is connected. Meta shares one connection state
 * between all clients: a new client reports ready without starting, then crashes on its first purchases query.
 */
internal fun startBillingConnection(client: BillingClient, listener: BillingClientStateListener) {
    client.endConnection()
    client.startConnection(listener)
}

internal fun resolveHorizonAppId(metaData: android.os.Bundle?): String? =
    metaData?.getString(HORIZON_APP_ID_META_DATA)?.takeIf { it.isNotBlank() }

internal fun isDebuggableApp(applicationInfo: ApplicationInfo): Boolean =
    (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0

// The generated copy() drops includeClientPayload and horizon, so rebuild.
private fun RequestVerifyPurchaseWithIapkitProps.withHorizon(
    horizon: RequestVerifyPurchaseWithIapkitHorizonProps,
): RequestVerifyPurchaseWithIapkitProps = RequestVerifyPurchaseWithIapkitProps(
    amazon = amazon,
    apiKey = apiKey,
    apple = apple,
    baseUrl = baseUrl,
    google = google,
    includeClientPayload = includeClientPayload,
    horizon = horizon,
    microsoft = microsoft,
    paddle = paddle,
    stripe = stripe,
)

internal fun withResolvedHorizonUserId(
    options: RequestVerifyPurchaseWithIapkitProps,
    userId: String,
): RequestVerifyPurchaseWithIapkitProps = options.withHorizon(
    requireNotNull(options.horizon).copy(
        userId = userId.trim().takeIf { it.isNotEmpty() }
            ?: throw IllegalArgumentException("Horizon user ID must not be blank"),
    ),
)

// Meta has no sandbox, so a debuggable build stands in for one. A value the caller set wins.
internal fun withDefaultHorizonSandbox(
    options: RequestVerifyPurchaseWithIapkitProps,
    isDebuggable: Boolean,
): RequestVerifyPurchaseWithIapkitProps {
    val horizon = options.horizon?.takeIf { it.sandbox == null } ?: return options
    return options.withHorizon(
        RequestVerifyPurchaseWithIapkitHorizonProps(
            sku = horizon.sku,
            userId = horizon.userId,
            sandbox = isDebuggable,
        ),
    )
}

/**
 * Bounded purchase polling for Horizon, whose compatibility callback can be
 * omitted after a successfully launched flow. `null` means request ownership
 * was lost; an empty list means the bounded window elapsed without a match.
 */
internal suspend fun <T> pollHorizonPurchases(
    initialDelayMillis: Long,
    intervalMillis: Long,
    maxAttempts: Int,
    ownsRequest: () -> Boolean,
    query: suspend () -> List<T>,
    matches: (T) -> Boolean,
    onQueryFailure: (Throwable) -> Unit = {},
): List<T>? {
    require(initialDelayMillis >= 0)
    require(intervalMillis >= 0)
    require(maxAttempts > 0)

    if (initialDelayMillis > 0) delay(initialDelayMillis)
    repeat(maxAttempts) { attempt ->
        if (!ownsRequest()) return null
        val matched = try {
            query().filter(matches)
        } catch (error: Throwable) {
            if (error is CancellationException || error is Error) throw error
            onQueryFailure(error)
            emptyList()
        }
        if (matched.isNotEmpty()) return matched
        if (attempt + 1 < maxAttempts && intervalMillis > 0) delay(intervalMillis)
    }
    return emptyList()
}

internal fun horizonUnsupportedPurchaseError(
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
        "One-time product offer tokens are not supported by Meta Horizon Billing"
    )
    else -> null
}

internal fun horizonPurchaseSkuCountError(skus: Collection<String>): OpenIapError? = when {
    skus.isEmpty() -> OpenIapError.EmptySkuList
    skus.size != 1 -> OpenIapError.DeveloperError(
        "Meta Horizon Billing purchases one SKU at a time"
    )
    else -> null
}

/**
 * Base SKU of a Horizon product id. Horizon reports a subscription purchase under a per-term
 * virtual SKU (`premium:SUBSCRIPTION__MONTHLY`), while its ProductDetails use the base SKU.
 */
internal fun horizonBaseSku(productId: String): String =
    productId.substringBefore(HorizonProductDetails.SUBS_VIRTUAL_SKU_PREFIX)

/** The distinct base SKUs of a Horizon purchase's product ids. */
internal fun Purchase.horizonBaseSkus(): List<String> =
    (listOf(productId) + ids.orEmpty())
        .filter(String::isNotBlank)
        .map(::horizonBaseSku)
        .distinct()

internal fun matchesRequestedProductIds(
    primaryProductId: String,
    productIds: Collection<String>,
    requestedProductIds: Collection<String>,
): Boolean {
    if (requestedProductIds.isEmpty()) return true
    val requested = requestedProductIds.mapTo(HashSet(), ::horizonBaseSku)
    return (productIds + primaryProductId).any { horizonBaseSku(it) in requested }
}

internal fun hasInvalidHorizonSubscriptionOffer(
    requestedSkus: Collection<String>,
    offers: Collection<AndroidSubscriptionOfferInput>,
): Boolean {
    val requestedCounts = requestedSkus.groupingBy { it }.eachCount()
    val offerCounts = offers.groupingBy { it.sku }.eachCount()
    return offers.any { it.sku !in requestedCounts || it.offerToken.isBlank() } ||
        offerCounts.any { (sku, count) -> count > requestedCounts.getValue(sku) }
}

internal fun uniqueHorizonBasePlanId(values: Collection<String?>): String? =
    values.mapNotNull { it?.takeIf(String::isNotBlank) }.distinct().singleOrNull()

internal fun resolveHorizonProductType(
    productIds: Collection<String>,
    pendingRequestSkus: Set<String>,
    pendingRequestType: ProductQueryType?,
    cachedSubscriptionProductIds: Set<String>,
    cachedInAppProductIds: Set<String>,
): ProductQueryType? {
    if (pendingRequestType != null && productIds.any { it in pendingRequestSkus }) {
        return pendingRequestType
    }
    val isSubscription = productIds.any { it in cachedSubscriptionProductIds }
    val isInApp = productIds.any { it in cachedInAppProductIds }
    return when {
        isSubscription && !isInApp -> ProductQueryType.Subs
        isInApp && !isSubscription -> ProductQueryType.InApp
        else -> null
    }
}


/**
 * OpenIapModule for Meta Horizon Billing. Reads the Horizon App ID from the
 * `com.meta.horizon.platform.HORIZON_APP_ID` AndroidManifest.xml meta-data key.
 *
 * @param context Android context
 */
class OpenIapModule(
    private val context: Context,
) : OpenIapProtocol, PurchaseTokenSettler {

    private val appId: String? by lazy {
        try {
            val appInfo = context.packageManager.getApplicationInfo(
                context.packageName,
                android.content.pm.PackageManager.GET_META_DATA
            )
            val id = resolveHorizonAppId(appInfo.metaData)
            OpenIapLog.debug("Read Horizon App ID from manifest: $id", TAG)
            id
        } catch (e: Exception) {
            OpenIapLog.warn("Failed to read Horizon App ID from AndroidManifest.xml: ${e.message}", TAG)
            null
        }
    }

    @Volatile
    private var billingClient: BillingClient? = null
    private val connectionLifecycleLock = Any()
    private fun currentStoreConnection() =
        ActiveStoreConnection(billingClient, connectionGeneration)

    private var connectionGeneration = 0L
    private val activeOperations = ActiveStoreOperationRegistry<BillingClient>(connectionLifecycleLock) {
        currentStoreConnection()
    }
    private fun listenerOwner(client: BillingClient, generation: Long) =
        ActiveStoreListenerOwner(
            connectionLifecycleLock,
            ::currentStoreConnection,
            { client },
            generation,
        )

    private var connectionAttempt: ConnectionAttempt? = null

    private fun replaceBillingClientLocked(next: BillingClient?): BillingClient? =
        billingClient.also { previous ->
            billingClient = transitionStoreConnection(previous, next, productManager::clear)
        }

    internal data class ConnectionAttempt(
        val generation: Long,
        val completion: CompletableDeferred<Boolean> = CompletableDeferred(),
    )

    private data class ConnectionEnd(
        val client: BillingClient?,
        val initAttempt: ConnectionAttempt?,
        val pendingPurchase: PendingPurchaseSnapshot?,
        val operationFailures: List<() -> Unit>,
    )
    private var currentActivityRef: WeakReference<Activity>? = null
    private val purchaseDeliveryClaims = PurchaseDeliveryClaims()

    private data class PendingPurchaseSnapshot(
        val client: BillingClient,
        val callback: (Result<List<Purchase>>) -> Unit,
        val requestedSkus: Set<String>,
        val requestedType: ProductQueryType?,
        val selectedBasePlanIds: Map<String, String> = emptyMap(),
        val launchStartedAtMillis: Double? = null,
        val tokensBeforeLaunch: Set<String> = emptySet(),
    )
    private var pendingPurchase: PendingPurchaseSnapshot? = null

    private fun clearPurchaseStateLocked() {
        pendingPurchase = null
    }

    private fun takePurchaseCallback(
        expectedCallback: (Result<List<Purchase>>) -> Unit,
        expectedClient: BillingClient? = null,
    ): ((Result<List<Purchase>>) -> Unit)? = claimPendingPurchaseIfOwned(
        lock = connectionLifecycleLock,
        current = { pendingPurchase },
        owns = { pending ->
            pending.callback === expectedCallback &&
                (expectedClient == null ||
                    billingClient === expectedClient && pending.client === expectedClient)
        },
        clear = ::clearPurchaseStateLocked,
    )?.callback

    private fun consumePurchaseCallback(
        expectedCallback: (Result<List<Purchase>>) -> Unit,
        result: Result<List<Purchase>>,
        expectedClient: BillingClient? = null,
    ): Boolean {
        val callback = takePurchaseCallback(expectedCallback, expectedClient)
        callback?.invoke(result)
        return callback != null
    }

    private fun installPurchaseCallback(
        expectedClient: BillingClient,
        requestedSkus: Set<String>,
        requestedType: ProductQueryType,
        tokensBeforeLaunch: Set<String>,
        callback: (Result<List<Purchase>>) -> Unit
    ): OpenIapError? = synchronized(connectionLifecycleLock) {
        when {
            billingClient !== expectedClient || !expectedClient.isReady() -> OpenIapError.ServiceDisconnected(
                "Billing connection ended before the purchase request could start"
            )
            pendingPurchase != null -> OpenIapError.PurchaseInProgress()
            else -> {
                pendingPurchase = PendingPurchaseSnapshot(
                    client = expectedClient,
                    callback = callback,
                    requestedSkus = requestedSkus.toSet(),
                    requestedType = requestedType,
                    tokensBeforeLaunch = tokensBeforeLaunch,
                )
                null
            }
        }
    }

    private fun ownsPurchaseCallback(
        expectedClient: BillingClient,
        callback: (Result<List<Purchase>>) -> Unit,
    ): Boolean = synchronized(connectionLifecycleLock) {
        billingClient === expectedClient &&
            pendingPurchase?.let {
                it.client === expectedClient && it.callback === callback
            } == true
    }

    private fun clearPurchaseCallback(callback: (Result<List<Purchase>>) -> Unit) {
        synchronized(connectionLifecycleLock) {
            val state = pendingPurchase
            if (state?.callback === callback && state.launchStartedAtMillis == null) {
                clearPurchaseStateLocked()
            }
        }
    }

    private fun launchPurchaseFlowIfOwned(
        expectedClient: BillingClient,
        expectedCallback: (Result<List<Purchase>>) -> Unit,
        launchStartedAtMillis: Double,
        selectedBasePlanIds: Map<String, String>,
        launch: () -> BillingResult,
    ): Result<BillingResult>? = synchronized(connectionLifecycleLock) {
        val state = pendingPurchase
        if (
            billingClient !== expectedClient ||
            !expectedClient.isReady() ||
            state?.client !== expectedClient ||
            state.callback !== expectedCallback
        ) {
            null
        } else {
            pendingPurchase = state.copy(
                selectedBasePlanIds = selectedBasePlanIds.toMap(),
                launchStartedAtMillis = launchStartedAtMillis,
            )
            runCatching(launch)
        }
    }

    private fun finishPurchaseCallback(
        expectedClient: BillingClient,
        expectedCallback: (Result<List<Purchase>>) -> Unit,
        error: OpenIapError,
    ): Boolean {
        val pending = synchronized(connectionLifecycleLock) {
            pendingPurchase?.takeIf {
                billingClient === expectedClient &&
                    it.client === expectedClient && it.callback === expectedCallback
            }?.also { clearPurchaseStateLocked() }
        } ?: return false
        error.withProductId(pending.requestedSkus.singleOrNull())
        emitPurchaseError(error)
        pending.callback(Result.success(emptyList()))
        return true
    }

    private fun correlateSelectedBasePlan(
        purchase: PurchaseAndroid,
        selectedBasePlanIds: Map<String, String>,
    ): PurchaseAndroid {
        if (selectedBasePlanIds.isEmpty()) return purchase
        val basePlanId = uniqueHorizonBasePlanId(
            purchase.horizonBaseSkus().map(selectedBasePlanIds::get)
        )
        return if (basePlanId == null) purchase else purchase.copy(currentPlanId = basePlanId)
    }

    /**
     * Resolves the request with [purchases] and delivers each purchase state to listeners once.
     * Already-owned recovery passes [redeliver]: the user asked again for what they own.
     * Delivery is recorded before the caller resumes, so a late store callback for these
     * purchases cannot complete the caller's next request.
     */
    private fun completePurchaseRequest(
        client: BillingClient,
        callback: (Result<List<Purchase>>) -> Unit,
        purchases: List<Purchase>,
        selectedBasePlanIds: Map<String, String>,
        redeliver: Boolean = false,
    ): Boolean {
        val correlated = purchases.map { purchase ->
            (purchase as? PurchaseAndroid)?.let { correlateSelectedBasePlan(it, selectedBasePlanIds) }
                ?: purchase
        }
        val taken = takePurchaseCallback(callback, client) ?: return false
        correlated.forEach { purchase ->
            if (!purchaseDeliveryClaims.claim(purchase) && !redeliver) return@forEach
            for (listener in purchaseUpdateListeners) {
                runCatching { listener.onPurchaseUpdated(purchase) }
            }
        }
        taken(Result.success(correlated))
        return true
    }

    /**
     * An owned purchase of the requested SKU satisfies a request the store answers as already owned.
     * When Meta reports none, the request fails with [error], or keeps waiting without one.
     */
    private fun recoverAlreadyOwnedPurchase(
        client: BillingClient,
        callback: (Result<List<Purchase>>) -> Unit,
        requestedSkus: Set<String>,
        requestedType: ProductQueryType?,
        selectedBasePlanIds: Map<String, String>,
        error: OpenIapError?,
        redeliver: Boolean = true,
    ) {
        val productType = if (requestedType == ProductQueryType.Subs) {
            BillingClient.ProductType.SUBS
        } else {
            BillingClient.ProductType.INAPP
        }
        scope.launch {
            val owned = try {
                queryPurchasesHorizon(client, activeOperations, productType).filter { purchase ->
                    matchesRequestedProductIds(
                        primaryProductId = purchase.productId,
                        productIds = purchase.ids.orEmpty(),
                        requestedProductIds = requestedSkus,
                    )
                }
            } catch (queryError: CancellationException) {
                throw queryError
            } catch (queryError: Exception) {
                OpenIapLog.warn("Horizon already-owned recovery failed: ${queryError.message}", TAG)
                emptyList()
            }
            if (owned.isNotEmpty()) {
                completePurchaseRequest(client, callback, owned, selectedBasePlanIds, redeliver)
            } else if (error != null) {
                finishPurchaseCallback(client, callback, error)
            }
        }
    }

    /** Extracted from the BillingClientStateListener so tests can drive a setup answer directly. */
    internal fun handleBillingSetupFinished(
        attempt: ConnectionAttempt,
        client: BillingClient,
        result: BillingResult,
    ) {
        val ok = result.responseCode == BillingClient.BillingResponseCode.OK
        if (!ok) {
            OpenIapLog.warn("Horizon setup failed: code=${result.responseCode}, ${result.debugMessage}", TAG)
        } else {
            OpenIapLog.info("Horizon billing connected successfully", TAG)
        }
        finishConnectionAttempt(
            attempt,
            client,
            ok,
            setupError = horizonSetupError(result.responseCode, result.debugMessage),
        )
    }

    /** Extracted from the BillingClientStateListener so tests can drive a drop directly. */
    internal fun handleBillingServiceDisconnected(
        client: BillingClient,
        ownsAttempt: () -> Boolean = { false },
        onSetupPending: () -> Unit = {},
    ) {
        OpenIapLog.info("Horizon service disconnected", TAG)
        val (setupPending, droppedLiveClient, operationFailures) =
            synchronized(connectionLifecycleLock) {
                val isCurrent = billingClient === client
                val pending = isCurrent && ownsAttempt()
                if (isCurrent && !pending) {
                    connectionGeneration += 1
                    replaceBillingClientLocked(null)
                }
                val failures = activeOperations.invalidate(client) {
                    OpenIapError.ServiceDisconnected("Billing service disconnected")
                }
                Triple(pending, isCurrent && !pending, failures)
            }
        operationFailures.forEach { it() }
        if (setupPending) onSetupPending()
        failPurchaseCallbackForClient(
            client,
            OpenIapError.ServiceDisconnected("Billing service disconnected during purchase"),
        )
        // Notify last, once module state has settled, and never for a superseded client.
        if (droppedLiveClient) notifyBillingServiceDisconnected()
    }

    private fun notifyBillingServiceDisconnected() {
        for (listener in connectionStateListeners) {
            try {
                listener.onBillingServiceDisconnected()
            } catch (t: Throwable) {
                OpenIapLog.error("connectionState listener threw", t, TAG)
            }
        }
    }

    private fun failPurchaseCallbackForClient(
        expectedClient: BillingClient,
        error: OpenIapError,
    ) {
        val (callback, pendingSku) = synchronized(connectionLifecycleLock) {
            if (pendingPurchase?.client === expectedClient) {
                (pendingPurchase?.callback to pendingPurchase?.requestedSkus?.singleOrNull())
                    .also { clearPurchaseStateLocked() }
            } else {
                null to null
            }
        }
        callback ?: return
        error.withProductId(pendingSku)
        emitPurchaseError(error)
        callback(Result.failure(error))
    }
    private val productManager = ProductManager()
    private val fallbackActivity: Activity? = if (context is Activity) context else null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val purchaseUpdateListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapPurchaseUpdateListener>()
    private val purchaseErrorListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapPurchaseErrorListener>()
    private val userChoiceBillingListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapUserChoiceBillingListener>()
    private val developerProvidedBillingListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapDeveloperProvidedBillingListener>()
    private val connectionStateListeners =
        java.util.concurrent.CopyOnWriteArraySet<dev.hyo.openiap.listener.OpenIapConnectionStateListener>()

    init {
        // Build BillingClient in initConnection(), not here: a React Native context has no Activity yet.
        OpenIapLog.debug("OpenIapModule initialized (Horizon flavor)", TAG)
    }

    override fun setActivity(activity: Activity?) {
        currentActivityRef = activity?.let { WeakReference(it) }
    }

    override val initConnection: MutationInitConnectionHandler = {
        withContext(Dispatchers.IO) {
            OpenIapLog.info("=== INIT CONNECTION ===", TAG)

            val (attempt, isOwner) = synchronized(connectionLifecycleLock) {
                val currentClient = billingClient
                if (currentClient?.isReady() == true) {
                    return@withContext true
                }
                connectionAttempt?.let { existing ->
                    return@synchronized existing to false
                }
                ConnectionAttempt(connectionGeneration).also { created ->
                    connectionAttempt = created
                } to true
            }

            if (!isOwner) {
                return@withContext withTimeoutOrNull(15_000) {
                    attempt.completion.await()
                } ?: false
            }

            val activityForInit = currentActivityRef?.get() ?: fallbackActivity
            if (activityForInit == null) {
                val error = OpenIapError.MissingCurrentActivity
                synchronized(connectionLifecycleLock) {
                    if (
                        connectionAttempt === attempt &&
                        connectionGeneration == attempt.generation
                    ) {
                        connectionAttempt = null
                    }
                }
                attempt.completion.completeExceptionally(error)
                return@withContext attempt.completion.await()
            }
            OpenIapLog.debug("Building BillingClient with ${activityForInit.javaClass.simpleName}...", TAG)
            lateinit var client: BillingClient
            client = runCatching {
                buildBillingClient(
                    activityForInit,
                    PurchasesUpdatedListener { result, purchases ->
                        onPurchasesUpdated(client, attempt.generation, result, purchases)
                    },
                )
            }
                .getOrElse { error ->
                    OpenIapLog.warn("Failed to build BillingClient: ${error.message}", TAG)
                    finishConnectionAttempt(attempt, null, false)
                    return@withContext attempt.completion.await()
                }

            val (installed, previousClient, replacedOperationFailures) = synchronized(connectionLifecycleLock) {
                if (
                    connectionAttempt === attempt &&
                    connectionGeneration == attempt.generation
                ) {
                    val previous = replaceBillingClientLocked(client)
                    val failures = previous?.takeIf { it !== client }?.let { replaced ->
                        activeOperations.invalidate(replaced) {
                            OpenIapError.ServiceDisconnected("Billing client was replaced")
                        }
                    }.orEmpty()
                    Triple(true, previous, failures)
                } else {
                    Triple(false, null, emptyList())
                }
            }
            replacedOperationFailures.forEach { it() }
            if (!installed) {
                client.endConnection()
                attempt.completion.complete(false)
                return@withContext false
            }
            previousClient?.takeIf { it !== client }?.let { previous ->
                failPurchaseCallbackForClient(
                    previous,
                    OpenIapError.ServiceDisconnected(
                        "Billing client was replaced during purchase"
                    ),
                )
                previous.endConnection()
            }

            val startResult = synchronized(connectionLifecycleLock) {
                if (
                    connectionAttempt !== attempt ||
                    connectionGeneration != attempt.generation ||
                    billingClient !== client
                ) {
                    null
                } else {
                    runCatching {
                        startBillingConnection(client, object : BillingClientStateListener {
                    override fun onBillingSetupFinished(result: BillingResult) =
                        handleBillingSetupFinished(attempt, client, result)

                    override fun onBillingServiceDisconnected() =
                        handleBillingServiceDisconnected(
                            client = client,
                            ownsAttempt = { connectionAttempt === attempt },
                            onSetupPending = { finishConnectionAttempt(attempt, client, false) },
                        )
                        })
                    }
                }
            }
            if (startResult == null) {
                client.endConnection()
                attempt.completion.complete(false)
                return@withContext false
            }
            startResult.onFailure { error ->
                OpenIapLog.warn("Horizon startConnection failed: ${error.message}", TAG)
                finishConnectionAttempt(attempt, client, false)
            }
            awaitBillingSetup(attempt, client)
        }
    }

    /** Waits for Horizon's setup answer; a timeout settles the attempt as failed. */
    internal suspend fun awaitBillingSetup(
        attempt: ConnectionAttempt,
        client: BillingClient,
        timeoutMs: Long = 15_000,
    ): Boolean {
        val connected = try {
            withTimeoutOrNull(timeoutMs) { attempt.completion.await() }
        } catch (e: CancellationException) {
            // Callers that joined this attempt still wait for it, so the module takes over the timeout.
            scope.launch { runCatching { awaitBillingSetup(attempt, client, timeoutMs) } }
            throw e
        }
        if (connected == null) finishConnectionAttempt(attempt, client, false)
        return connected ?: false
    }

    override val endConnection: MutationEndConnectionHandler = {
        withContext(Dispatchers.IO) {
            runCatching {
                val end = synchronized(connectionLifecycleLock) {
                    connectionGeneration += 1
                    val activeClient = replaceBillingClientLocked(null)
                    val pendingAttempt = connectionAttempt
                    val activePurchase = pendingPurchase
                    connectionAttempt = null
                    clearPurchaseStateLocked()
                    ConnectionEnd(
                        client = activeClient,
                        initAttempt = pendingAttempt,
                        pendingPurchase = activePurchase,
                        operationFailures = activeOperations.invalidate {
                            OpenIapError.ServiceDisconnected("Billing connection ended")
                        },
                    )
                }
                end.operationFailures.forEach { it() }
                end.initAttempt?.completion?.complete(false)
                val disconnectError = OpenIapError.ServiceDisconnected(
                    "Billing connection ended while a purchase request was in progress"
                ).withProductId(end.pendingPurchase?.requestedSkus?.singleOrNull())
                if (end.pendingPurchase != null) {
                    emitPurchaseError(disconnectError)
                    end.pendingPurchase.callback(Result.failure(disconnectError))
                }
                end.client?.endConnection()
                true
            }.getOrElse { false }
        }
    }

    private fun finishConnectionAttempt(
        attempt: ConnectionAttempt,
        expectedClient: BillingClient?,
        connected: Boolean,
        setupError: OpenIapError? = null,
    ) {
        val (ownsAttempt, clientToClose, operationFailures) = synchronized(connectionLifecycleLock) {
            val currentClient = billingClient
            val owns = connectionAttempt === attempt &&
                connectionGeneration == attempt.generation &&
                (expectedClient == null || billingClient === expectedClient)
            val shouldClose = connectionGeneration != attempt.generation ||
                (expectedClient != null && billingClient !== expectedClient)
            if (owns) {
                connectionAttempt = null
                if (!connected) {
                    replaceBillingClientLocked(null)
                }
            }
            val close = connectionClientToClose(
                ownsAttempt = owns,
                connected = connected,
                currentClient = currentClient,
                expectedClient = expectedClient,
                expectedClientIsStale = shouldClose,
            )
            val failedClient = when {
                owns && !connected -> currentClient
                close != null -> close
                else -> null
            }
            val failures = failedClient?.let { client ->
                activeOperations.invalidate(client) {
                    OpenIapError.ServiceDisconnected("Billing connection failed")
                }
            }.orEmpty()
            // Completed under the lock, so no later non-owner finish can answer first.
            // A setup failure rejects initConnection, and every caller that joined it, with its code.
            if (owns) {
                if (setupError != null) attempt.completion.completeExceptionally(setupError)
                else attempt.completion.complete(connected)
            }
            Triple(owns, close, failures)
        }
        operationFailures.forEach { it() }
        clientToClose?.let { closingClient ->
            failPurchaseCallbackForClient(
                closingClient,
                OpenIapError.ServiceDisconnected(
                    "Billing connection failed during purchase"
                ),
            )
            closingClient.endConnection()
        }
        // Not the owner: the attempt was superseded, or its owner already completed it.
        if (!ownsAttempt) attempt.completion.complete(false)
    }

    override val fetchProducts: QueryFetchProductsHandler = { params ->
        withContext(Dispatchers.IO) {
            val client = billingClient ?: throw OpenIapError.NotPrepared
            if (!client.isReady()) throw OpenIapError.NotPrepared
            if (params.skus.isEmpty()) throw OpenIapError.EmptySkuList

            val queryType = params.type ?: ProductQueryType.InApp
            when (queryType) {
                ProductQueryType.InApp -> FetchProductsResultProducts(
                    queryProductDetailsHorizon(
                        client,
                        productManager,
                        activeOperations,
                        params.skus,
                        BillingClient.ProductType.INAPP,
                    ).map { it.toInAppProduct() }
                )
                ProductQueryType.Subs -> FetchProductsResultSubscriptions(
                    queryProductDetailsHorizon(
                        client,
                        productManager,
                        activeOperations,
                        params.skus,
                        BillingClient.ProductType.SUBS,
                    ).map { it.toSubscriptionProduct() }
                )
                ProductQueryType.All -> {
                    val results = collectAllProductQueryResults(
                        queryInApp = {
                            queryProductDetailsHorizon(
                                client,
                                productManager,
                                activeOperations,
                                params.skus,
                                BillingClient.ProductType.INAPP,
                            )
                        },
                        querySubscriptions = {
                            queryProductDetailsHorizon(
                                client,
                                productManager,
                                activeOperations,
                                params.skus,
                                BillingClient.ProductType.SUBS,
                            )
                        },
                    )
                    val combined = buildList<ProductOrSubscription> {
                        addAll(results.inApp.orEmpty().map {
                            ProductOrSubscription.ProductItem(it.toInAppProduct())
                        })
                        addAll(results.subscriptions.orEmpty().map {
                            ProductOrSubscription.ProductSubscriptionItem(
                                it.toSubscriptionProduct()
                            )
                        })
                    }
                    FetchProductsResultAll(combined)
                }
            }
        }
    }

    override val getAvailablePurchases: QueryGetAvailablePurchasesHandler = { _ ->
        withContext(Dispatchers.IO) {
            val client = billingClient ?: throw OpenIapError.NotPrepared
            val purchases = restorePurchasesHorizon(client, activeOperations)
            OpenIapLog.info("Retrieved ${purchases.size} authoritative Horizon purchases", TAG)
            purchases
        }
    }

    /**
     * Get available items by product type (Play-compatible API for Horizon)
     * Used by react-native-iap when type filter is specified
     */
    override suspend fun getAvailableItems(type: ProductQueryType): List<Purchase> = withContext(Dispatchers.IO) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        when (type) {
            ProductQueryType.All -> restorePurchasesHorizon(client, activeOperations)
            ProductQueryType.Subs -> queryPurchasesHorizon(client, activeOperations, BillingClient.ProductType.SUBS)
            ProductQueryType.InApp -> queryPurchasesHorizon(client, activeOperations, BillingClient.ProductType.INAPP)
        }
    }

    override val getActiveSubscriptions: QueryGetActiveSubscriptionsHandler = { subscriptionIds ->
        withContext(Dispatchers.IO) {
            OpenIapLog.info("=== HORIZON getActiveSubscriptions ===", TAG)
            OpenIapLog.info("Requested subscriptionIds: $subscriptionIds", TAG)

            val client = billingClient ?: throw OpenIapError.NotPrepared
            val allPurchases = queryPurchasesHorizon(
                client,
                activeOperations,
                BillingClient.ProductType.SUBS,
            )
            OpenIapLog.info("Total SUBS purchases from query: ${allPurchases.size}", TAG)

            val androidPurchases = allPurchases.filterIsInstance<PurchaseAndroid>()
            OpenIapLog.info("PurchaseAndroid instances: ${androidPurchases.size}", TAG)

            val ids = subscriptionIds.orEmpty()
            val filtered = androidPurchases
                .filter { it.purchaseState == PurchaseState.Purchased }
                .filter { purchase ->
                    matchesRequestedProductIds(
                        primaryProductId = purchase.productId,
                        productIds = purchase.ids.orEmpty(),
                        requestedProductIds = ids,
                    )
                }

            OpenIapLog.info("Filtered subscriptions count: ${filtered.size}", TAG)

            val subscriptionProductIds = filtered.flatMap { it.horizonBaseSkus() }.distinct()
            val freshDetailsById = if (subscriptionProductIds.isEmpty()) {
                emptyMap()
            } else {
                try {
                    queryProductDetailsHorizon(
                        client,
                        productManager,
                        activeOperations,
                        subscriptionProductIds,
                        BillingClient.ProductType.SUBS,
                    ).associateBy { it.productId }
                } catch (error: CancellationException) {
                    throw error
                } catch (error: OpenIapError.ServiceDisconnected) {
                    throw error
                } catch (error: Exception) {
                    OpenIapLog.warn(
                        "Failed to refresh subscription ProductDetails: ${error.message}",
                        TAG,
                    )
                    emptyMap()
                }
            }

            val activeSubscriptions = filtered.map { purchase ->
                val basePlanId = uniqueHorizonBasePlanId(
                    purchase.horizonBaseSkus().flatMap { productId ->
                        freshDetailsById[productId]
                            ?.subscriptionOfferDetails
                            .orEmpty()
                            .map { it.basePlanId }
                    }
                )

                if (basePlanId != null && purchase.currentPlanId == null) {
                    purchase.copy(currentPlanId = basePlanId).toActiveSubscription()
                } else {
                    purchase.toActiveSubscription()
                }
            }

            activeSubscriptions.forEachIndexed { index, sub ->
                OpenIapLog.info(
                    "  [$index] productId=${sub.productId} " +
                    "basePlanId=${sub.basePlanIdAndroid} " +
                    "isActive=${sub.isActive} " +
                    "autoRenewing=${sub.autoRenewingAndroid}",
                    TAG
                )
            }

            OpenIapLog.info("=== END getActiveSubscriptions ===", TAG)
            activeSubscriptions
        }
    }

    override val hasActiveSubscriptions: QueryHasActiveSubscriptionsHandler = { subscriptionIds ->
        getActiveSubscriptions(subscriptionIds).isNotEmpty()
    }

    override val requestPurchase: MutationRequestPurchaseHandler = { props ->
        val purchases = withContext(Dispatchers.IO) {
            // A purchase in flight refuses this request before its own errors can reach listeners.
            if (synchronized(connectionLifecycleLock) { pendingPurchase != null }) {
                val refusal = OpenIapError.PurchaseInProgress()
                emitPurchaseError(refusal)
                throw refusal
            }
            val androidArgs = try {
                props.toAndroidPurchaseArgs()
            } catch (error: IllegalArgumentException) {
                emitPurchaseError(OpenIapError.DeveloperError(error.message))
                return@withContext emptyList()
            }
            OpenIapLog.info("=== REQUEST PURCHASE: ${androidArgs.skus} ===", TAG)

            val activity = currentActivityRef?.get() ?: fallbackActivity

            if (activity == null) {
                val err = OpenIapError.MissingCurrentActivity
                emitPurchaseError(err)
                return@withContext emptyList()
            }

            val client = billingClient
            if (client == null || !client.isReady()) {
                val err = OpenIapError.NotPrepared
                emitPurchaseError(err)
                return@withContext emptyList()
            }

            horizonPurchaseSkuCountError(androidArgs.skus)?.let { error ->
                emitPurchaseError(error)
                return@withContext emptyList()
            }

            if (!isSubscriptionReplacementTargetCountValid(
                    targetSkuCount = androidArgs.skus.size,
                    hasProductLevelReplacementParams =
                        androidArgs.subscriptionProductReplacementParams != null,
                )
            ) {
                val err = OpenIapError.DeveloperError(
                    "subscriptionProductReplacementParams requires exactly one target SKU"
                )
                emitPurchaseError(err)
                return@withContext emptyList()
            }

            if (androidArgs.subscriptionProductReplacementParams != null) {
                val err = OpenIapError.FeatureNotSupported(
                    "subscriptionProductReplacementParams is only supported by Google Play"
                )
                emitPurchaseError(err)
                return@withContext emptyList()
            }

            horizonUnsupportedPurchaseError(
                offerToken = androidArgs.offerToken,
                originalExternalTransactionId = androidArgs.originalExternalTransactionId,
                hasDeveloperBillingOption = androidArgs.developerBillingOption != null,
            )?.let { error ->
                emitPurchaseError(error)
                return@withContext emptyList()
            }

            if (hasInvalidHorizonSubscriptionOffer(
                    requestedSkus = androidArgs.skus,
                    offers = androidArgs.subscriptionOffers.orEmpty(),
                )
            ) {
                val error = OpenIapError.SkuOfferMismatchFailure()
                emitPurchaseError(error)
                return@withContext emptyList()
            }

            val desiredType = if (androidArgs.type == ProductQueryType.Subs) BillingClient.ProductType.SUBS else BillingClient.ProductType.INAPP
            // Only a purchase token Horizon does not already report can complete this request.
            val tokensBeforeLaunch = try {
                queryPurchasesHorizon(client, activeOperations, desiredType)
                    .mapNotNullTo(mutableSetOf()) { it.purchaseToken }
            } catch (error: OpenIapError) {
                emitPurchaseError(error)
                return@withContext emptyList()
            }

            suspendCancellableCoroutine<List<Purchase>> { continuation ->
                var callbackRef: ((Result<List<Purchase>>) -> Unit)? = null
                val resumer = continuation.resumeGuard {
                    callbackRef?.let(::clearPurchaseCallback)
                }
                val callback: (Result<List<Purchase>>) -> Unit = { result ->
                    result.fold(resumer::resume, resumer::resumeWithException)
                }
                callbackRef = callback
                val requestedSkus = androidArgs.skus.toSet()
                val installError = installPurchaseCallback(
                    expectedClient = client,
                    requestedSkus = requestedSkus,
                    requestedType = androidArgs.type,
                    tokensBeforeLaunch = tokensBeforeLaunch,
                    callback = callback,
                )
                if (installError != null) {
                    OpenIapLog.warn("requestPurchase rejected: ${installError.message}", TAG)
                    emitPurchaseError(installError)
                    resumer.resumeWithException(installError)
                    return@suspendCancellableCoroutine
                }
                if (!continuation.isActive) {
                    clearPurchaseCallback(callback)
                    return@suspendCancellableCoroutine
                }

                fun buildAndLaunch(details: List<HorizonProductDetails>) {
                    if (!continuation.isActive || !ownsPurchaseCallback(client, callback)) {
                        return
                    }
                    val paramsList = mutableListOf<BillingFlowParams.ProductDetailsParams>()
                    val requestedOffersBySku = mutableMapOf<String, MutableList<String>>()
                    val selectedBasePlanIds = mutableMapOf<String, String>()

                    if (androidArgs.type == ProductQueryType.Subs) {
                        androidArgs.subscriptionOffers.orEmpty().forEach { offer ->
                            if (offer.offerToken.isNotEmpty()) {
                                OpenIapLog.debug("Adding offer token for SKU ${offer.sku}", TAG)
                                val queue = requestedOffersBySku.getOrPut(offer.sku) { mutableListOf() }
                                queue.add(offer.offerToken)
                            }
                        }
                    }

                    for (productDetails in details) {
                        val builder = BillingFlowParams.ProductDetailsParams.newBuilder()
                            .setProductDetails(productDetails)

                        if (androidArgs.type == ProductQueryType.Subs) {
                            val availableOffers = productDetails.subscriptionOfferDetails?.map {
                                it.basePlanId
                            } ?: emptyList()
                            OpenIapLog.debug("Available offer base plans for ${productDetails.productId}: $availableOffers", TAG)

                            val availableOffersByToken = productDetails.subscriptionOfferDetails
                                .orEmpty()
                                .associateBy { it.offerToken }
                            val availableTokens = availableOffersByToken.keys
                            val fromQueue = requestedOffersBySku[productDetails.productId]?.let { queue ->
                                if (queue.isNotEmpty()) queue.removeAt(0) else null
                            }
                            // The first offer when the request names none, as on Play.
                            val resolved = fromQueue ?: availableTokens.firstOrNull(String::isNotBlank)

                            OpenIapLog.debug(
                                "Resolved offer token for ${productDetails.productId}: present=${!resolved.isNullOrEmpty()}",
                                TAG,
                            )

                            if (resolved.isNullOrEmpty() || !availableTokens.contains(resolved)) {
                                OpenIapLog.warn("Invalid offer token for ${productDetails.productId}", TAG)
                                finishPurchaseCallback(
                                    client,
                                    callback,
                                    OpenIapError.SkuOfferMismatchFailure(),
                                )
                                return
                            }

                            builder.setOfferToken(resolved)
                            availableOffersByToken[resolved]?.basePlanId
                                ?.takeIf(String::isNotBlank)
                                ?.let { selectedBasePlanIds[productDetails.productId] = it }
                        }

                        paramsList += builder.build()
                    }

                    val flowBuilder = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(paramsList)
                        .setIsOfferPersonalized(androidArgs.isOfferPersonalized == true)

                    androidArgs.obfuscatedAccountId?.let { flowBuilder.setObfuscatedAccountId(it) }
                    androidArgs.obfuscatedProfileId?.let {
                        OpenIapLog.debug("Setting obfuscatedProfileId", TAG)
                        flowBuilder.setObfuscatedProfileId(it)
                    }

                    if (androidArgs.type == ProductQueryType.Subs && !androidArgs.purchaseToken.isNullOrBlank()) {
                        OpenIapLog.debug("=== Subscription Upgrade Flow ===", TAG)
                        OpenIapLog.debug("  - Old Token: <redacted>", TAG)
                        OpenIapLog.debug("  - Target SKUs: ${androidArgs.skus}", TAG)
                        OpenIapLog.debug("  - Product Details Count: ${paramsList.size}", TAG)
                        paramsList.forEachIndexed { idx, params ->
                            OpenIapLog.debug("  - Product[$idx]: SKU=${details[idx].productId}, offerToken=...", TAG)
                        }

                        val updateParamsBuilder = BillingFlowParams.SubscriptionUpdateParams.newBuilder()
                            .setOldPurchaseToken(requireNotNull(androidArgs.purchaseToken))

                        updateParamsBuilder.setSubscriptionReplacementMode(
                            BillingFlowParams.SubscriptionUpdateParams.ReplacementMode.CHARGE_FULL_PRICE
                        )
                        OpenIapLog.debug("  - Replacement mode: CHARGE_FULL_PRICE", TAG)

                        val updateParams = updateParamsBuilder.build()
                        flowBuilder.setSubscriptionUpdateParams(updateParams)
                        OpenIapLog.debug("=== Subscription Update Params Set ===", TAG)
                    }

                    val billingFlowParams = flowBuilder.build()

                    // Run on UI thread as required by Android Billing API
                    activity.runOnUiThread {
                        if (!continuation.isActive || !ownsPurchaseCallback(client, callback)) {
                            return@runOnUiThread
                        }
                        val launchStartedAtMillis = System.currentTimeMillis().toDouble()
                        val launchAttempt = launchPurchaseFlowIfOwned(
                            client,
                            callback,
                            launchStartedAtMillis,
                            selectedBasePlanIds,
                        ) {
                            client.launchBillingFlow(activity, billingFlowParams)
                        } ?: return@runOnUiThread
                        val result = launchAttempt.getOrElse { error ->
                            finishPurchaseCallback(
                                client,
                                callback,
                                OpenIapError.PurchaseFailed(
                                    error.message ?: "Failed to launch billing flow"
                                ),
                            )
                            return@runOnUiThread
                        }
                        OpenIapLog.debug("launchBillingFlow result: ${result.responseCode} - ${result.debugMessage}", TAG)

                        when (result.responseCode) {
                            BillingClient.BillingResponseCode.OK -> {
                                if (!ownsPurchaseCallback(client, callback)) return@runOnUiThread
                                OpenIapLog.info(
                                    "launchBillingFlow started; polling purchases while awaiting the callback",
                                    TAG,
                                )
                                scope.launch {
                                    val matched = pollHorizonPurchases(
                                        initialDelayMillis = PURCHASE_QUERY_INITIAL_DELAY_MS,
                                        intervalMillis = PURCHASE_QUERY_INTERVAL_MS,
                                        maxAttempts = PURCHASE_QUERY_MAX_ATTEMPTS,
                                        ownsRequest = { ownsPurchaseCallback(client, callback) },
                                        query = {
                                            queryPurchasesHorizon(client, activeOperations, desiredType)
                                        },
                                        matches = { purchase ->
                                            isPurchaseForPendingRequest(
                                                productIds = purchase.horizonBaseSkus(),
                                                purchaseToken = purchase.purchaseToken,
                                                requestedSkus = requestedSkus,
                                                tokensBeforeLaunch = tokensBeforeLaunch,
                                            )
                                        },
                                        onQueryFailure = { error ->
                                            OpenIapLog.warn(
                                                "Horizon purchase polling failed: ${error.message}",
                                                TAG,
                                            )
                                        },
                                    ) ?: return@launch

                                    if (matched.isEmpty()) {
                                        val timeoutError = OpenIapError.ServiceTimeout(
                                            "Meta Horizon purchase did not complete within the polling window"
                                        ).withProductId(androidArgs.skus.singleOrNull())
                                        finishPurchaseCallback(client, callback, timeoutError)
                                    } else if (
                                        completePurchaseRequest(
                                            client,
                                            callback,
                                            matched,
                                            selectedBasePlanIds,
                                            // Delivered before means owned: redeliver it as already-owned recovery does,
                                            // since Horizon may never send that callback.
                                            redeliver = matched.any(purchaseDeliveryClaims::hasDelivered),
                                        )
                                    ) {
                                        OpenIapLog.debug("Purchase polling found ${matched.size} purchases", TAG)
                                    }
                                }
                            }
                            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED ->
                                recoverAlreadyOwnedPurchase(
                                    client = client,
                                    callback = callback,
                                    requestedSkus = requestedSkus,
                                    requestedType = androidArgs.type,
                                    selectedBasePlanIds = selectedBasePlanIds,
                                    error = OpenIapError.fromBillingResponseCode(
                                        result.responseCode,
                                        result.debugMessage,
                                    ),
                                )
                            else -> {
                                val err = when (result.responseCode) {
                                    BillingClient.BillingResponseCode.DEVELOPER_ERROR -> {
                                        OpenIapLog.warn("DEVELOPER_ERROR: Invalid arguments. Check if subscriptions are in the same group.", TAG)
                                        OpenIapError.DeveloperError(result.debugMessage)
                                    }
                                    BillingClient.BillingResponseCode.ERROR ->
                                        OpenIapError.PurchaseFailed(result.debugMessage)
                                    else -> OpenIapError.fromBillingResponseCode(
                                        result.responseCode,
                                        result.debugMessage,
                                    )
                                }
                                finishPurchaseCallback(client, callback, err)
                            }
                        }
                    }
                }

                try {
                    val productIdsToQuery = androidArgs.skus.distinct()
                    val productList = productIdsToQuery.map { sku ->
                        QueryProductDetailsParams.Product.newBuilder()
                            .setProductId(sku)
                            .setProductType(desiredType)
                            .build()
                    }
                    val params = QueryProductDetailsParams.newBuilder()
                        .setProductList(productList)
                        .build()

                    val didHandleProductDetails = AtomicBoolean(false)
                    client.queryProductDetailsAsync(params) { billingResult, productDetailsList ->
                        if (!didHandleProductDetails.compareAndSet(false, true)) {
                            return@queryProductDetailsAsync
                        }
                        val list = productDetailsList ?: emptyList()
                        val ownsRequest = synchronized(connectionLifecycleLock) {
                            val owns = billingClient === client &&
                                pendingPurchase?.let {
                                    it.client === client && it.callback === callback
                                } == true
                            if (owns && billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                                productManager.replaceQueryResults(
                                    requestedProductIds = productIdsToQuery,
                                    details = list,
                                    productType = desiredType,
                                )
                            }
                            owns
                        }
                        if (!continuation.isActive || !ownsRequest) {
                            return@queryProductDetailsAsync
                        }

                        if (billingResult.responseCode != BillingClient.BillingResponseCode.OK) {
                            val err = OpenIapError.QueryProduct.withDiagnostics(
                                responseCode = billingResult.responseCode,
                                debugMessage = billingResult.debugMessage,
                                productIds = productIdsToQuery,
                                productType = desiredType,
                                isEmptyProductList = productDetailsList.isNullOrEmpty()
                            )
                            finishPurchaseCallback(client, callback, err)
                            return@queryProductDetailsAsync
                        }

                        val detailsBySku = list.associateBy { it.productId }
                        val ordered = androidArgs.skus.mapNotNull(detailsBySku::get)

                        if (ordered.size != androidArgs.skus.size) {
                            val missingSku = androidArgs.skus.firstOrNull {
                                !detailsBySku.containsKey(it)
                            }
                            val err = OpenIapError.SkuNotFound(missingSku ?: "")
                            finishPurchaseCallback(client, callback, err)
                            return@queryProductDetailsAsync
                        }

                        try {
                            buildAndLaunch(ordered)
                        } catch (error: Error) {
                            throw error
                        } catch (error: Exception) {
                            val purchaseError = (error as? OpenIapError)
                                ?: OpenIapError.DeveloperError(
                                    error.message ?: "Invalid Horizon billing flow parameters"
                                )
                            finishPurchaseCallback(client, callback, purchaseError)
                        }
                    }
                } catch (error: Error) {
                    throw error
                } catch (error: Exception) {
                    val purchaseError = (error as? OpenIapError)
                        ?: OpenIapError.QueryProduct.withDiagnostics(
                            debugMessage = error.message,
                            productIds = androidArgs.skus.distinct(),
                            productType = desiredType,
                        )
                    finishPurchaseCallback(client, callback, purchaseError)
                }
            }
        }

        RequestPurchaseResultPurchases(purchases)
    }

    override val finishTransaction: MutationFinishTransactionHandler = { purchase, isConsumable ->
        if (billingClient?.isReady() != true) throw OpenIapError.NotPrepared
        val token = purchase.purchaseToken?.takeIf { it.isNotBlank() }
            ?: throw OpenIapError.PurchaseFailed("Missing purchase token on purchase")
        settlePurchaseToken(token, isConsumable == true)
    }

    override val acknowledgePurchaseAndroid: MutationAcknowledgePurchaseAndroidHandler = { purchaseToken ->
        consumeOrAcknowledge(purchaseToken, isConsumable = false).isOk("acknowledge")
    }

    override val consumePurchaseAndroid: MutationConsumePurchaseAndroidHandler = { purchaseToken ->
        consumeOrAcknowledge(purchaseToken, isConsumable = true).isOk("consume")
    }

    override suspend fun settlePurchaseToken(purchaseToken: String, isConsumable: Boolean) {
        val result = consumeOrAcknowledge(purchaseToken, isConsumable)
        if (result.responseCode != BillingClient.BillingResponseCode.OK) {
            throw OpenIapError.fromBillingResponseCode(result.responseCode, result.debugMessage)
        }
    }

    private suspend fun consumeOrAcknowledge(
        purchaseToken: String,
        isConsumable: Boolean,
    ): BillingResult = withContext(Dispatchers.IO) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        activeOperations.await(client) { operation ->
            if (isConsumable) {
                val params = ConsumeParams.newBuilder().setPurchaseToken(purchaseToken).build()
                client.consumeAsync(params) { result, _ -> operation.succeed(result) }
            } else {
                val params = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchaseToken).build()
                client.acknowledgePurchase(params) { result -> operation.succeed(result) }
            }
        }
    }

    private fun BillingResult.isOk(operation: String): Boolean =
        (responseCode == BillingClient.BillingResponseCode.OK).also { ok ->
            if (!ok) OpenIapLog.warn("Horizon $operation failed: $debugMessage", TAG)
        }

    override val deepLinkToSubscriptions: MutationDeepLinkToSubscriptionsHandler = { _ ->
        throw OpenIapError.FeatureNotSupported(
            "Meta Horizon Billing does not expose a subscription-management deep link"
        )
    }

    override val restorePurchases: MutationRestorePurchasesHandler = {
        withContext(Dispatchers.IO) {
            OpenIapLog.info("=== HORIZON restorePurchases ===", TAG)
            OpenIapLog.info("Number of purchase update listeners: ${purchaseUpdateListeners.size}", TAG)

            val client = billingClient ?: throw OpenIapError.NotPrepared
            val all = restorePurchasesHorizon(client, activeOperations)
            OpenIapLog.info("Total restored purchases: ${all.size}", TAG)

            all.forEachIndexed { index, purchase ->
                OpenIapLog.info("  Restoring [$index] productId=${purchase.productId}", TAG)
                for (listener in purchaseUpdateListeners) {
                    runCatching {
                        listener.onPurchaseUpdated(purchase)
                        OpenIapLog.debug("  - Listener notified", TAG)
                    }.onFailure { e ->
                        OpenIapLog.error("  - Listener failed", e, TAG)
                    }
                }
            }

            OpenIapLog.info("=== END restorePurchases ===", TAG)
        }
    }

    override val verifyPurchase: MutationVerifyPurchaseHandler = { props ->
        // A Quest purchase is not a Play purchase, so Google cannot verify it.
        if (props.horizon == null) {
            throw OpenIapError.DeveloperError(
                "Horizon verifyPurchase requires horizon options (sku, userId, accessToken)"
            )
        }
        val horizonAppId = appId ?: throw OpenIapError.DeveloperError(
            "Horizon verifyPurchase requires the $HORIZON_APP_ID_META_DATA manifest meta-data"
        )
        val horizonResult = verifyPurchaseWithHorizon(props, horizonAppId, TAG)
        if (!horizonResult.isValid) {
            throw OpenIapError.InvalidPurchaseVerification
        }
        horizonResult
    }

    override val verifyPurchaseWithProvider: MutationVerifyPurchaseWithProviderHandler = { props ->
        if (props.provider != PurchaseVerificationProvider.Iapkit) {
            throw OpenIapError.FeatureNotSupported()
        }
        val options = withDefaultHorizonSandbox(
            props.iapkit ?: throw OpenIapError.DeveloperError(
                "Missing IAPKit verification parameters"
            ),
            isDebuggableApp(context.applicationInfo),
        )
        val horizonOptions = options.horizon
        val resolvedOptions = if (horizonOptions != null && horizonOptions.userId.isNullOrBlank()) {
            try {
                withResolvedHorizonUserId(options, Users().getLoggedInUser().id)
            } catch (error: CancellationException) {
                throw error
            } catch (_: Exception) {
                throw OpenIapError.PurchaseVerificationFailed(
                    "Unable to resolve the logged-in Horizon user"
                )
            }
        } else {
            options
        }
        VerifyPurchaseWithProviderResult(
            iapkit = verifyPurchaseWithIapkit(resolvedOptions, TAG),
            provider = props.provider
        )
    }

    private val purchaseError: SubscriptionPurchaseErrorHandler = {
        onPurchaseError(this::addPurchaseErrorListener, this::removePurchaseErrorListener)
    }

    private val purchaseUpdated: SubscriptionPurchaseUpdatedHandler = {
        onPurchaseUpdated(this::addPurchaseUpdateListener, this::removePurchaseUpdateListener)
    }

    private val subscriptionBillingIssue: SubscriptionSubscriptionBillingIssueHandler = {
        // Horizon Billing Compatibility SDK lacks a suspended-subscription signal
        // (see OpenIapSubscriptionBillingIssueListener docs), so report it as unsupported
        // rather than suspending forever.
        throw OpenIapError.FeatureNotSupported()
    }

    private val userChoiceBillingAndroid: SubscriptionUserChoiceBillingAndroidHandler = {
        throw OpenIapError.FeatureNotSupported(
            "Horizon Billing does not support User Choice Billing events",
        )
    }

    private val developerProvidedBillingAndroid: SubscriptionDeveloperProvidedBillingAndroidHandler = {
        throw OpenIapError.FeatureNotSupported(
            "Horizon Billing does not support Developer Provided Billing events",
        )
    }

    override val verifyAppOwnership: QueryVerifyAppOwnershipHandler = { _ ->
        AppOwnershipVerificationResult(reason = AppOwnershipVerificationReason.Unsupported, status = AppOwnershipStatus.Unknown, storeId = StoreIds.Horizon)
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
            val activity = currentActivityRef?.get() ?: fallbackActivity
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
        isBillingProgramAvailableAndroid = { program ->
            isBillingProgramAvailable(program)
        },
        launchExternalLinkAndroid = { params ->
            val activity = currentActivityRef?.get() ?: fallbackActivity
                ?: throw OpenIapError.MissingCurrentActivity
            launchExternalLink(activity, params)
        },
        // Meta Horizon has no redemption surface and needs no Activity.
        openRedeemOfferCode = { null },
        requestPurchase = requestPurchase,
        restorePurchases = restorePurchases,
        showAlternativeBillingOnlyInformationDialogAndroid = {
            throw OpenIapError.FeatureNotSupported("Alternative Billing Only requires Google Play")
        },
        showBillingProgramInformationDialogAndroid = { params ->
            val activity = currentActivityRef?.get() ?: fallbackActivity
                ?: throw OpenIapError.MissingCurrentActivity
            showBillingProgramInformationDialog(activity, params)
        },
        showInAppMessagesAndroid = { params ->
            val activity = currentActivityRef?.get() ?: fallbackActivity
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

    private fun emitPurchaseError(error: OpenIapError) {
        for (registeredListener in purchaseErrorListeners) {
            runCatching { registeredListener.onPurchaseError(error) }
        }
    }

    override suspend fun getStorefront(): String = withContext(Dispatchers.IO) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        if (!client.isReady()) throw OpenIapError.NotPrepared
        try {
            activeOperations.await(client) { operation ->
                client.getBillingConfigAsync(
                    GetBillingConfigParams.newBuilder().build()
                ) { result, config ->
                    if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                        operation.fail(
                            OpenIapError.fromBillingResponseCode(
                                result.responseCode,
                                result.debugMessage,
                            )
                        )
                        return@getBillingConfigAsync
                    }
                    try {
                        operation.succeed(requireAuthoritativeStorefrontCountry(config?.countryCode))
                    } catch (error: OpenIapError) {
                        operation.fail(error)
                    }
                }
            }
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            val mapped = error as? OpenIapError
                ?: OpenIapError.ServiceUnavailable(error.message)
            OpenIapLog.warn("Horizon getStorefront failed: ${mapped.message}", TAG)
            throw mapped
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

    internal fun onPurchasesUpdated(
        expectedClient: BillingClient,
        sourceGeneration: Long,
        result: BillingResult,
        purchases: List<HorizonPurchase>?,
    ) {
        val owner = listenerOwner(expectedClient, sourceGeneration)
        var ownedPendingRequest: PendingPurchaseSnapshot? = null
        val ownsCallback = owner.claim {
            ownedPendingRequest = pendingPurchase
            true
        } == true
        if (!ownsCallback) return
        val pendingRequest = ownedPendingRequest
        try {
            OpenIapLog.info("=== HORIZON onPurchasesUpdated ===", TAG)
            OpenIapLog.info("Response code: ${result.responseCode}", TAG)
            OpenIapLog.info("Purchases count: ${purchases?.size ?: 0}", TAG)

            purchases?.forEachIndexed { index, purchase ->
                OpenIapLog.info(
                    "[HorizonPurchase $index] productIds=${purchase.products} " +
                        "orderIdPresent=${!purchase.orderId.isNullOrBlank()} " +
                        "acknowledged=${purchase.isAcknowledged()} autoRenew=${purchase.isAutoRenewing()}",
                    TAG
                )
            }

            if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                // DEFERRED replacement returns null purchases; the change applies at the next renewal.
                if (purchases != null) {
                    OpenIapLog.info("Processing ${purchases.size} successful purchases", TAG)

                    val correlatedPurchases = purchases.map { purchase ->
                        val productIds = purchase.products.map(::horizonBaseSku)
                        val correlatedRequest = pendingRequest?.takeIf { request ->
                            request.launchStartedAtMillis != null &&
                                isPurchaseForPendingRequest(
                                    productIds = productIds,
                                    purchaseToken = purchase.purchaseToken,
                                    requestedSkus = request.requestedSkus,
                                    tokensBeforeLaunch = request.tokensBeforeLaunch,
                                ) &&
                                // Already delivered in any state: an earlier purchase, not this request's.
                                !purchaseDeliveryClaims.hasDelivered(purchase.toPurchase())
                        }
                        val cachedSubscriptionProductIds = productIds.filterTo(mutableSetOf()) {
                            productManager.get(it, BillingClient.ProductType.SUBS) != null
                        }
                        val cachedInAppProductIds = productIds.filterTo(mutableSetOf()) {
                            productManager.get(it, BillingClient.ProductType.INAPP) != null
                        }
                        val type = resolveHorizonProductType(
                            productIds = productIds,
                            pendingRequestSkus = correlatedRequest?.requestedSkus.orEmpty(),
                            pendingRequestType = correlatedRequest?.requestedType,
                            cachedSubscriptionProductIds = cachedSubscriptionProductIds,
                            cachedInAppProductIds = cachedInAppProductIds,
                        )
                        val selectedBasePlanId = uniqueHorizonBasePlanId(
                            productIds.map { correlatedRequest?.selectedBasePlanIds?.get(it) }
                        )
                        val unambiguousCachedBasePlanId = if (type == ProductQueryType.Subs) {
                            uniqueHorizonBasePlanId(
                                productIds.flatMap { productId ->
                                    productManager.get(productId, BillingClient.ProductType.SUBS)
                                        ?.subscriptionOfferDetails
                                        .orEmpty()
                                        .map { it.basePlanId }
                                }
                            )
                        } else {
                            null
                        }
                        val basePlanId = selectedBasePlanId ?: unambiguousCachedBasePlanId
                        OpenIapLog.debug(
                            "Mapping Horizon purchase: type=$type basePlanResolved=${basePlanId != null}",
                            TAG,
                        )
                        purchase.toPurchase(basePlanId) to (correlatedRequest != null)
                    }
                    val mapped = correlatedPurchases.map { (purchase, _) -> purchase }
                    val matched = correlatedPurchases
                        .filter { (_, isForRequest) -> isForRequest }
                        .map { (purchase, _) -> purchase }
                    // Asked for an owned SKU, Meta shows no checkout and answers with the earlier purchase.
                    val ownedAnswer = purchases.filter { purchase ->
                        pendingRequest?.launchStartedAtMillis != null &&
                            purchase.purchaseToken in pendingRequest.tokensBeforeLaunch &&
                            purchase.products.any { horizonBaseSku(it) in pendingRequest.requestedSkus }
                    }
                    val ownedAnswerWasDelivered =
                        ownedAnswer.any { purchaseDeliveryClaims.hasDelivered(it.toPurchase()) }
                    // Take the callback before notifying listeners, so a listener that
                    // starts another purchase cannot race the resolution. If the take fails
                    // (completed or cleared by polling/disconnect), still deliver the store's
                    // purchases; purchaseDeliveryClaims below dedupes what polling delivered.
                    val completedCallback = if (matched.isNotEmpty() && pendingRequest != null) {
                        takePurchaseCallback(pendingRequest.callback, expectedClient)
                    } else {
                        null
                    }

                    OpenIapLog.info(
                        "Mapped ${mapped.size} purchases, " +
                            "notifying ${purchaseUpdateListeners.size} listeners",
                        TAG,
                    )

                    val delivered = owner.deliver {
                        mapped.forEach { converted ->
                            if (!purchaseDeliveryClaims.claim(converted)) {
                                OpenIapLog.debug(
                                    "Skipping duplicate store callback already delivered by polling",
                                    TAG,
                                )
                                return@forEach
                            }
                            OpenIapLog.debug(
                                "Notifying ${purchaseUpdateListeners.size} listeners about " +
                                    "purchase: productId=${converted.productId}",
                                TAG,
                            )
                            for (listener in purchaseUpdateListeners) {
                                runCatching {
                                    listener.onPurchaseUpdated(converted)
                                    OpenIapLog.debug("Listener notified successfully", TAG)
                                }.onFailure { e ->
                                    OpenIapLog.error("Listener notification failed", e, TAG)
                                }
                            }
                        }
                    }
                    if (!delivered) {
                        OpenIapLog.warn(
                            "Ignoring purchase update from an inactive BillingClient connection",
                            TAG,
                        )
                    }

                    if (completedCallback != null) {
                        completedCallback(Result.success(matched))
                    } else if (ownedAnswer.isNotEmpty() && pendingRequest != null) {
                        // A late callback for a purchase the app has since consumed leaves the request waiting.
                        recoverAlreadyOwnedPurchase(
                            client = expectedClient,
                            callback = pendingRequest.callback,
                            requestedSkus = pendingRequest.requestedSkus,
                            requestedType = pendingRequest.requestedType,
                            selectedBasePlanIds = emptyMap(),
                            error = null,
                            redeliver = ownedAnswerWasDelivered,
                        )
                    } else if (matched.isNotEmpty() && pendingRequest != null) {
                        OpenIapLog.warn(
                            "Purchase request completed elsewhere; delivered purchase update to listeners only",
                            TAG,
                        )
                    } else if (mapped.isNotEmpty() && pendingRequest != null) {
                        OpenIapLog.warn(
                            "Ignoring unrelated purchase update while another purchase is pending",
                            TAG,
                        )
                    }
                } else {
                    // Purchases is null - likely DEFERRED mode
                    OpenIapLog.debug("Purchase successful but purchases list is null (DEFERRED mode)", TAG)
                    if (pendingRequest?.launchStartedAtMillis != null) {
                        consumePurchaseCallback(
                            pendingRequest.callback,
                            Result.success(emptyList()),
                            expectedClient,
                        )
                    }
                }
            } else if (
                result.responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED &&
                pendingRequest?.launchStartedAtMillis != null
            ) {
                // Horizon's launchBillingFlow reports an owned SKU here, not as its return value.
                recoverAlreadyOwnedPurchase(
                    client = expectedClient,
                    callback = pendingRequest.callback,
                    requestedSkus = pendingRequest.requestedSkus,
                    requestedType = pendingRequest.requestedType,
                    selectedBasePlanIds = pendingRequest.selectedBasePlanIds,
                    error = OpenIapError.fromBillingResponseCode(
                        result.responseCode,
                        result.debugMessage,
                    ),
                )
            } else {
                OpenIapLog.warn("Purchase failed or cancelled: code=${result.responseCode}", TAG)
                val completedCallback = pendingRequest
                    ?.takeIf { it.launchStartedAtMillis != null }
                    ?.let { takePurchaseCallback(it.callback, expectedClient) }
                if (completedCallback != null) {
                    val error = OpenIapError.fromBillingResponseCode(
                        result.responseCode,
                        result.debugMessage,
                    ).withProductId(pendingRequest.requestedSkus.singleOrNull())
                    emitPurchaseError(error)
                    completedCallback(Result.success(emptyList()))
                } else {
                    OpenIapLog.debug("Ignoring non-OK callback without an active purchase owner", TAG)
                }
            }
            OpenIapLog.info("=== END onPurchasesUpdated ===", TAG)
        } catch (error: Exception) {
            OpenIapLog.error("Exception in onPurchasesUpdated", error, TAG)
            if (pendingRequest?.launchStartedAtMillis != null) {
                val purchaseError = (error as? OpenIapError)
                    ?: OpenIapError.PurchaseFailed(
                        error.message ?: "Failed to process the Horizon purchase update"
                    )
                purchaseError.withProductId(pendingRequest.requestedSkus.singleOrNull())
                finishPurchaseCallback(expectedClient, pendingRequest.callback, purchaseError)
            }
        }
    }

    /**
     * Build BillingClient. The Horizon SDK needs an Activity to initialize OVRPlatform with
     * returnComponent; initConnection rejects a missing Activity before this runs.
     *
     * @param activity Activity required by the Horizon Billing Compatibility SDK
     */
    private fun buildBillingClient(
        activity: Activity,
        listener: PurchasesUpdatedListener,
    ): BillingClient {
        OpenIapLog.debug("Building BillingClient with Activity", TAG)

        val pendingPurchasesParams = com.meta.horizon.billingclient.api.PendingPurchasesParams.newBuilder()
            .enableOneTimeProducts()
            .build()

        val builder = BillingClient
            .newBuilder(activity)
            .setListener(listener)
            .enablePendingPurchases(pendingPurchasesParams)

        // Set app ID if available from manifest
        appId?.let { id ->
            if (id.isNotEmpty()) {
                builder.setAppId(id)
                OpenIapLog.debug("Horizon App ID set: $id", TAG)
            }
        }

        return builder.build()
    }

    override fun addUserChoiceBillingListener(listener: OpenIapUserChoiceBillingListener) {
        // No-op: User Choice Billing is a Google Play feature, not supported on Meta Horizon
        OpenIapLog.warn("addUserChoiceBillingListener is not supported on Meta Horizon (no-op)", TAG)
    }

    override fun removeUserChoiceBillingListener(listener: OpenIapUserChoiceBillingListener) {
        // No-op: User Choice Billing is a Google Play feature, not supported on Meta Horizon
        OpenIapLog.warn("removeUserChoiceBillingListener is not supported on Meta Horizon (no-op)", TAG)
    }

    override fun addDeveloperProvidedBillingListener(listener: OpenIapDeveloperProvidedBillingListener) {
        // No-op: developer-provided billing programs are Google Play-only.
        OpenIapLog.warn("addDeveloperProvidedBillingListener is not supported on Meta Horizon (no-op)", TAG)
    }

    override fun removeDeveloperProvidedBillingListener(listener: OpenIapDeveloperProvidedBillingListener) {
        // No-op: developer-provided billing programs are Google Play-only.
        OpenIapLog.warn("removeDeveloperProvidedBillingListener is not supported on Meta Horizon (no-op)", TAG)
    }

    override fun addSubscriptionBillingIssueListener(listener: dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener) {
        // No-op: Purchase.isSuspended needs Play Billing 8.1+; the Horizon SDK targets Play Billing 7.0.
        OpenIapLog.warn("addSubscriptionBillingIssueListener is not supported on Meta Horizon (no-op); requires Play Billing 8.1+", TAG)
    }

    override fun removeSubscriptionBillingIssueListener(listener: dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener) {
        // No-op: see addSubscriptionBillingIssueListener
        OpenIapLog.warn("removeSubscriptionBillingIssueListener is not supported on Meta Horizon (no-op)", TAG)
    }

    override fun addConnectionStateListener(listener: dev.hyo.openiap.listener.OpenIapConnectionStateListener) {
        connectionStateListeners.add(listener)
    }

    override fun removeConnectionStateListener(listener: dev.hyo.openiap.listener.OpenIapConnectionStateListener) {
        connectionStateListeners.remove(listener)
    }

    // Google Play billing programs are not supported on Horizon.
    override fun enableBillingProgram(program: BillingProgramAndroid) {
        OpenIapLog.warn("enableBillingProgram is not supported on Meta Horizon (no-op)", TAG)
    }

    override suspend fun isBillingProgramAvailable(program: BillingProgramAndroid): BillingProgramAvailabilityResultAndroid {
        // No-op: Billing Programs is a Google Play 8.2.0+ feature, not supported on Meta Horizon
        OpenIapLog.warn("isBillingProgramAvailable is not supported on Meta Horizon (no-op)", TAG)
        return BillingProgramAvailabilityResultAndroid(
            billingProgram = program,
            isAvailable = false
        )
    }

    override suspend fun createBillingProgramReportingDetails(
        program: BillingProgramAndroid,
        developerBillingType: DeveloperBillingTypeAndroid?
    ): BillingProgramReportingDetailsAndroid {
        OpenIapLog.warn("createBillingProgramReportingDetails is not supported on Meta Horizon", TAG)
        throw OpenIapError.FeatureNotSupported(
            "Meta Horizon does not support Google Play Billing Program reporting details"
        )
    }

    override suspend fun launchExternalLink(activity: Activity, params: LaunchExternalLinkParamsAndroid): Boolean {
        // No-op: Billing Programs is a Google Play 8.2.0+ feature, not supported on Meta Horizon
        OpenIapLog.warn("launchExternalLink is not supported on Meta Horizon (no-op)", TAG)
        return false
    }

    override suspend fun openRedeemOfferCode(activity: Activity): Boolean {
        // No-op: offer-code redemption is a Google Play feature, not supported on Meta Horizon
        OpenIapLog.warn("openRedeemOfferCode is not supported on Meta Horizon (no-op)", TAG)
        return false
    }

    override suspend fun getBillingChoiceInfo(params: GetBillingChoiceInfoParamsAndroid): BillingChoiceInfoAndroid {
        OpenIapLog.warn("getBillingChoiceInfo is not supported on Meta Horizon", TAG)
        throw OpenIapError.FeatureNotSupported("Meta Horizon does not support Google Play Billing Choice")
    }

    override suspend fun showBillingProgramInformationDialog(
        activity: Activity,
        params: BillingProgramInformationDialogParamsAndroid
    ): BillingResultAndroid {
        OpenIapLog.warn("showBillingProgramInformationDialog is not supported on Meta Horizon", TAG)
        throw OpenIapError.FeatureNotSupported("Meta Horizon does not support Google Play Billing Choice")
    }

    override suspend fun showInAppMessages(
        activity: Activity,
        params: InAppMessageParamsAndroid?
    ): InAppMessageResultAndroid {
        OpenIapLog.warn("showInAppMessages is not supported on Meta Horizon", TAG)
        throw OpenIapError.FeatureNotSupported("Meta Horizon does not support Google Play billing in-app messages")
    }
}
