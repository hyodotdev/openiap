package dev.hyo.openiap

import android.app.Activity
import dev.hyo.openiap.utils.verifyAppOwnershipPlay
import dev.hyo.openiap.utils.collectPlayIntegrityToken
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingConfig
import com.android.billingclient.api.BillingConfigResponseListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingProgramAvailabilityDetails
import com.android.billingclient.api.BillingProgramReportingDetailsParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ConsumeParams
import com.android.billingclient.api.GetBillingChoiceInfoParams
import com.android.billingclient.api.GetBillingConfigParams
import com.android.billingclient.api.InAppMessageParams
import com.android.billingclient.api.InAppMessageResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase as BillingPurchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryProductDetailsResult
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import dev.hyo.openiap.helpers.PLAY_REDEEM_OFFER_CODE_URL
import dev.hyo.openiap.helpers.ActiveStoreConnection
import dev.hyo.openiap.helpers.ActiveStoreListenerOwner
import dev.hyo.openiap.helpers.ActiveStoreOperationRegistry
import dev.hyo.openiap.helpers.ProductManager
import dev.hyo.openiap.helpers.ProductQueryResult
import dev.hyo.openiap.MutationAcknowledgePurchaseAndroidHandler
import dev.hyo.openiap.MutationConsumePurchaseAndroidHandler
import dev.hyo.openiap.MutationDeepLinkToSubscriptionsHandler
import dev.hyo.openiap.MutationEndConnectionHandler
import dev.hyo.openiap.MutationFinishTransactionHandler
import dev.hyo.openiap.MutationInitConnectionHandler
import dev.hyo.openiap.MutationRequestPurchaseHandler
import dev.hyo.openiap.MutationRestorePurchasesHandler
import dev.hyo.openiap.MutationVerifyPurchaseHandler
import dev.hyo.openiap.MutationVerifyPurchaseWithProviderHandler
import dev.hyo.openiap.MutationHandlers
import dev.hyo.openiap.PurchaseVerificationProvider
import dev.hyo.openiap.QueryHandlers
import dev.hyo.openiap.SubscriptionHandlers
import dev.hyo.openiap.QueryFetchProductsHandler
import dev.hyo.openiap.QueryGetActiveSubscriptionsHandler
import dev.hyo.openiap.QueryGetAvailablePurchasesHandler
import dev.hyo.openiap.QueryHasActiveSubscriptionsHandler
import dev.hyo.openiap.RequestPurchaseResultPurchases
import dev.hyo.openiap.SubscriptionPurchaseErrorHandler
import dev.hyo.openiap.SubscriptionPurchaseUpdatedHandler
import dev.hyo.openiap.SubscriptionSubscriptionBillingIssueHandler
import dev.hyo.openiap.VerifyPurchaseProps
import dev.hyo.openiap.helpers.AndroidPurchaseArgs
import dev.hyo.openiap.helpers.SubscriptionBasePlanOffer
import dev.hyo.openiap.helpers.onDeveloperProvidedBilling
import dev.hyo.openiap.helpers.onPurchaseError
import dev.hyo.openiap.helpers.onPurchaseUpdated
import dev.hyo.openiap.helpers.onSubscriptionBillingIssue
import dev.hyo.openiap.helpers.onUserChoiceBilling
import dev.hyo.openiap.helpers.requireAuthoritativeStorefrontCountry
import dev.hyo.openiap.helpers.queryAlreadyOwnedPurchases
import dev.hyo.openiap.helpers.querySubscriptionTokens
import dev.hyo.openiap.helpers.queryProductDetails
import dev.hyo.openiap.helpers.queryProductDetailsWithStatus
import dev.hyo.openiap.helpers.queryPurchases
import dev.hyo.openiap.helpers.PendingRequestMatch
import dev.hyo.openiap.helpers.matchPendingRequest
import dev.hyo.openiap.helpers.claimPendingPurchaseIfOwned
import dev.hyo.openiap.helpers.collectAllProductQueryResults
import dev.hyo.openiap.helpers.PurchaseDeliveryClaims
import dev.hyo.openiap.helpers.PurchaseTokenSettler
import dev.hyo.openiap.helpers.isSubscriptionReplacementTargetCountValid
import dev.hyo.openiap.helpers.isConnectionAttemptCurrent
import dev.hyo.openiap.helpers.connectionClientToClose
import dev.hyo.openiap.helpers.subscriptionUpdateSourceCount
import dev.hyo.openiap.helpers.transitionStoreConnection
import dev.hyo.openiap.helpers.resolveBasePlanIdForOfferToken
import dev.hyo.openiap.helpers.resolveBillingProgramsForConnection
import dev.hyo.openiap.helpers.resumeGuard
import dev.hyo.openiap.helpers.restorePurchases as restorePurchasesHelper
import dev.hyo.openiap.helpers.toAndroidPurchaseArgs
import dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener
import dev.hyo.openiap.utils.BillingConverters.toInAppProduct
import dev.hyo.openiap.utils.BillingConverters.toPurchase
import dev.hyo.openiap.utils.BillingConverters.toSubscriptionProduct
import dev.hyo.openiap.utils.BillingConverters.productStatusFromUnfetchedStatus
import dev.hyo.openiap.utils.BillingConverters.unavailableInAppProduct
import dev.hyo.openiap.utils.BillingConverters.unavailableSubscriptionProduct
import dev.hyo.openiap.utils.fromBillingState
import dev.hyo.openiap.utils.toActiveSubscription
import dev.hyo.openiap.utils.toOpenIapBillingResult
import dev.hyo.openiap.utils.toOpenIapSubResponseCode
import dev.hyo.openiap.utils.verifyPurchaseWithGooglePlay
import dev.hyo.openiap.utils.verifyPurchaseWithIapkit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.lang.ref.WeakReference
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

internal fun hasInvalidPlaySubscriptionOffers(
    requestedSkus: Collection<String>,
    offers: Collection<AndroidSubscriptionOfferInput>,
): Boolean {
    if (offers.isEmpty()) return false
    val requested = requestedSkus.toSet()
    val offered = offers.mapTo(mutableSetOf()) { it.sku }
    return offers.any { it.offerToken.isBlank() || it.sku !in requested } ||
        !offered.containsAll(requested)
}

internal fun isValidPlaySubscriptionOfferToken(
    token: String?,
    availableTokens: Collection<String>,
): Boolean = !token.isNullOrEmpty() && token in availableTokens

internal fun areValidPlaySubscriptionOfferTokens(
    tokens: Collection<String>,
    availableTokens: Collection<String>,
): Boolean = tokens.isNotEmpty() && tokens.all { it in availableTokens }

internal fun commitPlayConnectionConfiguration(
    connected: Boolean,
    pendingPrograms: MutableSet<BillingProgramAndroid>,
    attemptedPendingPrograms: Set<BillingProgramAndroid>,
    requestedMode: BillingClientMode,
): BillingClientMode {
    if (!connected) return BillingClientMode.Standard
    pendingPrograms.removeAll(attemptedPendingPrograms)
    return requestedMode
}

internal enum class BillingClientMode {
    Standard,
    UserChoice,
    AlternativeBillingOnly,
}

internal data class BillingConnectionConfiguration(
    val billingClientMode: BillingClientMode,
    val billingPrograms: Set<BillingProgramAndroid>,
    val billingChoiceScreenType: BillingChoiceScreenTypeAndroid,
)

internal fun playConnectionConfiguration(
    pendingPrograms: Set<BillingProgramAndroid>,
    config: InitConnectionConfig?,
): BillingConnectionConfiguration {
    val programs = resolveBillingProgramsForConnection(
        pendingPrograms,
        config?.enableBillingProgramAndroid,
    )
    val alternativeBillingOnly = BillingProgramAndroid.AlternativeBillingOnly in programs
    if (alternativeBillingOnly && programs.size != 1) {
        throw OpenIapError.DeveloperError("ALTERNATIVE_BILLING_ONLY requires a dedicated connection")
    }
    return BillingConnectionConfiguration(
        billingClientMode = when {
            alternativeBillingOnly -> BillingClientMode.AlternativeBillingOnly
            BillingProgramAndroid.UserChoiceBilling in programs -> BillingClientMode.UserChoice
            else -> BillingClientMode.Standard
        },
        billingPrograms = programs,
        // Play reads the renderer only for Billing Choice.
        billingChoiceScreenType = config?.billingChoiceScreenTypeAndroid
            ?.takeIf { BillingProgramAndroid.BillingChoice in programs }
            ?.takeUnless { it == BillingChoiceScreenTypeAndroid.Unspecified }
            ?: BillingChoiceScreenTypeAndroid.GoogleRendered,
    )
}

/**
 * The configuration a connect asks Play for. Programs queued for the live
 * connection stay; without a config, a reconnect after a service drop keeps
 * the program the app chose last.
 */
internal fun requestedConnectionConfiguration(
    pendingPrograms: Set<BillingProgramAndroid>,
    config: InitConnectionConfig?,
    live: BillingConnectionConfiguration?,
    liveQueuedPrograms: Set<BillingProgramAndroid>,
): BillingConnectionConfiguration = when {
    config != null -> playConnectionConfiguration(pendingPrograms + liveQueuedPrograms, config)
    live != null -> playConnectionConfiguration(
        pendingPrograms + live.billingPrograms,
        InitConnectionConfig(
            billingChoiceScreenTypeAndroid = live.billingChoiceScreenType,
            enableBillingProgramAndroid = null,
        ),
    )
    else -> playConnectionConfiguration(pendingPrograms, null)
}

/**
 * Why a purchase cannot start now, or null. A rebuild for another billing
 * program would replace the client mid-purchase, so none starts during one.
 */
internal fun purchaseAdmissionError(
    clientReady: Boolean,
    purchaseInProgress: Boolean,
    reconnecting: Boolean,
): OpenIapError? = when {
    !clientReady -> OpenIapError.ServiceDisconnected(
        "Billing connection ended before the purchase request could start"
    )
    purchaseInProgress -> OpenIapError.PurchaseInProgress()
    reconnecting -> OpenIapError.ServiceDisconnected(
        "Billing connection is reconnecting; request the purchase again"
    )
    else -> null
}

/**
 * Play's setup failure mapped to its OpenIAP error, such as `billing-unavailable`. `null` when
 * connected, and for DEVELOPER_ERROR: a thrown developer-error means a refused rebuild that kept
 * the live client, so that setup failure stays `false`.
 */
internal fun playSetupError(result: BillingResult): OpenIapError? = when (result.responseCode) {
    BillingClient.BillingResponseCode.OK,
    BillingClient.BillingResponseCode.DEVELOPER_ERROR -> null
    else -> result.toOpenIapError()
}

/** A caller that joined another caller's attempt still needs its own config applied. */
internal fun reconnectsAfterJoin(
    hasConfig: Boolean,
    joined: BillingConnectionConfiguration,
    requested: BillingConnectionConfiguration,
): Boolean = hasConfig && joined != requested

/**
 * A ready client stays unless the caller passed a config that asks Play for
 * something else; `requested` is null when no config was passed.
 */
internal fun keepsLiveConnection(
    ready: Boolean,
    live: BillingConnectionConfiguration?,
    requested: BillingConnectionConfiguration?,
): Boolean = ready && (requested == null || requested == live)

/**
 * Main OpenIapModule implementation for Android
 *
 * @param context Android context
 */
class OpenIapModule(
    private val context: Context,
) : OpenIapProtocol, PurchasesUpdatedListener, PurchaseTokenSettler {

    companion object {
        private const val TAG = "OpenIapModule"
        private const val AMBIGUOUS_PURCHASE_QUERY_MAX_ATTEMPTS = 3
        private const val AMBIGUOUS_PURCHASE_QUERY_RETRY_DELAY_MILLIS = 500L
        private const val SUBSCRIPTION_LOOKUP_TIMEOUT_MILLIS = 5_000L
        private const val PURCHASE_FLOW_TIMEOUT_MILLIS = 15 * 60_000L
    }

    @Volatile
    private var billingClient: BillingClient? = null
    private val connectionLifecycleLock = Any()
    private var connectionGeneration = 0L
    private fun currentStoreConnection() =
        ActiveStoreConnection(billingClient, connectionGeneration)

    private val activeOperations = ActiveStoreOperationRegistry<BillingClient>(connectionLifecycleLock) {
        currentStoreConnection()
    }

    private fun listenerOwner(
        source: () -> BillingClient?,
        generation: Long,
    ) = ActiveStoreListenerOwner(
        connectionLifecycleLock,
        ::currentStoreConnection,
        source,
        generation,
    )

    private fun listenerOwner(client: BillingClient, generation: Long) =
        listenerOwner({ client }, generation)

    private fun listenerOwner(client: BillingClient) = synchronized(connectionLifecycleLock) {
        listenerOwner(client, connectionGeneration)
    }

    private var connectionAttempt: ConnectionAttempt? = null
    @Volatile
    private var activeBillingClientMode = BillingClientMode.Standard
    // The config the app chose last, even if that connect failed. A call without
    // a config reconnects with it; a different config rebuilds the client.
    private var liveConnectionConfiguration: BillingConnectionConfiguration? = null
    private var liveQueuedPrograms: Set<BillingProgramAndroid> = emptySet()

    internal data class ConnectionAttempt(
        val generation: Long,
        val configuration: BillingConnectionConfiguration,
        val pendingPrograms: Set<BillingProgramAndroid>,
        val completion: CompletableDeferred<Boolean> = CompletableDeferred(),
    )

    private data class ConnectionStart(
        val attempt: ConnectionAttempt,
        val isOwner: Boolean,
        val requested: BillingConnectionConfiguration,
    )

    private data class ConnectionEnd(
        val client: BillingClient?,
        val initAttempt: ConnectionAttempt?,
        val pendingPurchase: PendingPurchaseSnapshot?,
        val operationFailures: List<() -> Unit>,
    )
    private var currentActivityRef: WeakReference<Activity>? = null
    private val mainHandler by lazy { Handler(Looper.getMainLooper()) }
    private val productManager = ProductManager()
    private val fallbackActivity: Activity? = if (context is Activity) context else null

    private val purchaseUpdateListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapPurchaseUpdateListener>()
    private val purchaseErrorListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapPurchaseErrorListener>()
    private val userChoiceBillingListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapUserChoiceBillingListener>()
    private val developerProvidedBillingListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapDeveloperProvidedBillingListener>()
    // Thread-safe: listeners can be added/removed on the main thread while
    // notifySuspendedSubscriptions iterates from Dispatchers.IO.
    private val subscriptionBillingIssueListeners =
        java.util.concurrent.CopyOnWriteArraySet<dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener>()
    private val connectionStateListeners =
        java.util.concurrent.CopyOnWriteArraySet<dev.hyo.openiap.listener.OpenIapConnectionStateListener>()
    // Tokens already reported this session. newSetFromMap because
    // ConcurrentHashMap.newKeySet needs API 24.
    private val emittedBillingIssueTokens: MutableSet<String> =
        java.util.Collections.newSetFromMap(java.util.concurrent.ConcurrentHashMap())
    // Deduplicate callbacks across reconnects for this module's lifetime.
    private val handledBillingChoiceTokens = mutableSetOf<String>()
    private val purchaseDeliveryClaims = PurchaseDeliveryClaims()
    // Purchase updates in the order Play sent them: one waiting for the subscription list holds back later ones.
    private val purchaseUpdateQueue = ArrayDeque<PurchaseUpdateSlot>()
    private var drainingPurchaseUpdates = false
    private val purchaseFlowTimeoutToken = Any()

    private fun resetConnectionStateLocked() {
        productManager.clear()
        emittedBillingIssueTokens.clear()
        activeBillingClientMode = BillingClientMode.Standard
    }

    private fun replaceBillingClientLocked(next: BillingClient?): BillingClient? =
        billingClient.also { previous ->
            billingClient = transitionStoreConnection(previous, next, ::resetConnectionStateLocked)
        }

    private data class PendingPurchaseSnapshot(
        val client: BillingClient,
        val generation: Long,
        val callback: (Result<List<Purchase>>) -> Unit,
        val errorEventGate: PurchaseErrorEventGate,
        val requestedSkus: Set<String>,
        val requestedProductType: String?,
        val selectedBasePlanIdsBySku: Map<String, String?> = emptyMap(),
        val launchStartedAtMillis: Double? = null,
        val tokensBeforeLaunch: Set<String> = emptySet(),
        /** The product a deferred plan change replaces; Play keeps the new purchase on it until renewal. */
        val deferredFromSku: String? = null,
    ) {
        /** Products whose new purchase completes this request. */
        val answeringSkus: Set<String> get() = requestedSkus + setOfNotNull(deferredFromSku)
    }
    private var pendingPurchase: PendingPurchaseSnapshot? = null

    private class PurchaseErrorEventGate(
        private val publish: (OpenIapError) -> Unit,
    ) {
        private val published = AtomicBoolean(false)

        fun publishOnce(error: OpenIapError) {
            if (published.compareAndSet(false, true)) {
                publish(error)
            }
        }
    }

    private fun clearPurchaseStateLocked() {
        pendingPurchase = null
        mainHandler.removeCallbacksAndMessages(purchaseFlowTimeoutToken)
    }

    private fun claimPurchaseCallback(
        expectedClient: BillingClient,
        expectedCallback: ((Result<List<Purchase>>) -> Unit)? = null,
        requireLaunched: Boolean = false,
    ): PendingPurchaseSnapshot? = claimPendingPurchaseIfOwned(
        lock = connectionLifecycleLock,
        current = { pendingPurchase },
        owns = { pending ->
            pending.client === expectedClient &&
                (expectedCallback == null || pending.callback === expectedCallback) &&
                (!requireLaunched || pending.launchStartedAtMillis != null)
        },
        clear = ::clearPurchaseStateLocked,
    )

    private fun finishPurchaseCallback(
        expectedClient: BillingClient,
        expectedCallback: (Result<List<Purchase>>) -> Unit,
        result: Result<List<Purchase>>,
        error: OpenIapError? = null,
        requireLaunched: Boolean = false,
    ) {
        val pending = claimPurchaseCallback(
            expectedClient,
            expectedCallback,
            requireLaunched,
        ) ?: return
        error?.withProductId(pending.requestedSkus.singleOrNull())?.let {
            pending.errorEventGate.publishOnce(it)
        }
        pending.callback(result)
    }

    private fun failPurchaseCallbackForClient(
        expectedClient: BillingClient,
        error: OpenIapError,
    ) {
        val pending = claimPurchaseCallback(expectedClient) ?: return
        error.withProductId(pending.requestedSkus.singleOrNull())
        pending.errorEventGate.publishOnce(error)
        pending.callback(Result.failure(error))
    }

    /** Extracted from the BillingClientStateListener so tests can drive a setup answer directly. */
    internal fun handleBillingSetupFinished(
        attempt: ConnectionAttempt,
        client: BillingClient,
        result: BillingResult,
    ) {
        val connected = result.responseCode == BillingClient.BillingResponseCode.OK
        if (!connected) {
            OpenIapLog.warn(
                result.debugMessage.takeIf { it.isNotBlank() } ?: "Billing setup failed",
                TAG,
            )
        }
        finishConnectionAttempt(attempt, client, connected, setupError = playSetupError(result))
    }

    /** Extracted from the BillingClientStateListener so tests can drive a drop directly. */
    internal fun handleBillingServiceDisconnected(
        client: BillingClient,
        ownsAttempt: () -> Boolean = { false },
        onSetupPending: () -> Unit = {},
    ) {
        OpenIapLog.info("Billing service disconnected", TAG)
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
        // The service binding outlives a disconnect, and nothing else can reach this client.
        if (droppedLiveClient) client.endConnection()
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

    private fun installPurchaseCallback(
        expectedClient: BillingClient,
        requestedSkus: Set<String>,
        requestedProductType: String,
        tokensBeforeLaunch: Set<String>,
        deferredFromSku: String?,
        errorEventGate: PurchaseErrorEventGate,
        callback: (Result<List<Purchase>>) -> Unit
    ): OpenIapError? = synchronized(connectionLifecycleLock) {
        purchaseAdmissionError(
            clientReady = billingClient === expectedClient && expectedClient.isReady,
            purchaseInProgress = pendingPurchase != null,
            reconnecting = connectionAttempt != null,
        ) ?: run {
            pendingPurchase = PendingPurchaseSnapshot(
                client = expectedClient,
                generation = connectionGeneration,
                callback = callback,
                errorEventGate = errorEventGate,
                requestedSkus = requestedSkus.toSet(),
                requestedProductType = requestedProductType,
                tokensBeforeLaunch = tokensBeforeLaunch,
                deferredFromSku = deferredFromSku,
            )
            null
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

    private fun clearPurchaseCallback(
        expectedClient: BillingClient,
        callback: (Result<List<Purchase>>) -> Unit,
    ) {
        synchronized(connectionLifecycleLock) {
            // Once launchBillingFlow has accepted the request, keep a tombstone
            // owner even if the caller cancels. Otherwise its late callback can
            // be mistaken for a newer request.
            val state = pendingPurchase
            if (state?.client === expectedClient &&
                state.callback === callback &&
                state.launchStartedAtMillis == null
            ) {
                clearPurchaseStateLocked()
            }
        }
    }

    private fun launchPurchaseFlowIfOwned(
        expectedClient: BillingClient,
        expectedCallback: (Result<List<Purchase>>) -> Unit,
        launchStartedAtMillis: Double,
        selectedBasePlanIdsBySku: Map<String, String?>,
        launch: () -> BillingResult,
    ): Result<BillingResult>? = synchronized(connectionLifecycleLock) {
        val state = pendingPurchase
        if (billingClient !== expectedClient ||
            !expectedClient.isReady ||
            state?.client !== expectedClient ||
            state.callback !== expectedCallback
        ) {
            null
        } else {
            pendingPurchase = state.copy(
                selectedBasePlanIdsBySku = selectedBasePlanIdsBySku.toMap(),
                launchStartedAtMillis = launchStartedAtMillis,
            )
            runCatching(launch)
        }
    }

    private fun billingResultError(message: String): BillingResult =
        BillingResult.newBuilder()
            .setResponseCode(BillingClient.BillingResponseCode.ERROR)
            .setDebugMessage(message)
            .build()

    private fun billingProgramToConstant(program: BillingProgramAndroid): Int = when (program) {
        BillingProgramAndroid.ExternalContentLink -> BillingClient.BillingProgram.EXTERNAL_CONTENT_LINK
        BillingProgramAndroid.ExternalOffer -> BillingClient.BillingProgram.EXTERNAL_OFFER
        BillingProgramAndroid.ExternalPayments -> BillingClient.BillingProgram.EXTERNAL_PAYMENTS
        BillingProgramAndroid.BillingChoice -> BillingClient.BillingProgram.BILLING_CHOICE
        BillingProgramAndroid.UserChoiceBilling ->
            throw OpenIapError.DeveloperError(
                "USER_CHOICE_BILLING is configured directly on BillingClient"
            )
        BillingProgramAndroid.AlternativeBillingOnly ->
            throw OpenIapError.DeveloperError("Use the dedicated Alternative Billing Only flow")
        BillingProgramAndroid.Unspecified ->
            throw OpenIapError.DeveloperError("Cannot use UNSPECIFIED billing program")
    }

    private fun billingChoiceProgramOrDefault(program: BillingProgramAndroid): BillingProgramAndroid =
        if (program == BillingProgramAndroid.Unspecified) {
            BillingProgramAndroid.BillingChoice
        } else {
            program
        }

    private fun billingChoiceImageLayoutConstant(layout: BillingChoiceImageLayoutAndroid): String = when (layout) {
        BillingChoiceImageLayoutAndroid.RectangularFourByOne ->
            GetBillingChoiceInfoParams.ImageLayout.RECTANGULAR_FOUR_BY_ONE
        BillingChoiceImageLayoutAndroid.RectangularThreeByOne ->
            GetBillingChoiceInfoParams.ImageLayout.RECTANGULAR_THREE_BY_ONE
        BillingChoiceImageLayoutAndroid.RectangularTwoByTwo ->
            GetBillingChoiceInfoParams.ImageLayout.RECTANGULAR_TWO_BY_TWO
    }

    private fun developerBillingTypeConstant(
        program: BillingProgramAndroid,
        developerBillingType: DeveloperBillingTypeAndroid?
    ): Int? = when (developerBillingType) {
        DeveloperBillingTypeAndroid.InApp ->
            BillingProgramReportingDetailsParams.DeveloperBillingType.IN_APP
        DeveloperBillingTypeAndroid.ExternalLink ->
            BillingProgramReportingDetailsParams.DeveloperBillingType.EXTERNAL_LINK
        DeveloperBillingTypeAndroid.DeveloperBillingTypeUnspecified, null ->
            if (program == BillingProgramAndroid.BillingChoice) {
                BillingProgramReportingDetailsParams.DeveloperBillingType.IN_APP
            } else {
                null
            }
    }

    private fun billingChoiceScreenTypeFromConstant(value: Int?): BillingChoiceScreenTypeAndroid? = when (value) {
        BillingProgramAvailabilityDetails.BillingChoiceAvailabilityDetails.ChoiceScreenType.UNSPECIFIED ->
            BillingChoiceScreenTypeAndroid.Unspecified
        BillingProgramAvailabilityDetails.BillingChoiceAvailabilityDetails.ChoiceScreenType.DEVELOPER_RENDERED ->
            BillingChoiceScreenTypeAndroid.DeveloperRendered
        BillingProgramAvailabilityDetails.BillingChoiceAvailabilityDetails.ChoiceScreenType.GOOGLE_RENDERED ->
            BillingChoiceScreenTypeAndroid.GoogleRendered
        else -> null
    }

    private fun inAppMessageCategoryToConstant(category: InAppMessageCategoryAndroid): Int = when (category) {
        InAppMessageCategoryAndroid.UnknownInAppMessageCategoryId ->
            InAppMessageParams.InAppMessageCategoryId.UNKNOWN_IN_APP_MESSAGE_CATEGORY_ID
        InAppMessageCategoryAndroid.Transactional ->
            InAppMessageParams.InAppMessageCategoryId.TRANSACTIONAL
    }

    private fun inAppMessageResponseCodeFromConstant(value: Int?): InAppMessageResponseCodeAndroid = when (value) {
        InAppMessageResult.InAppMessageResponseCode.SUBSCRIPTION_STATUS_UPDATED ->
            InAppMessageResponseCodeAndroid.SubscriptionStatusUpdated
        else -> InAppMessageResponseCodeAndroid.NoActionNeeded
    }

    // Billing programs queued via enableBillingProgram (8.2.0+ through Billing Choice 9.1.0+)
    private val pendingBillingPrograms = mutableSetOf<BillingProgramAndroid>()

    override val initConnection: MutationInitConnectionHandler = { config ->
        withContext(Dispatchers.IO) {
            val start = synchronized(connectionLifecycleLock) {
                val attemptedPendingPrograms = pendingBillingPrograms.toSet()
                val configuration = requestedConnectionConfiguration(
                    attemptedPendingPrograms,
                    config,
                    liveConnectionConfiguration,
                    liveQueuedPrograms,
                )
                // A client still in setup is not live yet; join the running attempt.
                val ready = billingClient?.isReady == true && connectionAttempt == null
                if (keepsLiveConnection(
                        ready = ready,
                        live = liveConnectionConfiguration,
                        requested = config?.let { configuration },
                    )
                ) {
                    return@withContext true
                }
                // Rebuilding the client would drop the purchase the user is paying for.
                if (ready && pendingPurchase != null) {
                    throw OpenIapError.DeveloperError(
                        "initConnection cannot change the billing program while a purchase is in progress",
                    )
                }
                connectionAttempt?.let { existing ->
                    return@synchronized ConnectionStart(existing, isOwner = false, configuration)
                }
                val attempt = ConnectionAttempt(
                    connectionGeneration,
                    configuration,
                    attemptedPendingPrograms,
                )
                connectionAttempt = attempt
                ConnectionStart(attempt, isOwner = true, configuration)
            }
            val attempt = start.attempt
            if (!start.isOwner) {
                // The running attempt carries another caller's config; apply this one next,
                // whatever that attempt ended with (join() does not rethrow its setup error).
                if (reconnectsAfterJoin(config != null, attempt.configuration, start.requested)) {
                    withTimeoutOrNull(15_000) { attempt.completion.join() }
                    return@withContext initConnection(config)
                }
                return@withContext withTimeoutOrNull(15_000) {
                    attempt.completion.await()
                } ?: false
            }
            val connectionConfiguration = attempt.configuration

            // A check that throws, such as for a missing Play services version in the manifest, still releases the attempt.
            val playServicesReady = runCatching {
                GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
            }.getOrDefault(false)
            if (!playServicesReady) {
                finishConnectionAttempt(attempt, null, false)
                return@withContext false
            }

            val client = runCatching {
                buildBillingClient(connectionConfiguration, attempt.generation)
            }
                .getOrElse { error ->
                    OpenIapLog.warn("Failed to build BillingClient: ${error.message}", TAG)
                    finishConnectionAttempt(attempt, null, false)
                    return@withContext false
                }
            val (installed, previousClient, replacedOperationFailures) = synchronized(connectionLifecycleLock) {
                if (isConnectionAttemptCurrent(
                        currentGeneration = connectionGeneration,
                        attemptGeneration = attempt.generation,
                        ownsAttempt = connectionAttempt === attempt,
                        ownsClient = true,
                    )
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
            previousClient?.takeIf { it !== client }?.let { replacedClient ->
                failPurchaseCallbackForClient(
                    replacedClient,
                    OpenIapError.ServiceDisconnected(
                        "Billing client was replaced during purchase"
                    ),
                )
                replacedClient.endConnection()
            }

            // Auto reconnection reports a new client ready before setup; only startConnection gets Play's answer.
            startBillingConnection(attempt, client)
        }
    }

    /** Starts the installed client and waits for Play's setup answer. */
    internal suspend fun startBillingConnection(attempt: ConnectionAttempt, client: BillingClient): Boolean {
        val listener = object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) =
                handleBillingSetupFinished(attempt, client, result)

            override fun onBillingServiceDisconnected() =
                handleBillingServiceDisconnected(
                    client = client,
                    ownsAttempt = { connectionAttempt === attempt },
                    onSetupPending = { finishConnectionAttempt(attempt, client, false) },
                )
        }
        val startResult = synchronized(connectionLifecycleLock) {
            if (!isConnectionAttemptCurrent(
                    currentGeneration = connectionGeneration,
                    attemptGeneration = attempt.generation,
                    ownsAttempt = connectionAttempt === attempt,
                    ownsClient = billingClient === client,
                )
            ) {
                null
            } else {
                runCatching { client.startConnection(listener) }
            }
        }
        if (startResult == null) {
            client.endConnection()
            attempt.completion.complete(false)
            return false
        }
        startResult.onFailure { error ->
            OpenIapLog.warn("Billing startConnection failed: ${error.message}", TAG)
            finishConnectionAttempt(attempt, client, false)
        }

        return awaitBillingSetup(attempt, client)
    }

    /** Waits for Play's setup answer; a timeout or a cancelled caller settles the attempt as failed. */
    internal suspend fun awaitBillingSetup(attempt: ConnectionAttempt, client: BillingClient): Boolean {
        val connected = try {
            withTimeoutOrNull(15_000) { attempt.completion.await() }
        } catch (e: CancellationException) {
            finishConnectionAttempt(attempt, client, false)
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
                    val activeAttempt = connectionAttempt
                    connectionAttempt = null
                    liveConnectionConfiguration = null
                    liveQueuedPrograms = emptySet()
                    pendingBillingPrograms.clear()
                    val activePurchase = pendingPurchase
                    clearPurchaseStateLocked()
                    ConnectionEnd(
                        client = activeClient,
                        initAttempt = activeAttempt,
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
                )
                if (end.pendingPurchase != null) {
                    disconnectError.withProductId(end.pendingPurchase.requestedSkus.singleOrNull())
                    end.pendingPurchase.errorEventGate.publishOnce(disconnectError)
                    end.pendingPurchase.callback(Result.failure(disconnectError))
                }
                end.client?.endConnection()
            }.fold(onSuccess = { true }, onFailure = { false })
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
            val owns = isConnectionAttemptCurrent(
                currentGeneration = connectionGeneration,
                attemptGeneration = attempt.generation,
                ownsAttempt = connectionAttempt === attempt,
                ownsClient = expectedClient == null || billingClient === expectedClient,
            )
            if (owns) {
                connectionAttempt = null
                // The program the app chose last, even if this connect failed.
                liveConnectionConfiguration = attempt.configuration
                if (connected) {
                    // Queued programs stay until endConnection, across reconnects.
                    liveQueuedPrograms = liveQueuedPrograms + attempt.pendingPrograms
                }
                if (!connected) replaceBillingClientLocked(null)
                activeBillingClientMode = commitPlayConnectionConfiguration(
                    connected,
                    pendingBillingPrograms,
                    attempt.pendingPrograms,
                    attempt.configuration.billingClientMode,
                )
            }
            val close = connectionClientToClose(
                ownsAttempt = owns,
                connected = connected,
                currentClient = currentClient,
                expectedClient = expectedClient,
                expectedClientIsStale = expectedClient != null &&
                    (connectionGeneration != attempt.generation || billingClient !== expectedClient),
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

    private data class UnfetchedStatus(
        val productType: String,
        val status: ProductStatusAndroid,
    )

    private fun ProductQueryResult.unfetchedStatus(productId: String): UnfetchedStatus? =
        unfetchedProducts.firstOrNull { it.productId == productId }?.let {
            UnfetchedStatus(
                productType = it.productType,
                status = productStatusFromUnfetchedStatus(it.statusCode),
            )
        }

    private fun ProductQueryResult.toInAppProducts(skus: List<String>): List<ProductAndroid> {
        val detailsById = productDetails.associateBy { it.productId }
        return skus.map { productId ->
            detailsById[productId]?.toInAppProduct()
                ?: unavailableInAppProduct(
                    productId,
                    unfetchedStatus(productId)?.status ?: ProductStatusAndroid.Unknown,
                )
        }
    }

    private fun ProductQueryResult.toSubscriptionProducts(
        skus: List<String>,
    ): List<ProductSubscriptionAndroid> {
        val detailsById = productDetails.associateBy { it.productId }
        return skus.map { productId ->
            detailsById[productId]?.toSubscriptionProduct()
                ?: unavailableSubscriptionProduct(
                    productId,
                    unfetchedStatus(productId)?.status ?: ProductStatusAndroid.Unknown,
                )
        }
    }

    private fun unavailableAllProduct(
        productId: String,
        inAppResult: ProductQueryResult?,
        subscriptionsResult: ProductQueryResult?,
    ): ProductOrSubscription {
        val statuses = listOfNotNull(
            inAppResult?.unfetchedStatus(productId),
            subscriptionsResult?.unfetchedStatus(productId),
        )
        val noOffers = statuses.firstOrNull { it.status == ProductStatusAndroid.NoOffersAvailable }
        val selected = noOffers ?: statuses.firstOrNull()
        val status = when {
            noOffers != null -> ProductStatusAndroid.NoOffersAvailable
            inAppResult != null && subscriptionsResult != null &&
                statuses.size == 2 && statuses.all { it.status == ProductStatusAndroid.NotFound } ->
                ProductStatusAndroid.NotFound
            else -> ProductStatusAndroid.Unknown
        }

        return if (selected?.productType == BillingClient.ProductType.SUBS) {
            ProductOrSubscription.ProductSubscriptionItem(
                unavailableSubscriptionProduct(productId, status)
            )
        } else {
            ProductOrSubscription.ProductItem(unavailableInAppProduct(productId, status))
        }
    }

    override val fetchProducts: QueryFetchProductsHandler = { params ->
        withContext(Dispatchers.IO) {
            val client = billingClient ?: throw OpenIapError.NotPrepared
            if (!client.isReady) throw OpenIapError.NotPrepared
            if (params.skus.isEmpty()) throw OpenIapError.EmptySkuList

            val queryType = params.type ?: ProductQueryType.InApp

            when (queryType) {
                ProductQueryType.InApp -> {
                    val result = queryProductDetailsWithStatus(
                        client,
                        productManager,
                        activeOperations,
                        params.skus,
                        BillingClient.ProductType.INAPP,
                    )
                    FetchProductsResultProducts(result.toInAppProducts(params.skus))
                }
                ProductQueryType.Subs -> {
                    val result = queryProductDetailsWithStatus(
                        client,
                        productManager,
                        activeOperations,
                        params.skus,
                        BillingClient.ProductType.SUBS,
                    )
                    FetchProductsResultSubscriptions(result.toSubscriptionProducts(params.skus))
                }
                ProductQueryType.All -> {
                    val results = collectAllProductQueryResults(
                        queryInApp = {
                            queryProductDetailsWithStatus(
                                client,
                                productManager,
                                activeOperations,
                                params.skus,
                                BillingClient.ProductType.INAPP,
                            )
                        },
                        querySubscriptions = {
                            queryProductDetailsWithStatus(
                                client,
                                productManager,
                                activeOperations,
                                params.skus,
                                BillingClient.ProductType.SUBS,
                            )
                        },
                    )
                    val inAppResult = results.inApp
                    val subscriptionsResult = results.subscriptions

                    val inAppById = inAppResult?.productDetails.orEmpty().associateBy { it.productId }
                    val subscriptionsById = subscriptionsResult?.productDetails.orEmpty()
                        .associateBy { it.productId }
                    val orderedItems = params.skus.map { productId ->
                        inAppById[productId]?.let {
                            ProductOrSubscription.ProductItem(it.toInAppProduct())
                        } ?: subscriptionsById[productId]?.let {
                            ProductOrSubscription.ProductSubscriptionItem(it.toSubscriptionProduct())
                        } ?: unavailableAllProduct(productId, inAppResult, subscriptionsResult)
                    }

                    FetchProductsResultAll(orderedItems)
                }
            }
        }
    }
    override val getAvailablePurchases: QueryGetAvailablePurchasesHandler = { options ->
        withContext(Dispatchers.IO) {
            val includeSuspended = options?.includeSuspendedAndroid == true
            // Always query suspended subs so the billing-issue notifier sees them even when the
            // caller asked to hide suspended from the returned list. See:
            // https://developer.android.com/google/play/billing/subscriptions#suspended
            val client = billingClient ?: throw OpenIapError.NotPrepared
            val owner = listenerOwner(client)
            val purchases = restorePurchasesHelper(
                client,
                activeOperations,
                includeSuspended = true,
            )
            notifySuspendedSubscriptions(purchases, owner)
            if (includeSuspended) {
                purchases
            } else {
                purchases.filterNot { (it as? PurchaseAndroid)?.isSuspendedAndroid == true }
            }
        }
    }

    override val getActiveSubscriptions: QueryGetActiveSubscriptionsHandler = { subscriptionIds ->
        withContext(Dispatchers.IO) {
            val client = billingClient ?: throw OpenIapError.NotPrepared
            val androidPurchases = queryPurchases(
                client,
                activeOperations,
                BillingClient.ProductType.SUBS,
            )
                .filterIsInstance<PurchaseAndroid>()
                .filter { it.purchaseState == PurchaseState.Purchased }
            val ids = subscriptionIds.orEmpty()
            val filtered = if (ids.isEmpty()) {
                androidPurchases
            } else {
                androidPurchases.filter { purchase ->
                    (listOf(purchase.productId) + purchase.ids.orEmpty()).any { it in ids }
                }
            }

            // Fill basePlanId from ProductDetails; fetch uncached ones from Play in one batch.
            val productIdsNeedingDetails = filtered
                .map { it.productId }
                .distinct()
                .filter { productManager.get(it, BillingClient.ProductType.SUBS) == null }

            if (productIdsNeedingDetails.isNotEmpty()) {
                try {
                    queryProductDetails(
                        client,
                        productManager,
                        activeOperations,
                        productIdsNeedingDetails,
                        BillingClient.ProductType.SUBS
                    )
                } catch (e: OpenIapError.ServiceDisconnected) {
                    throw e
                } catch (e: Exception) {
                    OpenIapLog.warn("Failed to query ProductDetails for missing products: ${e.message}", TAG)
                }
            }

            filtered.map { purchase ->
                val productDetails = productManager.get(
                    purchase.productId,
                    BillingClient.ProductType.SUBS,
                )
                val offers = productDetails?.subscriptionOfferDetails.orEmpty()
                val basePlanId = resolveBasePlanIdForOfferToken(
                    offers.map { SubscriptionBasePlanOffer(it.offerToken, it.basePlanId) },
                    requestedOfferToken = null,
                )

                if (basePlanId != null && purchase.currentPlanId == null) {
                    purchase.copy(currentPlanId = basePlanId).toActiveSubscription()
                } else {
                    purchase.toActiveSubscription()
                }
            }
        }
    }

    override val hasActiveSubscriptions: QueryHasActiveSubscriptionsHandler = { subscriptionIds ->
        getActiveSubscriptions(subscriptionIds).isNotEmpty()
    }

    /**
     * Check if a billing program is available for this user/device (8.2.0+)
     *
     * @param program The billing program to check, including BILLING_CHOICE on 9.1.0+
     * @return Result containing availability information
     */
    override suspend fun isBillingProgramAvailable(program: BillingProgramAndroid): BillingProgramAvailabilityResultAndroid = withContext(Dispatchers.IO) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        if (!client.isReady) throw OpenIapError.NotPrepared

        if (program == BillingProgramAndroid.AlternativeBillingOnly) {
            requireAlternativeBillingOnlyConnection(client)
            return@withContext activeOperations.await(client) { operation ->
                client.isAlternativeBillingOnlyAvailableAsync { result ->
                    when (result.responseCode) {
                        BillingClient.BillingResponseCode.OK ->
                            operation.succeed(BillingProgramAvailabilityResultAndroid(billingProgram = program, isAvailable = true))
                        BillingClient.BillingResponseCode.FEATURE_NOT_SUPPORTED,
                        BillingClient.BillingResponseCode.BILLING_UNAVAILABLE ->
                            operation.succeed(BillingProgramAvailabilityResultAndroid(billingProgram = program, isAvailable = false))
                        else -> operation.fail(result.toOpenIapError())
                    }
                }
            }
        }

        OpenIapLog.debug("Checking billing program availability for: $program", TAG)

        val billingProgramConstant = billingProgramToConstant(program)

        activeOperations.await(client) { operation ->
            try {
                // Use reflection to call isBillingProgramAvailableAsync (8.2.0+)
                val listenerClass = Class.forName("com.android.billingclient.api.BillingProgramAvailabilityListener")
                val listener = java.lang.reflect.Proxy.newProxyInstance(
                    listenerClass.classLoader,
                    arrayOf(listenerClass)
                ) { _, method, args ->
                    if (method.name == "onBillingProgramAvailabilityResponse") {
                        val result = (args?.get(0) as? BillingResult)
                            ?: billingResultError("Missing Billing Program availability result")
                        OpenIapLog.debug("Billing program availability result: ${result.responseCode} - ${result.debugMessage}", TAG)

                        val isAvailable = when (result.responseCode) {
                            BillingClient.BillingResponseCode.OK -> true
                            BillingClient.BillingResponseCode.FEATURE_NOT_SUPPORTED,
                            // Play's answer for an unenrolled app or ineligible country.
                            BillingClient.BillingResponseCode.BILLING_UNAVAILABLE -> false
                            else -> {
                                operation.fail(result.toOpenIapError())
                                return@newProxyInstance null
                            }
                        }
                        val availabilityDetails = args?.getOrNull(1)
                        val billingChoiceDetails = if (program == BillingProgramAndroid.BillingChoice && isAvailable) {
                            runCatching {
                                availabilityDetails?.javaClass
                                    ?.getMethod("getBillingChoiceAvailabilityDetails")
                                    ?.invoke(availabilityDetails)
                            }.getOrNull()
                        } else {
                            null
                        }
                        val choiceScreenType = runCatching {
                            val value = billingChoiceDetails?.javaClass
                                ?.getMethod("getChoiceScreenType")
                                ?.invoke(billingChoiceDetails) as? Int
                            billingChoiceScreenTypeFromConstant(value)
                        }.getOrNull()
                        val isExternalLinkAvailable = runCatching {
                            billingChoiceDetails?.javaClass
                                ?.getMethod("isExternalLinkAvailable")
                                ?.invoke(billingChoiceDetails) as? Boolean
                        }.getOrNull()
                        operation.succeed(
                            BillingProgramAvailabilityResultAndroid(
                                billingProgram = program,
                                isAvailable = isAvailable,
                                choiceScreenType = choiceScreenType,
                                isExternalLinkAvailable = isExternalLinkAvailable
                            )
                        )
                    }
                    null
                }

                val method = client.javaClass.getMethod(
                    "isBillingProgramAvailableAsync",
                    Int::class.javaPrimitiveType,
                    listenerClass
                )
                method.invoke(client, billingProgramConstant, listener)
            } catch (e: NoSuchMethodException) {
                OpenIapLog.error("isBillingProgramAvailableAsync not found. Requires Billing Library 8.2.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: ClassNotFoundException) {
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: Exception) {
                OpenIapLog.error("Failed to check billing program availability: ${e.message}", e, TAG)
                operation.fail(
                    OpenIapError.PurchaseFailed(e.message ?: e.javaClass.simpleName)
                )
            }
        }
    }

    /**
     * Create reporting details for transactions made outside of Google Play Billing (8.2.0+;
     * External Offer requires 8.2.1+).
     *
     * For External Offer and External Content Link, create fresh details for every session
     * right before redirecting the user; never create or reuse a token after payment completes.
     *
     * @param program The billing program, including BILLING_CHOICE on 9.1.0+
     * @return Reporting details containing the external transaction token
     */
    override suspend fun createBillingProgramReportingDetails(
        program: BillingProgramAndroid,
        developerBillingType: DeveloperBillingTypeAndroid?
    ): BillingProgramReportingDetailsAndroid = withContext(Dispatchers.IO) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        if (!client.isReady) throw OpenIapError.NotPrepared

        if (program == BillingProgramAndroid.AlternativeBillingOnly) {
            if (developerBillingType != null) {
                OpenIapLog.warn("Ignoring developerBillingType for ALTERNATIVE_BILLING_ONLY", TAG)
            }
            requireAlternativeBillingOnlyConnection(client)
            return@withContext activeOperations.await(client) { operation ->
                client.createAlternativeBillingOnlyReportingDetailsAsync { result, details ->
                    val token = details?.externalTransactionToken
                    when {
                        result.responseCode != BillingClient.BillingResponseCode.OK ->
                            operation.fail(result.toOpenIapError())
                        token.isNullOrBlank() ->
                            operation.fail(OpenIapError.PurchaseFailed("Missing alternative billing reporting token"))
                        else -> operation.succeed(BillingProgramReportingDetailsAndroid(program, token))
                    }
                }
            }
        }

        OpenIapLog.debug("Creating billing program reporting details for: $program", TAG)

        val billingProgramConstant = billingProgramToConstant(program)
        val developerBillingTypeConstant = developerBillingTypeConstant(program, developerBillingType)

        activeOperations.await(client) { operation ->
            try {
                val listenerClass = Class.forName("com.android.billingclient.api.BillingProgramReportingDetailsListener")
                val listener = java.lang.reflect.Proxy.newProxyInstance(
                    listenerClass.classLoader,
                    arrayOf(listenerClass)
                ) { _, method, args ->
                    // The callback is not onBillingProgramReportingDetailsResponse.
                    if (method.name == "onCreateBillingProgramReportingDetailsResponse") {
                        val result = args?.get(0) as? BillingResult
                        val details = args?.getOrNull(1)

                        if (result?.responseCode == BillingClient.BillingResponseCode.OK && details != null) {
                            try {
                                val tokenMethod = details.javaClass.getMethod("getExternalTransactionToken")
                                val token = tokenMethod.invoke(details) as? String
                                OpenIapLog.debug("Billing program reporting token created", TAG)

                                if (token != null) {
                                    operation.succeed(
                                        BillingProgramReportingDetailsAndroid(
                                            billingProgram = program,
                                            externalTransactionToken = token
                                        )
                                    )
                                } else {
                                    operation.fail(
                                        OpenIapError.PurchaseFailed("Missing external transaction token")
                                    )
                                }
                            } catch (e: Exception) {
                                OpenIapLog.error("Failed to extract token: ${e.message}", e, TAG)
                                operation.fail(
                                    OpenIapError.PurchaseFailed(e.message ?: e.javaClass.simpleName)
                                )
                            }
                        } else {
                            OpenIapLog.error("Reporting details creation failed: ${result?.debugMessage}", tag = TAG)
                            operation.fail(
                                result?.toOpenIapError()
                                    ?: OpenIapError.UnknownError(
                                        "Missing Billing Program reporting result"
                                    )
                            )
                        }
                    }
                    null
                }

                // BillingProgramReportingDetailsParams was added in 8.2.0.
                // External Offer requires the 8.2.1 bugfix release.
                val paramsClass = Class.forName("com.android.billingclient.api.BillingProgramReportingDetailsParams")
                val paramsBuilderClass = Class.forName("com.android.billingclient.api.BillingProgramReportingDetailsParams\$Builder")

                val newBuilderMethod = paramsClass.getMethod("newBuilder")
                val paramsBuilder = newBuilderMethod.invoke(null)

                val setBillingProgramMethod = paramsBuilderClass.getMethod("setBillingProgram", Int::class.javaPrimitiveType)
                setBillingProgramMethod.invoke(paramsBuilder, billingProgramConstant)

                developerBillingTypeConstant?.let { typeConstant ->
                    try {
                        val setDeveloperBillingTypeMethod = paramsBuilderClass.getMethod(
                            "setDeveloperBillingType",
                            Int::class.javaPrimitiveType
                        )
                        setDeveloperBillingTypeMethod.invoke(paramsBuilder, typeConstant)
                    } catch (e: NoSuchMethodException) {
                        OpenIapLog.error("setDeveloperBillingType not found. Requires Billing Library 9.1.0+", e, TAG)
                        throw OpenIapError.FeatureNotSupported()
                    }
                }

                val buildMethod = paramsBuilderClass.getMethod("build")
                val reportingParams = buildMethod.invoke(paramsBuilder)

                val method = client.javaClass.getMethod(
                    "createBillingProgramReportingDetailsAsync",
                    paramsClass,
                    listenerClass
                )
                method.invoke(client, reportingParams, listener)
            } catch (e: NoSuchMethodException) {
                OpenIapLog.error("createBillingProgramReportingDetailsAsync not found. Requires Billing Library 8.2.0+ (8.2.1+ for External Offer)", e, TAG)
                throw OpenIapError.FeatureNotSupported(
                    "Billing program reporting details require Play Billing 8.2.0+ (8.2.1+ for External Offer)"
                )
            } catch (e: ClassNotFoundException) {
                OpenIapLog.error("BillingProgramReportingDetailsParams not found. Requires Billing Library 8.2.0+ (8.2.1+ for External Offer)", e, TAG)
                throw OpenIapError.FeatureNotSupported(
                    "Billing program reporting details require Play Billing 8.2.0+ (8.2.1+ for External Offer)"
                )
            } catch (e: OpenIapError) {
                throw e
            } catch (e: Exception) {
                OpenIapLog.error("Failed to create billing program reporting details: ${e.message}", e, TAG)
                throw OpenIapError.PurchaseFailed(e.message ?: e.javaClass.simpleName)
            }
        }
    }

    /**
     * Launch an external link for an external offer or app download (8.2.0+).
     * Replaces showExternalOfferInformationDialog.
     *
     * @param activity Current activity context
     * @param params Parameters for the external link
     * @return true if launch was successful, false otherwise
     */
    override suspend fun launchExternalLink(activity: Activity, params: LaunchExternalLinkParamsAndroid): Boolean = withContext(Dispatchers.Main) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        if (!client.isReady) throw OpenIapError.NotPrepared

        OpenIapLog.debug("Launching external link: program=${params.billingProgram}, launchMode=${params.launchMode}, linkType=${params.linkType}", TAG)

        val billingProgramConstant = billingProgramToConstant(params.billingProgram)

        val launchModeConstant = when (params.launchMode) {
            ExternalLinkLaunchModeAndroid.LaunchInExternalBrowserOrApp -> 1
            ExternalLinkLaunchModeAndroid.CallerWillLaunchLink -> 2
            ExternalLinkLaunchModeAndroid.Unspecified -> throw OpenIapError.DeveloperError(
                "Cannot launch with UNSPECIFIED launch mode"
            )
        }

        val linkTypeConstant = when (params.linkType) {
            ExternalLinkTypeAndroid.LinkToDigitalContentOffer -> 1
            ExternalLinkTypeAndroid.LinkToAppDownload -> 2
            ExternalLinkTypeAndroid.Unspecified -> throw OpenIapError.DeveloperError(
                "Cannot launch with UNSPECIFIED link type"
            )
        }

        activeOperations.await(client) { operation ->
            try {
                val paramsClass = Class.forName("com.android.billingclient.api.LaunchExternalLinkParams")
                val builderClass = Class.forName("com.android.billingclient.api.LaunchExternalLinkParams\$Builder")

                val newBuilderMethod = paramsClass.getMethod("newBuilder")
                val builder = newBuilderMethod.invoke(null)

                val setBillingProgramMethod = builderClass.getMethod("setBillingProgram", Int::class.javaPrimitiveType)
                setBillingProgramMethod.invoke(builder, billingProgramConstant)

                val setLaunchModeMethod = builderClass.getMethod("setLaunchMode", Int::class.javaPrimitiveType)
                setLaunchModeMethod.invoke(builder, launchModeConstant)

                val setLinkTypeMethod = builderClass.getMethod("setLinkType", Int::class.javaPrimitiveType)
                setLinkTypeMethod.invoke(builder, linkTypeConstant)

                val setLinkUriMethod = builderClass.getMethod("setLinkUri", android.net.Uri::class.java)
                setLinkUriMethod.invoke(builder, android.net.Uri.parse(params.linkUri))

                params.externalTransactionToken?.takeIf { it.isNotBlank() }?.let { token ->
                    builderClass.getMethod("setExternalTransactionToken", String::class.java)
                        .invoke(builder, token)
                }

                val buildMethod = builderClass.getMethod("build")
                val launchParams = buildMethod.invoke(builder)

                val listenerClass = Class.forName("com.android.billingclient.api.LaunchExternalLinkResponseListener")
                val listener = java.lang.reflect.Proxy.newProxyInstance(
                    listenerClass.classLoader,
                    arrayOf(listenerClass)
                ) { _, method, args ->
                    if (method.name == "onLaunchExternalLinkResponse") {
                        val result = (args?.get(0) as? BillingResult)
                            ?: billingResultError("Missing external link launch result")
                        OpenIapLog.debug("External link launch result: ${result.responseCode} - ${result.debugMessage}", TAG)

                        if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                            operation.succeed(true)
                        } else {
                            operation.fail(result.toOpenIapError())
                        }
                    }
                    null
                }

                val launchMethod = client.javaClass.getMethod(
                    "launchExternalLink",
                    android.app.Activity::class.java,
                    paramsClass,
                    listenerClass
                )
                launchMethod.invoke(client, activity, launchParams, listener)
            } catch (e: NoSuchMethodException) {
                OpenIapLog.error("launchExternalLink not found. Requires Billing Library 8.2.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: ClassNotFoundException) {
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: Exception) {
                OpenIapLog.error("Failed to launch external link: ${e.message}", e, TAG)
                operation.fail(
                    OpenIapError.PurchaseFailed(e.message ?: e.javaClass.simpleName)
                )
            }
        }
    }

    /**
     * Open the Google Play offer/promo code redemption page (https://play.google.com/redeem)
     * so the user can enter a code. A listener can receive the redeemed purchase while the
     * app has an active billing connection; reconcile available purchases when the app
     * resumes. Does not require the billing client to be initialized.
     *
     * @param activity Current activity context
     * @return true when the redemption flow was launched
     */
    override suspend fun openRedeemOfferCode(activity: Activity): Boolean {
        OpenIapLog.debug("Opening Google Play offer code redemption page", TAG)
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(PLAY_REDEEM_OFFER_CODE_URL))
            .apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        return runCatching { activity.startActivity(intent) }
            .onFailure { OpenIapLog.warn("Failed to open offer code redemption page: ${it.message}", TAG) }
            .isSuccess
    }

    /**
     * Fetch Billing Choice display information for developer-rendered choice screens (9.1.0+).
     */
    override suspend fun getBillingChoiceInfo(params: GetBillingChoiceInfoParamsAndroid): BillingChoiceInfoAndroid = withContext(Dispatchers.IO) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        if (!client.isReady) throw OpenIapError.NotPrepared

        val program = billingChoiceProgramOrDefault(params.billingProgram)
        val billingProgramConstant = billingProgramToConstant(program)
        if (program != BillingProgramAndroid.BillingChoice) {
            throw OpenIapError.DeveloperError(
                "getBillingChoiceInfo only supports BILLING_CHOICE"
            )
        }

        activeOperations.await(client) { operation ->
            try {
                val paramsClass = Class.forName("com.android.billingclient.api.GetBillingChoiceInfoParams")
                val builderClass = Class.forName("com.android.billingclient.api.GetBillingChoiceInfoParams\$Builder")

                val builder = paramsClass.getMethod("newBuilder").invoke(null)
                builderClass.getMethod("setBillingProgram", Int::class.javaPrimitiveType)
                    .invoke(builder, billingProgramConstant)
                builderClass.getMethod("setPlayBillingChoiceImageLayout", String::class.java)
                    .invoke(builder, billingChoiceImageLayoutConstant(params.playBillingChoiceImageLayout))
                params.userLocale?.takeIf { it.isNotBlank() }?.let { languageTag ->
                    builderClass.getMethod("setUserLocale", Locale::class.java)
                        .invoke(builder, Locale.forLanguageTag(languageTag))
                }

                val requestParams = builderClass.getMethod("build").invoke(builder)
                val listenerClass = Class.forName("com.android.billingclient.api.BillingChoiceInfoResponseListener")
                val listener = java.lang.reflect.Proxy.newProxyInstance(
                    listenerClass.classLoader,
                    arrayOf(listenerClass)
                ) { _, method, args ->
                    if (method.name == "onBillingChoiceInfoResponse") {
                        val result = args?.get(0) as? BillingResult
                        val choiceInfo = args?.getOrNull(1)
                        if (result?.responseCode == BillingClient.BillingResponseCode.OK && choiceInfo != null) {
                            val imageUrl = choiceInfo.javaClass
                                .getMethod("getPlayBillingChoiceImageUrl")
                                .invoke(choiceInfo) as? String
                            val loyaltyInfo = choiceInfo.javaClass
                                .getMethod("getPlayBillingLoyaltyInfo")
                                .invoke(choiceInfo) as? String

                            if (imageUrl.isNullOrBlank()) {
                                operation.fail(OpenIapError.PurchaseFailed("Missing Play Billing choice image URL"))
                            } else {
                                operation.succeed(
                                    BillingChoiceInfoAndroid(
                                        playBillingChoiceImageUrl = imageUrl,
                                        playBillingLoyaltyInfo = loyaltyInfo
                                    )
                                )
                            }
                        } else {
                            operation.fail(
                                result?.toOpenIapError()
                                    ?: OpenIapError.UnknownError(
                                        "Missing Billing Choice info result"
                                    )
                            )
                        }
                    }
                    null
                }

                client.javaClass.getMethod("getBillingChoiceInfoAsync", paramsClass, listenerClass)
                    .invoke(client, requestParams, listener)
            } catch (e: NoSuchMethodException) {
                OpenIapLog.error("getBillingChoiceInfoAsync not found. Requires Billing Library 9.1.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: ClassNotFoundException) {
                OpenIapLog.error("GetBillingChoiceInfoParams not found. Requires Billing Library 9.1.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: Exception) {
                OpenIapLog.error("Failed to get Billing Choice info: ${e.message}", e, TAG)
                operation.fail(OpenIapError.PurchaseFailed(e.message ?: e.javaClass.simpleName))
            }
        }
    }

    /**
     * Show the mandatory information dialog before a developer-rendered,
     * in-app Billing Choice screen (9.1.0+).
     */
    override suspend fun showBillingProgramInformationDialog(
        activity: Activity,
        params: BillingProgramInformationDialogParamsAndroid
    ): BillingResultAndroid = withContext(Dispatchers.Main) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        if (!client.isReady) throw OpenIapError.NotPrepared

        val program = billingChoiceProgramOrDefault(params.billingProgram)
        val billingProgramConstant = billingProgramToConstant(program)
        if (program != BillingProgramAndroid.BillingChoice) {
            throw OpenIapError.DeveloperError(
                "showBillingProgramInformationDialog only supports BILLING_CHOICE"
            )
        }

        activeOperations.await(client) { operation ->
            try {
                val paramsClass = Class.forName("com.android.billingclient.api.BillingProgramInformationDialogParams")
                val builderClass = Class.forName("com.android.billingclient.api.BillingProgramInformationDialogParams\$Builder")
                val builder = paramsClass.getMethod("newBuilder").invoke(null)

                builderClass.getMethod("setBillingProgram", Int::class.javaPrimitiveType)
                    .invoke(builder, billingProgramConstant)
                builderClass.getMethod("setExternalTransactionToken", String::class.java)
                    .invoke(builder, params.externalTransactionToken)

                val requestParams = builderClass.getMethod("build").invoke(builder)
                val listenerClass = Class.forName("com.android.billingclient.api.BillingProgramInformationDialogListener")
                val listener = java.lang.reflect.Proxy.newProxyInstance(
                    listenerClass.classLoader,
                    arrayOf(listenerClass)
                ) { _, method, args ->
                    if (method.name == "onBillingProgramInformationDialogResponse") {
                        val result = (args?.get(0) as? BillingResult)
                            ?: billingResultError("Missing Billing Program information dialog result")
                        operation.succeed(result.toOpenIapBillingResult())
                    }
                    null
                }

                client.javaClass.getMethod(
                    "showBillingProgramInformationDialog",
                    Activity::class.java,
                    paramsClass,
                    listenerClass
                ).invoke(client, activity, requestParams, listener)
            } catch (e: NoSuchMethodException) {
                OpenIapLog.error("showBillingProgramInformationDialog not found. Requires Billing Library 9.1.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: ClassNotFoundException) {
                OpenIapLog.error("BillingProgramInformationDialogParams not found. Requires Billing Library 9.1.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: Exception) {
                OpenIapLog.error("Failed to show Billing Program information dialog: ${e.message}", e, TAG)
                operation.fail(OpenIapError.PurchaseFailed(e.message ?: e.javaClass.simpleName))
            }
        }
    }

    private fun requireAlternativeBillingOnlyConnection(client: BillingClient) {
        synchronized(connectionLifecycleLock) {
            if (billingClient !== client || connectionAttempt != null || !client.isReady) {
                throw OpenIapError.NotPrepared
            }
            if (activeBillingClientMode != BillingClientMode.AlternativeBillingOnly) {
                throw OpenIapError.DeveloperError("Connect with ALTERNATIVE_BILLING_ONLY first")
            }
        }
    }

    override suspend fun showAlternativeBillingOnlyInformationDialog(activity: Activity): BillingResultAndroid =
        withContext(Dispatchers.Main) {
            val client = billingClient ?: throw OpenIapError.NotPrepared
            requireAlternativeBillingOnlyConnection(client)
            activeOperations.await(client) { operation ->
                val started = client.showAlternativeBillingOnlyInformationDialog(activity) { result ->
                    operation.succeed(result.toOpenIapBillingResult())
                }
                if (started.responseCode != BillingClient.BillingResponseCode.OK) {
                    operation.succeed(started.toOpenIapBillingResult())
                }
            }
        }

    /**
     * Show Play billing in-app messages, such as payment issues or price-change confirmations.
     */
    override suspend fun showInAppMessages(
        activity: Activity,
        params: InAppMessageParamsAndroid?
    ): InAppMessageResultAndroid = withContext(Dispatchers.Main) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        if (!client.isReady) throw OpenIapError.NotPrepared

        activeOperations.await(client) { operation ->
            try {
                val paramsClass = Class.forName("com.android.billingclient.api.InAppMessageParams")
                val builderClass = Class.forName("com.android.billingclient.api.InAppMessageParams\$Builder")
                val builder = paramsClass.getMethod("newBuilder").invoke(null)
                val categories = params?.categories?.takeIf { it.isNotEmpty() }
                    ?: listOf(InAppMessageCategoryAndroid.Transactional)

                for (category in categories) {
                    builderClass.getMethod("addInAppMessageCategoryToShow", Int::class.javaPrimitiveType)
                        .invoke(builder, inAppMessageCategoryToConstant(category))
                }

                val requestParams = builderClass.getMethod("build").invoke(builder)
                val listenerClass = Class.forName("com.android.billingclient.api.InAppMessageResponseListener")
                val listener = java.lang.reflect.Proxy.newProxyInstance(
                    listenerClass.classLoader,
                    arrayOf(listenerClass)
                ) { _, method, args ->
                    if (method.name == "onInAppMessageResponse") {
                        val result = args?.get(0)
                        val responseCode = runCatching {
                            result?.javaClass?.getMethod("getResponseCode")?.invoke(result) as? Int
                        }.getOrNull()
                        val purchaseToken = runCatching {
                            result?.javaClass?.getMethod("getPurchaseToken")?.invoke(result) as? String
                        }.getOrNull()
                        operation.succeed(
                            InAppMessageResultAndroid(
                                responseCode = inAppMessageResponseCodeFromConstant(responseCode),
                                purchaseToken = purchaseToken
                            )
                        )
                    }
                    null
                }

                val submitResult = client.javaClass.getMethod(
                    "showInAppMessages",
                    Activity::class.java,
                    paramsClass,
                    listenerClass
                ).invoke(client, activity, requestParams, listener) as? BillingResult

                if (submitResult != null && submitResult.responseCode != BillingClient.BillingResponseCode.OK) {
                    operation.fail(submitResult.toOpenIapError())
                }
            } catch (e: NoSuchMethodException) {
                OpenIapLog.error("showInAppMessages not found. Requires Billing Library 4.1.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: ClassNotFoundException) {
                OpenIapLog.error("InAppMessageParams not found. Requires Billing Library 4.1.0+", e, TAG)
                operation.fail(OpenIapError.FeatureNotSupported())
            } catch (e: Exception) {
                OpenIapLog.error("Failed to show in-app messages: ${e.message}", e, TAG)
                operation.fail(OpenIapError.PurchaseFailed(e.message ?: e.javaClass.simpleName))
            }
        }
    }

    /**
     * Enable a billing program for the next BillingClient connection (8.2.0+).
     * Call before initConnection.
     *
     * @param program The billing program to enable
     */
    override fun enableBillingProgram(program: BillingProgramAndroid) {
        if (program != BillingProgramAndroid.Unspecified) {
            synchronized(connectionLifecycleLock) {
                pendingBillingPrograms.add(program)
            }
            OpenIapLog.debug("Billing program queued for next connection: $program", TAG)
        }
    }

    override val requestPurchase: MutationRequestPurchaseHandler = { props ->
        val errorEventGate = PurchaseErrorEventGate(::emitPurchaseError)
        val purchases = try { withContext(Dispatchers.IO) {
            // A purchase in flight refuses this request before its own errors can reach listeners.
            if (synchronized(connectionLifecycleLock) { pendingPurchase != null }) {
                throw OpenIapError.PurchaseInProgress()
            }
            val androidArgs = try {
                props.toAndroidPurchaseArgs()
            } catch (error: IllegalArgumentException) {
                throw OpenIapError.DeveloperError(error.message)
            }
            val activity = currentActivityRef?.get() ?: fallbackActivity

            if (activity == null) {
                val err = OpenIapError.MissingCurrentActivity
                errorEventGate.publishOnce(err)
                return@withContext emptyList()
            }

            val client = billingClient
            if (client == null || !client.isReady) {
                val err = OpenIapError.NotPrepared
                errorEventGate.publishOnce(err)
                return@withContext emptyList()
            }

            if (activeBillingClientMode == BillingClientMode.AlternativeBillingOnly) {
                val err = OpenIapError.DeveloperError("requestPurchase is unavailable in ALTERNATIVE_BILLING_ONLY")
                errorEventGate.publishOnce(err)
                return@withContext emptyList()
            }

            if (androidArgs.skus.isEmpty()) {
                val err = OpenIapError.EmptySkuList
                errorEventGate.publishOnce(err)
                return@withContext emptyList()
            }

            if (
                androidArgs.type == ProductQueryType.Subs &&
                hasInvalidPlaySubscriptionOffers(
                    androidArgs.skus,
                    androidArgs.subscriptionOffers.orEmpty(),
                )
            ) {
                val err = OpenIapError.SkuOfferMismatchFailure()
                errorEventGate.publishOnce(err)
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
                errorEventGate.publishOnce(err)
                return@withContext emptyList()
            }

            val updateSourceCount = subscriptionUpdateSourceCount(
                androidArgs.purchaseToken,
                androidArgs.originalExternalTransactionId,
            )
            if (updateSourceCount > 1) {
                val err = OpenIapError.DeveloperError(
                    "purchaseToken and originalExternalTransactionId are mutually exclusive"
                )
                errorEventGate.publishOnce(err)
                return@withContext emptyList()
            }
            if (
                androidArgs.subscriptionProductReplacementParams != null &&
                updateSourceCount != 1
            ) {
                val err = OpenIapError.DeveloperError(
                    "subscriptionProductReplacementParams requires exactly one update source"
                )
                errorEventGate.publishOnce(err)
                return@withContext emptyList()
            }

            val desiredType = if (androidArgs.type == ProductQueryType.Subs) BillingClient.ProductType.SUBS else BillingClient.ProductType.INAPP
            // Only a purchase token Play does not already report can complete this request,
            // including the token of a pending update left over from an earlier launch.
            val tokensBeforeLaunch = try {
                queryPurchases(client, activeOperations, desiredType, includeSuspended = true)
                    .flatMapTo(mutableSetOf()) { purchase ->
                        listOfNotNull(
                            purchase.purchaseToken,
                            (purchase as? PurchaseAndroid)?.pendingPurchaseUpdateAndroid?.purchaseToken,
                        )
                    }
            } catch (error: OpenIapError) {
                errorEventGate.publishOnce(error)
                return@withContext emptyList()
            }

            suspendCancellableCoroutine<List<Purchase>> { continuation ->
                var callbackRef: ((Result<List<Purchase>>) -> Unit)? = null
                val resumer = continuation.resumeGuard {
                    callbackRef?.let { clearPurchaseCallback(client, it) }
                }
                val callback: (Result<List<Purchase>>) -> Unit = { result ->
                    result.fold(resumer::resume, resumer::resumeWithException)
                }
                fun finishWithError(error: OpenIapError, requireLaunched: Boolean = false) {
                    finishPurchaseCallback(
                        client,
                        callback,
                        Result.success(emptyList()),
                        error,
                        requireLaunched,
                    )
                }
                callbackRef = callback
                val installError = installPurchaseCallback(
                    expectedClient = client,
                    requestedSkus = androidArgs.skus.toSet(),
                    requestedProductType = desiredType,
                    tokensBeforeLaunch = tokensBeforeLaunch,
                    deferredFromSku = androidArgs.subscriptionProductReplacementParams
                        ?.takeIf { it.replacementMode == SubscriptionReplacementModeAndroid.Deferred }
                        ?.oldProductId,
                    errorEventGate = errorEventGate,
                    callback = callback,
                )
                if (installError != null) {
                    OpenIapLog.warn("requestPurchase rejected: ${installError.message}", TAG)
                    errorEventGate.publishOnce(installError)
                    resumer.resumeWithException(installError)
                    return@suspendCancellableCoroutine
                }
                if (!continuation.isActive) {
                    clearPurchaseCallback(client, callback)
                    return@suspendCancellableCoroutine
                }

                fun buildAndLaunch(details: List<ProductDetails>) {
                    if (!continuation.isActive || !ownsPurchaseCallback(client, callback)) {
                        return
                    }
                    val paramsList = mutableListOf<BillingFlowParams.ProductDetailsParams>()
                    val requestedOffersBySku = mutableMapOf<String, MutableList<String>>()
                    val selectedBasePlanIdsBySku = mutableMapOf<String, String?>()
                    val selectedSubscriptionOffersBySku =
                        mutableMapOf<String, ProductDetails.SubscriptionOfferDetails>()

                    // One offerToken cannot apply to several one-time SKUs.
                    if (androidArgs.type == ProductQueryType.InApp &&
                        !androidArgs.offerToken.isNullOrEmpty() &&
                        androidArgs.skus.size > 1) {
                        OpenIapLog.warn(
                            "offerToken requires a single SKU. Provided SKUs: ${androidArgs.skus}",
                            TAG
                        )
                        val err = OpenIapError.SkuOfferMismatchFailure()
                        finishWithError(err)
                        return
                    }

                    if (androidArgs.type == ProductQueryType.Subs) {
                        for (offer in androidArgs.subscriptionOffers.orEmpty()) {
                            if (offer.offerToken.isNotEmpty()) {
                                OpenIapLog.debug("Adding offer token for SKU ${offer.sku}", TAG)
                                val queue = requestedOffersBySku.getOrPut(offer.sku) { mutableListOf() }
                                queue.add(offer.offerToken)
                            }
                        }
                    }

                    for ((index, productDetails) in details.withIndex()) {
                        val builder = BillingFlowParams.ProductDetailsParams.newBuilder()
                            .setProductDetails(productDetails)

                        if (androidArgs.type == ProductQueryType.Subs) {
                            val availableOffers = productDetails.subscriptionOfferDetails?.map {
                                it.basePlanId
                            } ?: emptyList()
                            OpenIapLog.debug("Available offer base plans for ${productDetails.productId}: $availableOffers", TAG)

                            val availableTokens = productDetails.subscriptionOfferDetails?.map { it.offerToken } ?: emptyList()
                            val requestedTokens = requestedOffersBySku[productDetails.productId].orEmpty()
                            if (androidArgs.subscriptionOffers?.isNotEmpty() == true &&
                                !areValidPlaySubscriptionOfferTokens(requestedTokens, availableTokens)) {
                                OpenIapLog.warn("Invalid offer token for ${productDetails.productId}", TAG)
                                val err = OpenIapError.SkuOfferMismatchFailure()
                                finishWithError(err)
                                return
                            }
                            val resolved = if (androidArgs.subscriptionOffers.isNullOrEmpty()) {
                                productDetails.subscriptionOfferDetails?.firstOrNull()?.offerToken
                            } else {
                                requestedTokens.firstOrNull()
                            }

                            OpenIapLog.debug(
                                "Resolved offer token for ${productDetails.productId}: present=${!resolved.isNullOrEmpty()}",
                                TAG,
                            )

                            if (!isValidPlaySubscriptionOfferToken(resolved, availableTokens)) {
                                OpenIapLog.warn("Invalid offer token for ${productDetails.productId}", TAG)
                                val err = OpenIapError.SkuOfferMismatchFailure()
                                finishWithError(err)
                                return
                            }
                            val selectedOfferToken = checkNotNull(resolved)
                            val selectedOffer = productDetails.subscriptionOfferDetails
                                ?.firstOrNull { it.offerToken == selectedOfferToken }

                            builder.setOfferToken(selectedOfferToken)
                            selectedBasePlanIdsBySku[productDetails.productId] = selectedOffer?.basePlanId
                            selectedOffer?.let {
                                selectedSubscriptionOffersBySku[productDetails.productId] = it
                            }

                            // Apply per-product subscription replacement params (8.1.0+)
                            androidArgs.subscriptionProductReplacementParams?.let { replacementParams ->
                                builder.setSubscriptionProductReplacementParams(
                                    replacementParams.toBillingSubscriptionProductReplacementParams()
                                )
                            }
                        } else if (androidArgs.type == ProductQueryType.InApp && !androidArgs.offerToken.isNullOrEmpty()) {
                            // Handle one-time purchase discount offers (Android 8.0+)
                            OpenIapLog.debug("Setting offer token for one-time product ${productDetails.productId}", TAG)

                            // The token must be one of oneTimePurchaseOfferDetailsList (Billing Library 8.0+).
                            val oneTimePurchaseOffers = productDetails.oneTimePurchaseOfferDetailsList
                            val availableTokens = oneTimePurchaseOffers?.map { it.offerToken } ?: emptyList()

                            if (availableTokens.isEmpty()) {
                                OpenIapLog.warn("No one-time purchase offers available for ${productDetails.productId}, but offerToken was provided", TAG)
                                val err = OpenIapError.SkuOfferMismatchFailure()
                                finishWithError(err)
                                return
                            }

                            if (!availableTokens.contains(androidArgs.offerToken)) {
                                OpenIapLog.warn("Invalid one-time offer token for ${productDetails.productId}", TAG)
                                val err = OpenIapError.SkuOfferMismatchFailure()
                                finishWithError(err)
                                return
                            }

                            builder.setOfferToken(requireNotNull(androidArgs.offerToken))
                        }

                        paramsList += builder.build()
                    }

                    val flowBuilder = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(paramsList)
                        .setIsOfferPersonalized(androidArgs.isOfferPersonalized == true)

                    androidArgs.obfuscatedAccountId?.let { flowBuilder.setObfuscatedAccountId(it) }
                    androidArgs.obfuscatedProfileId?.let { flowBuilder.setObfuscatedProfileId(it) }

                    val hasSubscriptionUpdateSource =
                        !androidArgs.purchaseToken.isNullOrBlank() ||
                            !androidArgs.originalExternalTransactionId.isNullOrBlank()

                    // Subscription replacements identify the original purchase with either a
                    // Play purchase token or a developer-billing transaction ID.
                    if (androidArgs.type == ProductQueryType.Subs && hasSubscriptionUpdateSource) {
                        OpenIapLog.debug("=== Subscription Upgrade Flow ===", TAG)
                        OpenIapLog.debug("  - Target SKUs: ${androidArgs.skus}", TAG)
                        OpenIapLog.debug("  - Product Details Count: ${paramsList.size}", TAG)
                        for ((index, params) in paramsList.withIndex()) {
                            OpenIapLog.debug("  - Product[$index]: SKU=${details[index].productId}, offerToken=...", TAG)
                        }

                        val updateParamsBuilder = BillingFlowParams.SubscriptionUpdateParams.newBuilder()
                        androidArgs.purchaseToken?.takeIf { it.isNotBlank() }?.let {
                            updateParamsBuilder.setOldPurchaseToken(it)
                        }
                        androidArgs.originalExternalTransactionId?.takeIf { it.isNotBlank() }?.let {
                            updateParamsBuilder.setOriginalExternalTransactionId(it)
                        }

                        // Developer-billed replacements use only the original external
                        // transaction ID unless the caller explicitly supplies a mode.
                        if (!androidArgs.purchaseToken.isNullOrBlank() &&
                            androidArgs.originalExternalTransactionId.isNullOrBlank() &&
                            androidArgs.subscriptionProductReplacementParams == null
                        ) {
                            @Suppress("DEPRECATION")
                            updateParamsBuilder.setSubscriptionReplacementMode(
                                BillingFlowParams.SubscriptionUpdateParams.ReplacementMode.CHARGE_FULL_PRICE
                            )
                            OpenIapLog.debug("  - Final replacement mode: CHARGE_FULL_PRICE", TAG)
                        }

                        val updateParams = updateParamsBuilder.build()
                        flowBuilder.setSubscriptionUpdateParams(updateParams)
                        OpenIapLog.debug("=== Subscription Update Params Set ===", TAG)
                    }

                    // Apply developer billing option for external payments flow (8.3.0+)
                    androidArgs.developerBillingOption?.let { developerBillingOption ->
                        applyDeveloperBillingOption(flowBuilder, developerBillingOption)
                    }

                    val billingFlowParams = flowBuilder.build()

                    // launchBillingFlow must run on the UI thread, and some SDK wrappers
                    // call from a background coroutine. Horizon does the same.
                    activity.runOnUiThread {
                        if (!continuation.isActive) {
                            return@runOnUiThread
                        }
                        val launchStartedAtMillis = System.currentTimeMillis().toDouble()
                        val launchResult = launchPurchaseFlowIfOwned(
                            expectedClient = client,
                            expectedCallback = callback,
                            launchStartedAtMillis = launchStartedAtMillis,
                            selectedBasePlanIdsBySku = selectedBasePlanIdsBySku,
                        ) {
                            client.launchBillingFlow(activity, billingFlowParams)
                        } ?: return@runOnUiThread
                        launchResult.exceptionOrNull()?.let { error ->
                            val purchaseError = OpenIapError.PurchaseFailed(
                                error.message ?: "Failed to launch billing flow"
                            )
                            finishWithError(purchaseError, requireLaunched = true)
                            return@runOnUiThread
                        }
                        val result = launchResult.getOrThrow()
                        OpenIapLog.debug("launchBillingFlow result: ${result.responseCode} - ${result.debugMessage}", TAG)
                        if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                            if (result.responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                                val err = OpenIapError.fromBillingResponseCode(
                                    result.responseCode,
                                    result.debugMessage
                                )
                                OpenIapLog.debug("ITEM_ALREADY_OWNED received; querying owned purchases for ${androidArgs.skus}", TAG)
                                val basePlanIdsBySku = if (desiredType == BillingClient.ProductType.SUBS) {
                                    details.associate { productDetails ->
                                        val requestedOfferToken = androidArgs.subscriptionOffers
                                            ?.find { it.sku == productDetails.productId }
                                            ?.offerToken
                                        val offers = productDetails.subscriptionOfferDetails
                                            .orEmpty()
                                            .map { offer ->
                                                SubscriptionBasePlanOffer(
                                                    offerToken = offer.offerToken,
                                                    basePlanId = offer.basePlanId
                                                )
                                            }
                                        productDetails.productId to resolveBasePlanIdForOfferToken(
                                            offers,
                                            requestedOfferToken
                                        )
                                    }
                                } else {
                                    emptyMap()
                                }
                                val recoveryOwner = listenerOwner(client)
                                queryAlreadyOwnedPurchases(client, desiredType, androidArgs.skus, basePlanIdsBySku) { recovered ->
                                    if (recovered.isNotEmpty()) {
                                        val pending = claimPurchaseCallback(
                                            client,
                                            callback,
                                            requireLaunched = true,
                                        )
                                        OpenIapLog.debug("Recovered ${recovered.size} already-owned purchase(s)", TAG)
                                        val delivered = deliverPurchasesIfActive(
                                            recovered,
                                            recoveryOwner,
                                            redeliver = pending != null,
                                        )
                                        if (pending != null) {
                                            pending.callback(Result.success(recovered))
                                        } else {
                                            OpenIapLog.warn(
                                                "Purchase request completed elsewhere; recovered purchases delivered to active listeners=$delivered",
                                                TAG,
                                            )
                                        }
                                    } else {
                                        OpenIapLog.warn("ITEM_ALREADY_OWNED recovery found no matching owned purchases", TAG)
                                        finishWithError(err, requireLaunched = true)
                                    }
                                }
                                return@runOnUiThread
                            }
                            val err = when (result.responseCode) {
                                BillingClient.BillingResponseCode.DEVELOPER_ERROR -> {
                                    val replacementParams =
                                        androidArgs.subscriptionProductReplacementParams
                                    if (replacementParams == null) {
                                        OpenIapLog.warn(
                                            "DEVELOPER_ERROR: Invalid arguments. Check subscription and offer parameters.",
                                            TAG,
                                        )
                                        OpenIapError.DeveloperError(result.debugMessage)
                                    } else {
                                        val targetProduct = details.single()
                                        val selectedOffer =
                                            selectedSubscriptionOffersBySku[targetProduct.productId]
                                        val diagnostic = subscriptionReplacementDeveloperErrorMessage(
                                            originalDebugMessage = result.debugMessage,
                                            replacementParams = replacementParams,
                                            targetProductId = targetProduct.productId,
                                            targetRecurrenceModes = selectedOffer
                                                ?.pricingPhases
                                                ?.pricingPhaseList
                                                ?.map { it.recurrenceMode }
                                                .orEmpty(),
                                            targetIsInstallment =
                                                selectedOffer?.installmentPlanDetails != null,
                                        )
                                        OpenIapLog.warn("DEVELOPER_ERROR: $diagnostic", TAG)
                                        OpenIapError.DeveloperError(result.debugMessage)
                                            .withMessage(diagnostic)
                                    }
                                }
                                BillingClient.BillingResponseCode.ERROR ->
                                    OpenIapError.PurchaseFailed(result.debugMessage)
                                else -> OpenIapError.fromBillingResponseCode(
                                    result.responseCode,
                                    result.debugMessage,
                                )
                            }
                            finishWithError(err, requireLaunched = true)
                        } else {
                            // A launched request holds the only purchase slot. If Play never
                            // reports a result, recover a new owned purchase or free the slot.
                            mainHandler.postAtTime(
                                Runnable { expirePurchaseFlow(client, callback) },
                                purchaseFlowTimeoutToken,
                                SystemClock.uptimeMillis() + PURCHASE_FLOW_TIMEOUT_MILLIS,
                            )
                        }
                    }
                }

                // Google discourages buying with cached ProductDetails: refresh every SKU
                // right before BillingFlowParams so price and offer eligibility are current.
                val productIdsToQuery = androidArgs.skus.distinct()
                val productList = productIdsToQuery.map { sku ->
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(sku)
                        .setProductType(desiredType)
                        .build()
                }

                val queryParams = QueryProductDetailsParams.newBuilder()
                    .setProductList(productList)
                    .build()

                val didHandleProductDetails = AtomicBoolean(false)
                client.queryProductDetailsAsync(queryParams) { billingResult: BillingResult, result: QueryProductDetailsResult ->
                    if (!didHandleProductDetails.compareAndSet(false, true)) return@queryProductDetailsAsync
                    val productDetailsList = result.productDetailsList
                    val ownsRequest = synchronized(connectionLifecycleLock) {
                        val owns = billingClient === client &&
                            pendingPurchase?.let {
                                it.client === client && it.callback === callback
                            } == true
                        if (owns &&
                            billingResult.responseCode == BillingClient.BillingResponseCode.OK &&
                            !productDetailsList.isNullOrEmpty()
                        ) {
                            productManager.putAll(productDetailsList)
                        }
                        owns
                    }
                    if (!continuation.isActive || !ownsRequest) {
                        return@queryProductDetailsAsync
                    }

                    if (billingResult.responseCode == BillingClient.BillingResponseCode.OK && !productDetailsList.isNullOrEmpty()) {
                        val detailsBySku = productDetailsList.associateBy { it.productId }
                        val ordered = androidArgs.skus.mapNotNull { detailsBySku[it] }
                        if (ordered.size != androidArgs.skus.size) {
                            val missingSku = androidArgs.skus.firstOrNull { !detailsBySku.containsKey(it) }
                            val err = OpenIapError.SkuNotFound(missingSku ?: "")
                            finishWithError(err)
                            return@queryProductDetailsAsync
                        }
                        try {
                            buildAndLaunch(ordered)
                        } catch (error: Throwable) {
                            val purchaseError = (error as? OpenIapError
                                ?: OpenIapError.DeveloperError(
                                    error.message ?: "Invalid billing flow parameters"
                                ))
                            OpenIapLog.error(
                                "Failed to build billing flow: ${error.message}",
                                error,
                                TAG,
                            )
                            finishWithError(purchaseError)
                        }
                    } else {
                        val err = OpenIapError.QueryProduct.withDiagnostics(
                            responseCode = billingResult.responseCode,
                            debugMessage = billingResult.debugMessage,
                            productIds = productIdsToQuery,
                            productType = desiredType,
                            isEmptyProductList = productDetailsList.isNullOrEmpty()
                        )
                        finishWithError(err)
                    }
                }
            }
        } } catch (error: CancellationException) {
            throw error
        } catch (error: OpenIapError) {
            errorEventGate.publishOnce(error)
            throw error
        } catch (error: Exception) {
            val mapped = OpenIapError.PurchaseFailed(
                error.message ?: "Unknown purchase error"
            )
            errorEventGate.publishOnce(mapped)
            throw mapped
        }
        RequestPurchaseResultPurchases(purchases)
    }

    override suspend fun getAvailableItems(type: ProductQueryType): List<Purchase> = withContext(Dispatchers.IO) {
        val client = billingClient ?: throw OpenIapError.NotPrepared
        when (type) {
            ProductQueryType.All -> restorePurchasesHelper(client, activeOperations)
            ProductQueryType.Subs -> queryPurchases(client, activeOperations, BillingClient.ProductType.SUBS)
            ProductQueryType.InApp -> queryPurchases(client, activeOperations, BillingClient.ProductType.INAPP)
        }
    }

    override val finishTransaction: MutationFinishTransactionHandler = { purchase, isConsumable ->
        if (billingClient?.isReady != true) throw OpenIapError.NotPrepared
        val token = purchase.purchaseToken.orEmpty()
        if (token.isBlank()) {
            throw OpenIapError.PurchaseFailed("Missing purchase token on purchase")
        }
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
            if (!ok) OpenIapLog.warn("Failed to $operation purchase: $debugMessage", TAG)
        }

    override val deepLinkToSubscriptions: MutationDeepLinkToSubscriptionsHandler = { options ->
        val pkg = options?.packageNameAndroid ?: context.packageName
        val sku = options?.skuAndroid
        val uri = if (!sku.isNullOrBlank()) {
            Uri.parse("https://play.google.com/store/account/subscriptions?sku=$sku&package=$pkg")
        } else {
            Uri.parse("https://play.google.com/store/account/subscriptions?package=$pkg")
        }
        val intent = Intent(Intent.ACTION_VIEW, uri).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        try {
            context.startActivity(intent)
        } catch (error: RuntimeException) {
            throw OpenIapError.UnknownError("Failed to open the subscription management page: ${error.message}")
        }
    }

    override val restorePurchases: MutationRestorePurchasesHandler = {
        withContext(Dispatchers.IO) {
            val client = billingClient ?: throw OpenIapError.NotPrepared
            restorePurchasesHelper(client, activeOperations)
        }
    }

    override val verifyPurchase: MutationVerifyPurchaseHandler = { props ->
        verifyPurchaseWithGooglePlay(props, TAG)
    }

    override val verifyPurchaseWithProvider: MutationVerifyPurchaseWithProviderHandler = { props ->
        if (props.provider != PurchaseVerificationProvider.Iapkit) {
            throw OpenIapError.FeatureNotSupported()
        }
        val options = props.iapkit ?: throw OpenIapError.DeveloperError(
            "Missing IAPKit verification parameters"
        )
        VerifyPurchaseWithProviderResult(
            iapkit = verifyPurchaseWithIapkit(options, TAG),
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
        onSubscriptionBillingIssue(this::addSubscriptionBillingIssueListener, this::removeSubscriptionBillingIssueListener)
    }

    private val userChoiceBillingAndroid: SubscriptionUserChoiceBillingAndroidHandler = {
        onUserChoiceBilling(this::addUserChoiceBillingListener, this::removeUserChoiceBillingListener)
    }

    private val developerProvidedBillingAndroid: SubscriptionDeveloperProvidedBillingAndroidHandler = {
        onDeveloperProvidedBilling(
            this::addDeveloperProvidedBillingListener,
            this::removeDeveloperProvidedBillingListener,
        )
    }

    override val verifyAppOwnership: QueryVerifyAppOwnershipHandler = { options ->
        verifyAppOwnershipPlay(options) { projectNumber, requestHash ->
            collectPlayIntegrityToken(context, projectNumber, requestHash)
        }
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
        openRedeemOfferCode = {
            val activity = currentActivityRef?.get() ?: fallbackActivity
                ?: throw OpenIapError.MissingCurrentActivity
            if (!openRedeemOfferCode(activity)) {
                throw OpenIapError.UnknownError("Failed to launch the offer code redemption flow")
            }
            null
        },
        requestPurchase = requestPurchase,
        restorePurchases = restorePurchases,
        showBillingProgramInformationDialogAndroid = { params ->
            val activity = currentActivityRef?.get() ?: fallbackActivity
                ?: throw OpenIapError.MissingCurrentActivity
            showBillingProgramInformationDialog(activity, params)
        },
        showAlternativeBillingOnlyInformationDialogAndroid = {
            val activity = currentActivityRef?.get() ?: fallbackActivity
                ?: throw OpenIapError.MissingCurrentActivity
            showAlternativeBillingOnlyInformationDialog(activity)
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
        if (!client.isReady) throw OpenIapError.NotPrepared
        try {
            activeOperations.await(client) { operation ->
                client.getBillingConfigAsync(
                    GetBillingConfigParams.newBuilder().build(),
                    BillingConfigResponseListener { result: BillingResult, config: BillingConfig? ->
                        if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                            operation.fail(result.toOpenIapError())
                            return@BillingConfigResponseListener
                        }
                        try {
                            operation.succeed(requireAuthoritativeStorefrontCountry(config?.countryCode))
                        } catch (error: OpenIapError) {
                            operation.fail(error)
                        }
                    }
                )
            }
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            val mapped = error as? OpenIapError
                ?: OpenIapError.ServiceUnavailable(error.message)
            OpenIapLog.warn("getStorefront failed: ${mapped.message}", TAG)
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

    override fun addUserChoiceBillingListener(listener: OpenIapUserChoiceBillingListener) {
        userChoiceBillingListeners.add(listener)
    }

    override fun removeUserChoiceBillingListener(listener: OpenIapUserChoiceBillingListener) {
        userChoiceBillingListeners.remove(listener)
    }

    override fun addDeveloperProvidedBillingListener(listener: OpenIapDeveloperProvidedBillingListener) {
        developerProvidedBillingListeners.add(listener)
    }

    override fun removeDeveloperProvidedBillingListener(listener: OpenIapDeveloperProvidedBillingListener) {
        developerProvidedBillingListeners.remove(listener)
    }

    override fun addSubscriptionBillingIssueListener(listener: dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener) {
        subscriptionBillingIssueListeners.add(listener)
    }

    override fun removeSubscriptionBillingIssueListener(listener: dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener) {
        subscriptionBillingIssueListeners.remove(listener)
    }

    override fun addConnectionStateListener(listener: dev.hyo.openiap.listener.OpenIapConnectionStateListener) {
        connectionStateListeners.add(listener)
    }

    override fun removeConnectionStateListener(listener: dev.hyo.openiap.listener.OpenIapConnectionStateListener) {
        connectionStateListeners.remove(listener)
    }

    override fun onPurchasesUpdated(
        billingResult: BillingResult,
        purchases: List<BillingPurchase>?,
    ) {
        val client = synchronized(connectionLifecycleLock) { billingClient } ?: return
        onPurchasesUpdated(client, listenerOwner(client), billingResult, purchases)
    }

    /**
     * Fires `subscriptionBillingIssue` once per purchaseToken with `isSuspendedAndroid == true`.
     * [emittedBillingIssueTokens] dedupes within the session; a token re-emits only if it clears
     * and re-enters suspension in a later session or module instance.
     */
    private fun notifySuspendedSubscriptions(
        purchases: List<Purchase>,
        owner: ActiveStoreListenerOwner<BillingClient>,
    ) {
        if (subscriptionBillingIssueListeners.isEmpty()) return
        val candidates = purchases.mapNotNull { purchase ->
            val android = purchase as? PurchaseAndroid ?: return@mapNotNull null
            if (android.isSuspendedAndroid != true) return@mapNotNull null
            val token = android.purchaseToken ?: return@mapNotNull null
            android to token
        }
        val issues = owner.claim {
            candidates.mapNotNull { (purchase, token) ->
                purchase.takeIf { emittedBillingIssueTokens.add(token) }
            }
        }.orEmpty()

        for (android in issues) {
            for (listener in subscriptionBillingIssueListeners) {
                try {
                    listener.onSubscriptionBillingIssue(android)
                } catch (t: Throwable) {
                    OpenIapLog.error("subscriptionBillingIssue listener threw", t, TAG)
                }
            }
        }
    }

    /**
     * Delivers purchases only while their originating connection is active, each purchase state
     * once. Already-owned recovery that resolves a request passes [redeliver]: the user asked
     * again for what they own.
     */
    private fun deliverPurchasesIfActive(
        purchases: List<Purchase>,
        owner: ActiveStoreListenerOwner<BillingClient>,
        redeliver: Boolean = false,
    ): Boolean = owner.deliver {
        notifySuspendedSubscriptions(purchases, owner)
        for (purchase in purchases.filter { purchaseDeliveryClaims.claim(it) || redeliver }) {
            for (listener in purchaseUpdateListeners) {
                runCatching { listener.onPurchaseUpdated(purchase) }
            }
        }
    }

    private fun reconcilePurchaseFlowError(
        sourceClient: BillingClient,
        owner: ActiveStoreListenerOwner<BillingClient>,
        pendingRequest: PendingPurchaseSnapshot,
        error: OpenIapError,
        reason: String,
        tokensBeforeLaunch: Set<String>? = null,
        deliverIfRequestCompletedElsewhere: Boolean = false,
    ) {
        val desiredType = pendingRequest.requestedProductType
        if (desiredType == null) {
            finishPurchaseCallback(
                sourceClient,
                pendingRequest.callback,
                Result.success(emptyList()),
                error,
                requireLaunched = true,
            )
            return
        }

        OpenIapLog.debug(
            "$reason received via listener; querying owned purchases for ${pendingRequest.requestedSkus}",
            TAG,
        )
        queryAlreadyOwnedPurchases(
            sourceClient,
            desiredType,
            // Without a launch snapshot the replaced plan's existing purchase would match too.
            (if (tokensBeforeLaunch != null) pendingRequest.answeringSkus else pendingRequest.requestedSkus).toList(),
            pendingRequest.selectedBasePlanIdsBySku,
            tokensBeforeLaunch,
            maxAttempts = if (tokensBeforeLaunch != null) {
                AMBIGUOUS_PURCHASE_QUERY_MAX_ATTEMPTS
            } else {
                1
            },
            retryDelayMillis = AMBIGUOUS_PURCHASE_QUERY_RETRY_DELAY_MILLIS,
            scheduleRetry = { delayMillis, retry ->
                mainHandler.postDelayed({ retry() }, delayMillis)
            },
        ) { recovered ->
            if (recovered.isEmpty()) {
                OpenIapLog.warn("$reason recovery found no matching owned purchases", TAG)
                finishPurchaseCallback(
                    sourceClient,
                    pendingRequest.callback,
                    Result.success(emptyList()),
                    error,
                    requireLaunched = true,
                )
                return@queryAlreadyOwnedPurchases
            }

            val pending = claimPurchaseCallback(
                sourceClient,
                pendingRequest.callback,
                requireLaunched = true,
            )
            OpenIapLog.debug("Recovered ${recovered.size} owned purchase(s) after $reason", TAG)
            val delivered = if (pending != null || deliverIfRequestCompletedElsewhere) {
                // Without a launch snapshot this recovers ownership; the path that resolves the
                // request re-delivers it, and claims dedupe the other already-owned report.
                deliverPurchasesIfActive(
                    recovered,
                    owner,
                    redeliver = pending != null && tokensBeforeLaunch == null,
                )
            } else {
                false
            }
            if (pending != null) {
                pending.callback(Result.success(recovered))
            } else {
                OpenIapLog.warn(
                    "Purchase request completed elsewhere; recovered purchases delivered to active listeners=$delivered",
                    TAG,
                )
            }
        }
    }

    private fun expirePurchaseFlow(
        client: BillingClient,
        callback: (Result<List<Purchase>>) -> Unit,
    ) {
        val pending = synchronized(connectionLifecycleLock) {
            pendingPurchase?.takeIf {
                it.client === client && it.callback === callback && it.launchStartedAtMillis != null
            }
        } ?: return
        reconcilePurchaseFlowError(
            sourceClient = client,
            owner = listenerOwner(client, pending.generation),
            pendingRequest = pending,
            error = OpenIapError.ServiceTimeout("Play did not report a result for the purchase flow"),
            reason = "purchase flow timeout",
            tokensBeforeLaunch = pending.tokensBeforeLaunch,
        )
    }

    /** The purchase, or the plan change it carries, is a product this request asked for. */
    private fun PendingPurchaseSnapshot.asksFor(purchase: BillingPurchase): Boolean {
        val changeTo = runCatching { purchase.pendingPurchaseUpdate?.products }.getOrNull().orEmpty()
        return (purchase.products + changeTo).any { it in answeringSkus }
    }

    /**
     * The type the cache, the request, or auto-renewal settles; null when only Play's
     * subscription list can tell, as for a prepaid plan, which does not renew.
     */
    private fun knownProductType(purchase: BillingPurchase, pendingRequest: PendingPurchaseSnapshot?): String? =
        purchase.products.firstOrNull()?.let { productManager.get(it) }?.productType
            ?: pendingRequest?.requestedProductType?.takeIf { pendingRequest.asksFor(purchase) }
            ?: BillingClient.ProductType.SUBS.takeIf { purchase.isAutoRenewing }

    private fun deliverUpdatedPurchases(
        sourceClient: BillingClient,
        owner: ActiveStoreListenerOwner<BillingClient>,
        pendingRequest: PendingPurchaseSnapshot?,
        purchases: List<BillingPurchase>,
        subscriptionTokens: Set<String>,
    ) {
        val mappedWithMatch = purchases.map { purchase ->
            val firstProductId = purchase.products.firstOrNull()
            val cached = firstProductId?.let { productManager.get(it) }
            val pendingUpdate = runCatching { purchase.pendingPurchaseUpdate }.getOrNull()
            val match = pendingRequest?.let { request ->
                matchPendingRequest(
                    productIds = purchase.products,
                    purchaseToken = purchase.purchaseToken,
                    pendingUpdateProductIds = pendingUpdate?.products,
                    pendingUpdateToken = pendingUpdate?.purchaseToken,
                    requestedSkus = request.answeringSkus,
                    tokensBeforeLaunch = request.tokensBeforeLaunch,
                )
            }
            val productType = knownProductType(purchase, pendingRequest)
                ?: if (purchase.purchaseToken in subscriptionTokens) {
                    BillingClient.ProductType.SUBS
                } else {
                    BillingClient.ProductType.INAPP
                }

            // A pending plan change is reported on the existing purchase, which keeps its
            // old plan until the change is paid: the requested base plan goes only to a
            // purchase that answers the request itself and has no pending update.
            val basePlanId = if (productType == BillingClient.ProductType.SUBS) {
                firstProductId?.let { productId ->
                    pendingRequest?.selectedBasePlanIdsBySku?.get(productId)
                }
                    ?.takeIf { match == PendingRequestMatch.Purchase && pendingUpdate == null }
                    ?: cached?.subscriptionOfferDetails
                        .orEmpty()
                        .singleOrNull()
                        ?.basePlanId
            } else {
                null
            }

            OpenIapLog.debug("Mapping purchase products=${purchase.products} to type=$productType basePlanId=$basePlanId (cached=${cached != null})", TAG)
            purchase.toPurchase(productType, basePlanId) to match
        }
        val mapped = mappedWithMatch.map { (purchase, _) -> purchase }
        val matched = if (pendingRequest?.launchStartedAtMillis != null) {
            mappedWithMatch
                .filter { (_, match) -> match != null && match != PendingRequestMatch.None }
                .map { (purchase, _) -> purchase }
        } else {
            emptyList()
        }
        // Claim the callback before notifying listeners, so a listener that
        // starts another purchase cannot race the resolution below. If the claim
        // fails (already completed, or cleared by disconnect/endConnection),
        // still deliver the purchases: the store reported them.
        val completedRequest = if (matched.isNotEmpty() && pendingRequest != null) {
            claimPurchaseCallback(
                sourceClient,
                pendingRequest.callback,
                requireLaunched = true,
            )
        } else {
            null
        }
        OpenIapLog.debug("Mapped purchases count=${mapped.size}", TAG)
        val delivered = deliverPurchasesIfActive(mapped, owner)
        if (!delivered) {
            OpenIapLog.warn(
                "Ignoring purchase update from an inactive BillingClient connection",
                TAG,
            )
        }
        if (completedRequest != null) {
            completedRequest.callback(Result.success(matched))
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
    }

    private class PurchaseUpdateSlot {
        var delivery: (() -> Unit)? = null
    }

    /**
     * Marks [slot] ready, then delivers every ready update at the head of the queue, in order. One
     * caller drains at a time, so an update a listener triggers waits for the one being delivered.
     */
    private fun readyPurchaseUpdate(slot: PurchaseUpdateSlot, delivery: () -> Unit) {
        synchronized(purchaseUpdateQueue) {
            slot.delivery = delivery
            if (drainingPurchaseUpdates) return
            drainingPurchaseUpdates = true
        }
        while (true) {
            val next = synchronized(purchaseUpdateQueue) {
                purchaseUpdateQueue.firstOrNull()?.delivery?.also { purchaseUpdateQueue.removeFirst() }
                    ?: run { drainingPurchaseUpdates = false; null }
            } ?: return
            try {
                next()
            } catch (error: Throwable) {
                synchronized(purchaseUpdateQueue) { drainingPurchaseUpdates = false }
                throw error
            }
        }
    }

    private fun onPurchasesUpdated(
        sourceClient: BillingClient,
        owner: ActiveStoreListenerOwner<BillingClient>,
        billingResult: BillingResult,
        purchases: List<BillingPurchase>?,
    ) {
        // Snapshot the owner before mapping or notifying listeners. A listener
        // can synchronously start another purchase, and this callback must never
        // consume that newer request.
        var ownedPendingRequest: PendingPurchaseSnapshot? = null
        val ownsCallback = owner.claim {
            ownedPendingRequest = pendingPurchase?.takeIf { it.client === sourceClient }
            true
        } == true
        if (!ownsCallback) return
        val pendingRequest = ownedPendingRequest
        OpenIapLog.debug("onPurchasesUpdated: code=${billingResult.responseCode} msg=${billingResult.debugMessage} count=${purchases?.size ?: 0}", TAG)
        if (purchases != null) {
            for ((index, purchase) in purchases.withIndex()) {
                OpenIapLog.debug(
                    "[Purchase $index] orderId=${purchase.orderId} state=${purchase.purchaseState} autoRenew=${purchase.isAutoRenewing} acknowledged=${purchase.isAcknowledged} products=${purchase.products}",
                    TAG
                )
            }
        }

        if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
            // A deferred plan change can arrive without a purchase; Play does not document the list.
            if (!purchases.isNullOrEmpty()) {
                val slot = PurchaseUpdateSlot()
                synchronized(purchaseUpdateQueue) { purchaseUpdateQueue.addLast(slot) }
                if (purchases.all { knownProductType(it, pendingRequest) != null }) {
                    readyPurchaseUpdate(slot) {
                        deliverUpdatedPurchases(sourceClient, owner, pendingRequest, purchases, emptySet())
                    }
                } else {
                    val delivered = AtomicBoolean(false)
                    fun deliver(tokens: Set<String>?) {
                        if (!delivered.compareAndSet(false, true)) return
                        if (tokens == null) {
                            OpenIapLog.warn("Play did not list subscriptions; a non-renewing purchase maps as one-time", TAG)
                        }
                        readyPurchaseUpdate(slot) {
                            deliverUpdatedPurchases(sourceClient, owner, pendingRequest, purchases, tokens.orEmpty())
                        }
                    }
                    querySubscriptionTokens(sourceClient) { tokens -> mainHandler.post { deliver(tokens) } }
                    // Bounds the wait should Play never answer.
                    mainHandler.postDelayed({ deliver(null) }, SUBSCRIPTION_LOOKUP_TIMEOUT_MILLIS)
                }
            } else {
                OpenIapLog.debug("Purchase flow succeeded without a purchase (deferred plan change)", TAG)
                if (pendingRequest?.launchStartedAtMillis != null) {
                    finishPurchaseCallback(
                        sourceClient,
                        pendingRequest.callback,
                        Result.success(emptyList()),
                        requireLaunched = true,
                    )
                }
            }
        } else {
            val subResponseCode = billingResult.onPurchasesUpdatedSubResponseCode
                .toOpenIapSubResponseCode()
            when (billingResult.responseCode) {
                BillingClient.BillingResponseCode.USER_CANCELED -> {
                    val err = OpenIapError.UserCancelled(billingResult.debugMessage)
                        .withSubResponseCode(subResponseCode)
                    if (pendingRequest != null) {
                        finishPurchaseCallback(
                            sourceClient,
                            pendingRequest.callback,
                            Result.success(emptyList()),
                            err,
                            requireLaunched = true,
                        )
                    }
                }
                BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> {
                    val error = OpenIapError.fromBillingResponseCode(
                        billingResult.responseCode,
                        billingResult.debugMessage,
                        subResponseCode,
                    )
                    // Some devices report ITEM_ALREADY_OWNED here, not from launchBillingFlow.
                    // Recover the same way: an owned purchase matching the request is a success.
                    if (pendingRequest != null) {
                        reconcilePurchaseFlowError(
                            sourceClient = sourceClient,
                            owner = owner,
                            pendingRequest = pendingRequest,
                            error = error,
                            reason = "ITEM_ALREADY_OWNED",
                            deliverIfRequestCompletedElsewhere = true,
                        )
                    } else {
                        OpenIapLog.warn("Purchase failed: code=${billingResult.responseCode} msg=${error.message}", TAG)
                    }
                }
                BillingClient.BillingResponseCode.NETWORK_ERROR,
                BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE,
                BillingClient.BillingResponseCode.SERVICE_DISCONNECTED,
                BillingClient.BillingResponseCode.ERROR -> {
                    val error = OpenIapError.fromBillingResponseCode(
                        billingResult.responseCode,
                        billingResult.debugMessage,
                        subResponseCode,
                    )
                    if (pendingRequest?.launchStartedAtMillis != null) {
                        reconcilePurchaseFlowError(
                            sourceClient = sourceClient,
                            owner = owner,
                            pendingRequest = pendingRequest,
                            error = error,
                            reason = "ambiguous purchase-flow error ${billingResult.responseCode}",
                            tokensBeforeLaunch = pendingRequest.tokensBeforeLaunch,
                        )
                    } else {
                        OpenIapLog.warn("Purchase failed: code=${billingResult.responseCode} msg=${error.message}", TAG)
                    }
                }
                else -> {
                    val error = OpenIapError.fromBillingResponseCode(
                        billingResult.responseCode,
                        billingResult.debugMessage,
                        subResponseCode,
                    )
                    OpenIapLog.warn("Purchase failed: code=${billingResult.responseCode} msg=${error.message}", TAG)
                    if (pendingRequest != null) {
                        finishPurchaseCallback(
                            sourceClient,
                            pendingRequest.callback,
                            Result.success(emptyList()),
                            error,
                            requireLaunched = true,
                        )
                    }
                }
            }
        }
    }

    internal fun handleUserChoiceBilling(
        sourceClient: BillingClient,
        sourceGeneration: Long,
        details: UserChoiceBillingDetails,
    ) {
        val owner = listenerOwner(sourceClient, sourceGeneration)
        val missingField = when {
            details.externalTransactionToken.isBlank() -> "external transaction token"
            details.products.isEmpty() -> "products"
            else -> null
        }
        if (missingField != null) {
            // Unusable callback: fail the launched request instead of stranding it.
            val pending = owner.claim {
                pendingPurchase?.takeIf {
                    it.generation == sourceGeneration &&
                        (details.products.isEmpty() || details.products.any(it.requestedSkus::contains))
                }?.let { claimPurchaseCallback(sourceClient, it.callback, requireLaunched = true) }
            } ?: return
            val error = OpenIapError.PurchaseFailed(
                "Missing $missingField in user choice billing details",
            ).withProductId(pending.requestedSkus.singleOrNull())
            pending.errorEventGate.publishOnce(error)
            pending.callback(Result.failure(error))
            return
        }
        val pending = owner.claim {
            if (details.externalTransactionToken in handledBillingChoiceTokens) return@claim null
            val request = pendingPurchase?.takeIf {
                it.generation == sourceGeneration &&
                    details.products.any(it.requestedSkus::contains)
            } ?: return@claim null
            claimPurchaseCallback(sourceClient, request.callback, requireLaunched = true)?.also {
                handledBillingChoiceTokens.add(details.externalTransactionToken)
            }
        } ?: return

        OpenIapLog.debug("User selected alternative billing", TAG)
        endRequestWithBillingChoice(owner, pending, "user choice billing details") {
            for (listener in userChoiceBillingListeners) {
                try {
                    listener.onUserChoiceBilling(details)
                } catch (e: Exception) {
                    OpenIapLog.warn("UserChoiceBilling listener error: ${e.message}", TAG)
                }
            }
        }
    }

    /**
     * Play reports developer billing here only and sends no purchase update, so this ends the
     * request. Listeners still hear a choice that matches no request in flight.
     */
    internal fun handleDeveloperProvidedBilling(
        sourceClient: BillingClient,
        sourceGeneration: Long,
        details: DeveloperProvidedBillingDetailsAndroid,
    ) {
        val owner = listenerOwner(sourceClient, sourceGeneration)
        val products = details.products
        val pending = owner.claim {
            val token = details.externalTransactionToken
            if (token != null && token in handledBillingChoiceTokens) return@claim null
            pendingPurchase?.takeIf { request ->
                request.generation == sourceGeneration &&
                    (products.isEmpty() || products.any { it.id in request.requestedSkus })
            }?.let {
                claimPurchaseCallback(sourceClient, it.callback, requireLaunched = true)
            }?.also {
                token?.let(handledBillingChoiceTokens::add)
            }
        }
        endRequestWithBillingChoice(owner, pending, "developer billing details") {
            for (listener in developerProvidedBillingListeners) {
                try {
                    listener.onDeveloperProvidedBilling(details)
                } catch (e: Exception) {
                    OpenIapLog.warn("DeveloperProvidedBilling listener error: ${e.message}", TAG)
                }
            }
        }
    }

    /** Runs [notify], then resolves the already claimed [pending] request with no purchases. */
    private fun endRequestWithBillingChoice(
        owner: ActiveStoreListenerOwner<BillingClient>,
        pending: PendingPurchaseSnapshot?,
        payload: String,
        notify: () -> Unit,
    ) {
        var result = Result.success(emptyList<Purchase>())
        try {
            if (!owner.deliver(notify) && pending != null) {
                val error = OpenIapError.ServiceDisconnected(
                    "Billing connection ended before $payload could be delivered"
                ).withProductId(pending.requestedSkus.singleOrNull())
                result = Result.failure(error)
                pending.errorEventGate.publishOnce(error)
            }
        } finally {
            pending?.callback?.invoke(result)
        }
    }

    private fun buildBillingClient(
        configuration: BillingConnectionConfiguration,
        sourceGeneration: Long,
    ): BillingClient {
        OpenIapLog.debug("=== buildBillingClient START ===", TAG)
        OpenIapLog.debug("billingClientMode: ${configuration.billingClientMode}", TAG)

        val clientRef = AtomicReference<BillingClient>()
        val eventOwner = listenerOwner(clientRef::get, sourceGeneration)
        val purchasesUpdatedListener = PurchasesUpdatedListener { result, purchases ->
            clientRef.get()?.let { onPurchasesUpdated(it, eventOwner, result, purchases) }
        }
        val builder = BillingClient.newBuilder(context)
            .setListener(purchasesUpdatedListener)
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder()
                    .enableOneTimeProducts()
                    // Prepaid plans need this for delayed payment methods (Billing Library 7.0+).
                    .enablePrepaidPlans()
                    .build()
            )

        enableAutoServiceReconnectionIfAvailable(builder)

        when (configuration.billingClientMode) {
            BillingClientMode.AlternativeBillingOnly -> builder.enableAlternativeBillingOnly()
            BillingClientMode.Standard -> {
                OpenIapLog.debug("Standard Google Play billing mode", TAG)
            }
            BillingClientMode.UserChoice -> {
                OpenIapLog.debug("=== USER CHOICE BILLING INITIALIZATION ===", TAG)
                try {
                    // Try to use UserChoiceBillingListener via reflection for compatibility
                    val listenerClass = Class.forName("com.android.billingclient.api.UserChoiceBillingListener")
                    val userChoiceListener = java.lang.reflect.Proxy.newProxyInstance(
                        listenerClass.classLoader,
                        arrayOf(listenerClass)
                    ) { _, method, args ->
                        if (method.name == "userSelectedAlternativeBilling") {
                            OpenIapLog.debug("=== USER SELECTED ALTERNATIVE BILLING ===", TAG)
                            val userChoiceDetails = args?.get(0)
                            OpenIapLog.debug("UserChoiceDetails received (sensitive fields redacted)", TAG)

                            // Extract external transaction token and products
                            try {
                                val detailsClass = userChoiceDetails?.javaClass
                                val tokenMethod = detailsClass?.getMethod("getExternalTransactionToken")
                                val originalTransactionIdMethod = runCatching {
                                    detailsClass?.getMethod("getOriginalExternalTransactionId")
                                }.getOrNull()
                                val productsMethod = detailsClass?.getMethod("getProducts")

                                val externalToken = tokenMethod?.invoke(userChoiceDetails) as? String
                                val originalExternalTransactionId = originalTransactionIdMethod
                                    ?.invoke(userChoiceDetails) as? String
                                val products = productsMethod?.invoke(userChoiceDetails) as? List<*>

                                if (externalToken != null && products != null) {
                                    val productDetails = products.mapNotNull { product ->
                                        val productClass = product?.javaClass ?: return@mapNotNull null
                                        val id = productClass.getMethod("getId").invoke(product) as? String
                                            ?: return@mapNotNull null
                                        val type = when (productClass.getMethod("getType").invoke(product) as? String) {
                                            BillingClient.ProductType.INAPP -> ProductType.InApp
                                            BillingClient.ProductType.SUBS -> ProductType.Subs
                                            else -> return@mapNotNull null
                                        }
                                        DeveloperProvidedBillingProductAndroid(
                                            id = id,
                                            offerToken = (productClass.getMethod("getOfferToken")
                                                .invoke(product) as? String)?.takeIf { it.isNotBlank() },
                                            type = type
                                        )
                                    }
                                    val productIds = productDetails.map { it.id }
                                    OpenIapLog.debug("External transaction token received", TAG)
                                    OpenIapLog.debug("Products: $productIds", TAG)

                                    val billingDetails = dev.hyo.openiap.UserChoiceBillingDetails(
                                        externalTransactionToken = externalToken,
                                        originalExternalTransactionId = originalExternalTransactionId,
                                        productDetailsAndroid = productDetails,
                                        products = productIds
                                    )

                                    clientRef.get()?.let { client ->
                                        handleUserChoiceBilling(client, sourceGeneration, billingDetails)
                                    }
                                } else {
                                    OpenIapLog.warn("Failed to extract user choice details", TAG)
                                }
                            } catch (e: Exception) {
                                OpenIapLog.error("Error processing user choice details", e, TAG)
                            }
                            OpenIapLog.debug("==========================================", TAG)
                        }
                        null
                    }

                    val enableMethod = builder.javaClass.getMethod("enableUserChoiceBilling", listenerClass)
                    enableMethod.invoke(builder, userChoiceListener)
                    OpenIapLog.debug("✓ User choice billing enabled successfully", TAG)
                    if (userChoiceBillingListeners.isEmpty()) {
                        OpenIapLog.warn("⚠ No UserChoiceBillingListener provided", TAG)
                    } else {
                        OpenIapLog.debug("✓ UserChoiceBillingListener registered", TAG)
                    }
                } catch (e: Exception) {
                    OpenIapLog.warn("✗ Failed to enable user choice billing: ${e.javaClass.simpleName}: ${e.message}", TAG)
                    OpenIapLog.warn("User choice billing requires Billing Library 6.1.0+ and Google Play Console setup", TAG)
                    throw e
                }
                OpenIapLog.debug("=== END USER CHOICE BILLING INITIALIZATION ===", TAG)
            }
        }

        // Enable billing programs (8.2.0+ through Billing Choice 9.1.0+)
        if (configuration.billingPrograms.isNotEmpty()) {
            OpenIapLog.debug("=== BILLING PROGRAMS INITIALIZATION ===", TAG)
            for (program in configuration.billingPrograms) {
                // These modes are configured directly on BillingClient.
                if (program == BillingProgramAndroid.UserChoiceBilling ||
                    program == BillingProgramAndroid.AlternativeBillingOnly
                ) {
                    OpenIapLog.debug("✓ Billing client mode configured: $program", TAG)
                    continue
                }

                val programConstant = when (program) {
                    BillingProgramAndroid.Unspecified -> continue
                    else -> billingProgramToConstant(program)
                }

                val needsDeveloperListener =
                        program == BillingProgramAndroid.ExternalPayments ||
                        (program == BillingProgramAndroid.BillingChoice &&
                            configuration.billingChoiceScreenType !=
                            BillingChoiceScreenTypeAndroid.DeveloperRendered)

                if (needsDeveloperListener) {
                    try {
                        enableBillingProgramWithDeveloperListener(
                            builder,
                            program,
                            programConstant,
                            clientRef::get,
                            sourceGeneration,
                        )
                        OpenIapLog.debug("✓ Billing program enabled with developer listener: $program", TAG)
                    } catch (e: NoSuchMethodException) {
                        OpenIapLog.warn("✗ EnableBillingProgramParams not found for $program", TAG)
                        throw e
                    } catch (e: Exception) {
                        OpenIapLog.warn("✗ Failed to enable billing program $program: ${e.message}", TAG)
                        throw e
                    }
                } else if (program == BillingProgramAndroid.BillingChoice) {
                    try {
                        enableBillingProgramWithoutDeveloperListener(builder, program, programConstant)
                        OpenIapLog.debug("✓ Developer-rendered Billing Choice enabled without developer listener", TAG)
                    } catch (e: NoSuchMethodException) {
                        OpenIapLog.warn("✗ EnableBillingProgramParams not found for $program", TAG)
                        throw e
                    } catch (e: Exception) {
                        OpenIapLog.warn("✗ Failed to enable billing program $program: ${e.message}", TAG)
                        throw e
                    }
                } else {
                    // For other programs, use the simpler enableBillingProgram method
                    try {
                        val method = builder.javaClass.getMethod("enableBillingProgram", Int::class.javaPrimitiveType)
                        method.invoke(builder, programConstant)
                        OpenIapLog.debug("✓ Billing program enabled: $program (constant=$programConstant)", TAG)
                    } catch (e: NoSuchMethodException) {
                        OpenIapLog.warn("✗ enableBillingProgram not found. Requires Billing Library 8.2.0+", TAG)
                        throw e
                    } catch (e: Exception) {
                        OpenIapLog.warn("✗ Failed to enable billing program $program: ${e.message}", TAG)
                        throw e
                    }
                }
            }
            OpenIapLog.debug("=== END BILLING PROGRAMS INITIALIZATION ===", TAG)
        }

        OpenIapLog.debug("=== buildBillingClient END ===", TAG)
        return builder.build().also(clientRef::set)
    }

    /**
     * Billing Library 8.0+ can auto-reconnect, but a MAUI/Xamarin host may package an older
     * BillingClient via NuGet/Java dependency resolution, where a direct call crashes with
     * NoSuchMethodError before OpenIAP can surface a typed error.
     */
    private fun enableAutoServiceReconnectionIfAvailable(builder: BillingClient.Builder) {
        try {
            val method = builder.javaClass.getMethod("enableAutoServiceReconnection")
            method.invoke(builder)
            OpenIapLog.debug("✓ Auto service reconnection enabled", TAG)
        } catch (e: NoSuchMethodException) {
            OpenIapLog.warn("Auto service reconnection unavailable. Requires Billing Library 8.0+.", TAG)
        } catch (e: Throwable) {
            OpenIapLog.warn("Failed to enable auto service reconnection: ${e.message}", TAG)
        }
    }

    override fun setActivity(activity: Activity?) {
        currentActivityRef = activity?.let { WeakReference(it) }
    }

    /**
     * Enable a billing program with DeveloperProvidedBillingListener.
     * Used by EXTERNAL_PAYMENTS (8.3.0+) and BILLING_CHOICE (9.1.0+).
     *
     * @param builder The BillingClient.Builder to configure
     */
    private fun enableBillingProgramWithDeveloperListener(
        builder: BillingClient.Builder,
        program: BillingProgramAndroid,
        programConstant: Int,
        sourceClient: () -> BillingClient?,
        sourceGeneration: Long,
    ) {
        OpenIapLog.debug("=== BILLING PROGRAM INITIALIZATION WITH DEVELOPER LISTENER: $program ===", TAG)

        val listenerClass = Class.forName("com.android.billingclient.api.DeveloperProvidedBillingListener")
        val developerBillingListener = java.lang.reflect.Proxy.newProxyInstance(
            listenerClass.classLoader,
            arrayOf(listenerClass)
        ) { _, method, args ->
            if (method.name == "onUserSelectedDeveloperBilling") {
                OpenIapLog.debug("=== USER SELECTED DEVELOPER PROVIDED BILLING ===", TAG)
                val billingDetails = args?.get(0)
                OpenIapLog.debug(
                    "DeveloperProvidedBillingDetails received (sensitive fields redacted)",
                    TAG,
                )

                try {
                    val detailsClass = billingDetails?.javaClass
                    val externalToken = (detailsClass
                        ?.getMethod("getExternalTransactionToken")
                        ?.invoke(billingDetails) as? String)
                        ?.takeIf { it.isNotBlank() }
                    val linkUri = (detailsClass
                        ?.getMethod("getLinkUri")
                        ?.invoke(billingDetails) as? String)
                        ?.takeIf { it.isNotBlank() }
                    val originalExternalTransactionId = (detailsClass
                        ?.getMethod("getOriginalExternalTransactionId")
                        ?.invoke(billingDetails) as? String)
                        ?.takeIf { it.isNotBlank() }
                    val products = (detailsClass
                        ?.getMethod("getProducts")
                        ?.invoke(billingDetails) as? List<*>)
                        .orEmpty()
                        .mapNotNull { product ->
                            val productClass = product?.javaClass ?: return@mapNotNull null
                            val id = productClass.getMethod("getId").invoke(product) as? String
                                ?: return@mapNotNull null
                            val type = when (productClass.getMethod("getType").invoke(product) as? String) {
                                BillingClient.ProductType.INAPP -> ProductType.InApp
                                BillingClient.ProductType.SUBS -> ProductType.Subs
                                else -> return@mapNotNull null
                            }
                            DeveloperProvidedBillingProductAndroid(
                                id = id,
                                offerToken = (productClass.getMethod("getOfferToken")
                                    .invoke(product) as? String)?.takeIf { it.isNotBlank() },
                                type = type
                            )
                        }

                    val details = DeveloperProvidedBillingDetailsAndroid(
                        externalTransactionToken = externalToken,
                        linkUri = linkUri,
                        originalExternalTransactionId = originalExternalTransactionId,
                        products = products
                    )

                    sourceClient()?.let { client ->
                        handleDeveloperProvidedBilling(client, sourceGeneration, details)
                    }
                } catch (e: Exception) {
                    OpenIapLog.error("Error processing developer billing details", e, TAG)
                }
                OpenIapLog.debug("==========================================", TAG)
            }
            null
        }

        val enableParamsClass = Class.forName("com.android.billingclient.api.EnableBillingProgramParams")
        val enableParamsBuilderClass = Class.forName("com.android.billingclient.api.EnableBillingProgramParams\$Builder")

        val newBuilderMethod = enableParamsClass.getMethod("newBuilder")
        val enableBuilder = newBuilderMethod.invoke(null)

        val setBillingProgramMethod = enableParamsBuilderClass.getMethod("setBillingProgram", Int::class.javaPrimitiveType)
        setBillingProgramMethod.invoke(enableBuilder, programConstant)

        val setListenerMethod = enableParamsBuilderClass.getMethod("setDeveloperProvidedBillingListener", listenerClass)
        setListenerMethod.invoke(enableBuilder, developerBillingListener)

        val buildMethod = enableParamsBuilderClass.getMethod("build")
        val enableParams = buildMethod.invoke(enableBuilder)

        val enableMethod = builder.javaClass.getMethod("enableBillingProgram", enableParamsClass)
        enableMethod.invoke(builder, enableParams)

        OpenIapLog.debug("✓ DeveloperProvidedBillingListener registered", TAG)
        OpenIapLog.debug("=== END BILLING PROGRAM INITIALIZATION WITH DEVELOPER LISTENER ===", TAG)
    }

    /** Enable developer-rendered Billing Choice without a selection listener. */
    private fun enableBillingProgramWithoutDeveloperListener(
        builder: BillingClient.Builder,
        program: BillingProgramAndroid,
        programConstant: Int
    ) {
        val enableParamsClass = Class.forName("com.android.billingclient.api.EnableBillingProgramParams")
        val enableParamsBuilderClass = Class.forName("com.android.billingclient.api.EnableBillingProgramParams\$Builder")
        val enableBuilder = enableParamsClass.getMethod("newBuilder").invoke(null)

        enableParamsBuilderClass.getMethod("setBillingProgram", Int::class.javaPrimitiveType)
            .invoke(enableBuilder, programConstant)
        val enableParams = enableParamsBuilderClass.getMethod("build").invoke(enableBuilder)
        builder.javaClass.getMethod("enableBillingProgram", enableParamsClass)
            .invoke(builder, enableParams)

        OpenIapLog.debug("Billing program enabled without developer listener: $program", TAG)
    }

    /**
     * Apply DeveloperBillingOptionParams to BillingFlowParams builder.
     * This enables the side-by-side choice between Google Play and developer billing.
     *
     * @param flowBuilder The BillingFlowParams.Builder to configure
     * @param params The developer billing option parameters
     */
    private fun applyDeveloperBillingOption(
        flowBuilder: BillingFlowParams.Builder,
        params: DeveloperBillingOptionParamsAndroid
    ) {
        try {
            OpenIapLog.debug(
                "Applying DeveloperBillingOption: program=${params.billingProgram}, " +
                    "launchMode=${params.launchMode}, uriPresent=${!params.linkUri.isNullOrBlank()}",
                TAG,
            )

            val billingProgramConstant = billingProgramToConstant(params.billingProgram)

            val launchModeConstant = when (params.launchMode) {
                DeveloperBillingLaunchModeAndroid.LaunchInExternalBrowserOrApp -> 1
                DeveloperBillingLaunchModeAndroid.CallerWillLaunchLink -> 2
                DeveloperBillingLaunchModeAndroid.Unspecified -> throw IllegalArgumentException("Cannot use UNSPECIFIED launch mode")
                null -> null
            }

            val developerBillingParamsClass = Class.forName("com.android.billingclient.api.DeveloperBillingOptionParams")
            val developerBillingBuilderClass = Class.forName("com.android.billingclient.api.DeveloperBillingOptionParams\$Builder")

            val newBuilderMethod = developerBillingParamsClass.getMethod("newBuilder")
            val developerBillingBuilder = newBuilderMethod.invoke(null)

            val setBillingProgramMethod = developerBillingBuilderClass.getMethod("setBillingProgram", Int::class.javaPrimitiveType)
            setBillingProgramMethod.invoke(developerBillingBuilder, billingProgramConstant)

            params.linkUri?.takeIf { it.isNotBlank() }?.let { linkUri ->
                developerBillingBuilderClass.getMethod("setLinkUri", android.net.Uri::class.java)
                    .invoke(developerBillingBuilder, android.net.Uri.parse(linkUri))
            }

            launchModeConstant?.let { launchMode ->
                developerBillingBuilderClass.getMethod("setLaunchMode", Int::class.javaPrimitiveType)
                    .invoke(developerBillingBuilder, launchMode)
            }

            params.externalTransactionToken?.takeIf { it.isNotBlank() }?.let { token ->
                developerBillingBuilderClass.getMethod("setExternalTransactionToken", String::class.java)
                    .invoke(developerBillingBuilder, token)
            }

            val buildMethod = developerBillingBuilderClass.getMethod("build")
            val developerBillingParams = buildMethod.invoke(developerBillingBuilder)

            val enableDeveloperBillingMethod = flowBuilder.javaClass.getMethod(
                "enableDeveloperBillingOption",
                developerBillingParamsClass
            )
            enableDeveloperBillingMethod.invoke(flowBuilder, developerBillingParams)

            OpenIapLog.debug("✓ DeveloperBillingOption applied successfully", TAG)
        } catch (e: NoSuchMethodException) {
            OpenIapLog.warn("DeveloperBillingOption not found. Requires Billing Library 8.3.0+", TAG)
            throw OpenIapError.FeatureNotSupported()
        } catch (e: ClassNotFoundException) {
            OpenIapLog.warn("DeveloperBillingOptionParams class not found. Requires Billing Library 8.3.0+", TAG)
            throw OpenIapError.FeatureNotSupported()
        } catch (e: Exception) {
            OpenIapLog.error("Failed to apply DeveloperBillingOption: ${e.message}", e, TAG)
            throw e
        }
    }
}
