package dev.hyo.openiap.store

import dev.hyo.openiap.AppOwnershipVerificationResult
import dev.hyo.openiap.VerifyAppOwnershipProps
import dev.hyo.openiap.ActiveSubscription
import dev.hyo.openiap.AndroidSubscriptionOfferInput
import dev.hyo.openiap.DeepLinkOptions
import dev.hyo.openiap.FetchProductsResult
import dev.hyo.openiap.FetchProductsResultAll
import dev.hyo.openiap.FetchProductsResultProducts
import dev.hyo.openiap.FetchProductsResultSubscriptions
import dev.hyo.openiap.InitConnectionConfig
import dev.hyo.openiap.Product
import dev.hyo.openiap.ProductAndroid
import dev.hyo.openiap.ProductOrSubscription
import dev.hyo.openiap.ProductQueryType
import dev.hyo.openiap.ProductRequest
import dev.hyo.openiap.ProductSubscription
import dev.hyo.openiap.ProductSubscriptionAndroid
import dev.hyo.openiap.Purchase
import dev.hyo.openiap.PurchaseState
import dev.hyo.openiap.PurchaseAndroid
import dev.hyo.openiap.PurchaseInput
import dev.hyo.openiap.PurchaseOptions
import dev.hyo.openiap.RequestPurchaseAndroidProps
import dev.hyo.openiap.RequestPurchaseProps
import dev.hyo.openiap.RequestPurchasePropsByPlatforms
import dev.hyo.openiap.RequestSubscriptionAndroidProps
import dev.hyo.openiap.RequestSubscriptionPropsByPlatforms
import dev.hyo.openiap.RequestPurchaseResultPurchase
import dev.hyo.openiap.RequestPurchaseResultPurchases
import dev.hyo.openiap.RequestPurchaseResult
import dev.hyo.openiap.SubscriptionReplacementModeAndroid
import dev.hyo.openiap.MutationRequestPurchaseHandler
import dev.hyo.openiap.QueryFetchProductsHandler
import dev.hyo.openiap.QueryGetAvailablePurchasesHandler
import dev.hyo.openiap.MutationFinishTransactionHandler
import dev.hyo.openiap.MutationInitConnectionHandler
import dev.hyo.openiap.MutationEndConnectionHandler
import dev.hyo.openiap.BillingProgramAndroid
import dev.hyo.openiap.BillingProgramAvailabilityResultAndroid
import dev.hyo.openiap.BillingProgramInformationDialogParamsAndroid
import dev.hyo.openiap.BillingProgramReportingDetailsAndroid
import dev.hyo.openiap.BillingChoiceInfoAndroid
import dev.hyo.openiap.BillingResultAndroid
import dev.hyo.openiap.DeveloperBillingTypeAndroid
import dev.hyo.openiap.GetBillingChoiceInfoParamsAndroid
import dev.hyo.openiap.InAppMessageParamsAndroid
import dev.hyo.openiap.InAppMessageResultAndroid
import dev.hyo.openiap.ExternalPurchaseLinkRequest
import dev.hyo.openiap.ExternalPurchaseLinkResult
import dev.hyo.openiap.LaunchExternalLinkParamsAndroid
import android.app.Activity
import android.content.Context
import dev.hyo.openiap.IapContext
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.OpenIapLog
import dev.hyo.openiap.OpenIapProvider
import dev.hyo.openiap.OpenIapProtocol
import dev.hyo.openiap.VerifyPurchaseWithProviderProps
import dev.hyo.openiap.VerifyPurchaseWithProviderResult
import dev.hyo.openiap.helpers.toPurchaseError
import dev.hyo.openiap.listener.OpenIapConnectionStateListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.utils.toProduct
import dev.hyo.openiap.utils.findActivity
import dev.hyo.openiap.utils.OwnerScopedValueBinding
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
internal object OpenIapStorePurchaseRequestResolver {
    fun skus(props: RequestPurchaseProps): List<String> =
        when (val request = props.request) {
            is RequestPurchaseProps.Request.Purchase -> request.value.google?.skus
            is RequestPurchaseProps.Request.Subscription -> request.value.google?.skus
        }.orEmpty()

    /** The product a deferred plan change replaces; Play reports the change under it until renewal. */
    fun deferredFromSku(props: RequestPurchaseProps): String? =
        (props.request as? RequestPurchaseProps.Request.Subscription)
            ?.value?.google?.subscriptionProductReplacementParams
            ?.takeIf { it.replacementMode == SubscriptionReplacementModeAndroid.Deferred }
            ?.oldProductId
}

/** Exposes provider operations and observable StateFlows for UI layers. */
class OpenIapStore(private val module: OpenIapProtocol) {
    private val manualActivityOwner = Any()
    private val activityBindings = OwnerScopedValueBinding<Activity>(module::setActivity)

    init {
        OpenIapLog.info("Initialized with module: ${module.javaClass.simpleName}", "OpenIapStore")
    }

    constructor(context: Context) : this(buildModule(context.applicationContext, null, null)) {
        setActivity(context.findActivity())
    }

    constructor(context: Context, store: String?) : this(
        buildModule(context.applicationContext, store, null)
    ) {
        setActivity(context.findActivity())
    }

    constructor(context: Context, store: String?, appId: String?) : this(
        buildModule(context.applicationContext, store, appId)
    ) {
        setActivity(context.findActivity())
    }

    // Coroutine scope for background operations
    private val storeScope = CoroutineScope(Dispatchers.Main + SupervisorJob())

    // Public state
    private val _isConnected = MutableStateFlow(false)
    val isConnected: StateFlow<Boolean> = _isConnected.asStateFlow()
    private val _products = MutableStateFlow<List<Product>>(emptyList())
    val products: StateFlow<List<Product>> = _products.asStateFlow()

    private val _subscriptions = MutableStateFlow<List<ProductSubscription>>(emptyList())
    val subscriptions: StateFlow<List<ProductSubscription>> = _subscriptions.asStateFlow()

    private val _availablePurchases = MutableStateFlow<List<Purchase>>(emptyList())
    val availablePurchases: StateFlow<List<Purchase>> = _availablePurchases.asStateFlow()

    private val _currentPurchase = MutableStateFlow<Purchase?>(null)
    /** The latest purchase update; [finishTransaction] clears it, so a later collector skips a finished purchase. */
    val currentPurchase: StateFlow<Purchase?> = _currentPurchase.asStateFlow()

    private val _status = MutableStateFlow(IapStatus())
    val status: StateFlow<IapStatus> = _status.asStateFlow()

    // Finish attempt per purchase token and whether it consumes; see finishOncePerToken.
    private val finishesByToken =
        java.util.concurrent.ConcurrentHashMap<Pair<String, Boolean>, CompletableDeferred<Unit>>()

    // Listeners added through this store, which hear the refusals it makes itself.
    private val purchaseErrorListeners = java.util.concurrent.CopyOnWriteArraySet<OpenIapPurchaseErrorListener>()

    // The request whose outcome the next purchase event reports; it can outlive its claim.
    private val pendingRequest = java.util.concurrent.atomic.AtomicReference<PurchaseClaim?>(null)
    // The request in flight. Its outcome event frees it, so a listener can start the next purchase.
    private val purchaseClaim = java.util.concurrent.atomic.AtomicReference<PurchaseClaim?>(null)
    private var purchaseListenersAttached = false

    private val purchaseUpdateListener = OpenIapPurchaseUpdateListener { purchase ->
        _currentPurchase.value = purchase
        // Play delivers a purchase that still awaits payment, such as cash at a shop, here too.
        val awaitsPayment = purchase.purchaseState == PurchaseState.Pending
        setStatusMessage(
            message = if (awaitsPayment) "Purchase pending" else "Purchase successful",
            status = if (awaitsPayment) PurchaseResultStatus.Info else PurchaseResultStatus.Success,
            productId = purchase.productId,
            transactionId = purchase.id,
            lastError = null,
        )
        endRequestFor(
            listOf(purchase.productId) + purchase.ids.orEmpty() +
                (purchase as? PurchaseAndroid)?.pendingPurchaseUpdateAndroid?.products.orEmpty()
        )

        storeScope.launch {
            try {
                OpenIapLog.info("Purchase update received, refreshing available purchases", "OpenIapStore")

                // Horizon ownership can lag behind the purchase callback.
                kotlinx.coroutines.delay(500)

                if (!isConnected.value) {
                    OpenIapLog.warn("Not connected, skipping purchase refresh (connection will be restored on next app start)", "OpenIapStore")
                    return@launch
                }

                OpenIapLog.info("About to call module.getAvailablePurchases(null)", "OpenIapStore")
                val result = module.getAvailablePurchases(null)
                OpenIapLog.info("module.getAvailablePurchases returned: ${result.size} purchases", "OpenIapStore")
                result.forEachIndexed { index, purchase ->
                    OpenIapLog.info("  Purchase[$index]: ${purchase.productId}", "OpenIapStore")
                }
                _availablePurchases.value = result
                OpenIapLog.info("Available purchases updated: ${result.size} purchases", "OpenIapStore")
            } catch (e: Exception) {
                OpenIapLog.error("Failed to refresh purchases after update", e, "OpenIapStore")
            }
        }
    }

    // Without this isConnected keeps reporting true after the service drops (#408).
    private val connectionStateListener = OpenIapConnectionStateListener { _isConnected.value = false }

    private val purchaseErrorListener = OpenIapPurchaseErrorListener { error ->
        // A refused double tap is not a failure of the purchase in flight.
        if (error is OpenIapError.PurchaseInProgress) return@OpenIapPurchaseErrorListener
        val named = error.toPurchaseError().productId?.takeIf(String::isNotBlank)
        val productId = endRequestFor(listOfNotNull(named))?.sku ?: named
        val code = OpenIapError.toCode(error)
        if (error is OpenIapError.UserCancelled || error is OpenIapError.PurchaseCancelled) {
            setStatusMessage(
                message = OpenIapError.defaultMessage(code),
                status = PurchaseResultStatus.Info,
                productId = productId,
                code = code,
                lastError = null,
            )
            return@OpenIapPurchaseErrorListener
        }
        val message = error.message.takeIf { it.isNotBlank() } ?: OpenIapError.defaultMessage(code)
        setStatusMessage(
            message = message,
            status = PurchaseResultStatus.Error,
            productId = productId,
            code = code,
            lastError = ErrorData(code = code, message = message),
        )
    }

    // Expose a way to set the current Activity for purchase flows
    fun setActivity(activity: Activity?) {
        activityBindings.set(manualActivityOwner, activity)
    }

    /** Binds an Activity without allowing another lifecycle owner to clear it. */
    internal fun bindActivity(owner: Any, activity: Activity) {
        // A managed lifecycle supersedes the constructor/manual bootstrap value.
        activityBindings.set(manualActivityOwner, null)
        activityBindings.set(owner, activity)
    }

    /** Clears only the Activity registered by [owner]. */
    internal fun unbindActivity(owner: Any) {
        activityBindings.set(owner, null)
    }

    // Choosing alternative billing ends the Play request with no purchase event.
    private val userChoiceBillingListener = dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener {
        pendingRequest.set(null)
        releasePurchasing(purchaseClaim.get())
    }

    // Play can repeat a choice, which must not end a newer request for the same product.
    private val endedByChoiceTokens = java.util.Collections.newSetFromMap(java.util.concurrent.ConcurrentHashMap<String, Boolean>())

    // The same for developer billing, whose details can name another product or none.
    private val developerProvidedBillingListener =
        dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener { details ->
            val token = details.externalTransactionToken
            if (token == null || endedByChoiceTokens.add(token)) endRequestFor(details.products.map { it.id })
        }

    private fun attachPurchaseListeners() {
        if (purchaseListenersAttached) return
        module.addPurchaseUpdateListener(purchaseUpdateListener)
        module.addPurchaseErrorListener(purchaseErrorListener)
        module.addUserChoiceBillingListener(userChoiceBillingListener)
        module.addDeveloperProvidedBillingListener(developerProvidedBillingListener)
        module.addConnectionStateListener(connectionStateListener)
        purchaseListenersAttached = true
    }

    private fun detachPurchaseListeners() {
        if (!purchaseListenersAttached) return
        module.removePurchaseUpdateListener(purchaseUpdateListener)
        module.removePurchaseErrorListener(purchaseErrorListener)
        module.removeUserChoiceBillingListener(userChoiceBillingListener)
        module.removeDeveloperProvidedBillingListener(developerProvidedBillingListener)
        module.removeConnectionStateListener(connectionStateListener)
        purchaseListenersAttached = false
    }

    init {
        attachPurchaseListeners()
    }

    /**
     * Clear listeners and transient state. Call when the screen is disposed.
     */
    fun clear() {
        detachPurchaseListeners()
        activityBindings.clear()
        finishesByToken.clear()
        pendingRequest.set(null)
        storeScope.cancel()
    }

    // -------------------------------------------------------------------------
    // Connection Management - Using GraphQL handler pattern
    // -------------------------------------------------------------------------

    /**
     * Initialize the store connection. Must be called before any other IAP API.
     *
     * @param config Optional [InitConnectionConfig]. Use `enableBillingProgramAndroid` to
     *   opt in to External Payments / similar Play Billing programs. Pass `null` for default.
     * @return `true` once the Play Billing client is connected.
     * @throws OpenIapError.MissingCurrentActivity when Horizon has no Activity supplied by
     *   the constructor, [setActivity], or [IapContext.OpenIapProvider].
     * @throws OpenIapError the store's setup failure, such as [OpenIapError.BillingUnavailable]
     *   on a device without a Google account; other failures return `false`.
     *
     * @see <a href="https://openiap.dev/docs/apis/init-connection">init-connection</a>
     */
    val initConnection: MutationInitConnectionHandler = { config ->
        setLoading { it.initConnection = true }
        try {
            OpenIapLog.info("OpenIapStore.initConnection: Calling module.initConnection...", "OpenIapStore")
            val ok = module.initConnection(config)
            OpenIapLog.info("OpenIapStore.initConnection: module.initConnection returned: $ok", "OpenIapStore")
            _isConnected.value = ok
            attachPurchaseListeners()
            ok
        } catch (e: Exception) {
            OpenIapLog.error("OpenIapStore.initConnection: Exception", e, "OpenIapStore")
            // A failed setup leaves no client; a refused rebuild keeps the live one.
            if (e is OpenIapError && e !is OpenIapError.DeveloperError) _isConnected.value = false
            setError(e.message)
            throw e
        } finally {
            setLoading { it.initConnection = false }
        }
    }

    /**
     * Initialize the store connection. Must be called before any other IAP API.
     *
     * Convenience overload — calls the config-accepting variant with `null`.
     *
     * @return `true` once the Play Billing client is connected.
     * @throws OpenIapError.MissingCurrentActivity when Horizon has no Activity supplied by
     *   the constructor, [setActivity], or [IapContext.OpenIapProvider].
     * @throws OpenIapError the store's setup failure, such as [OpenIapError.BillingUnavailable]
     *   on a device without a Google account; other failures return `false`.
     *
     * @see <a href="https://openiap.dev/docs/apis/init-connection">init-connection</a>
     */
    suspend fun initConnection(): Boolean {
        OpenIapLog.info("OpenIapStore.initConnection(): Calling initConnection(null)...", "OpenIapStore")
        return initConnection(null)
    }

    /**
     * Close the store connection and release resources.
     *
     * @see <a href="https://openiap.dev/docs/apis/end-connection">https://openiap.dev/docs/apis/end-connection</a>
     */
    val endConnection: MutationEndConnectionHandler = {
        try {
            val ok = module.endConnection()
            detachPurchaseListeners()
            _isConnected.value = false
            pendingRequest.set(null)
            ok
        } catch (e: Exception) {
            setError(e.message)
            throw e
        }
    }


    // -------------------------------------------------------------------------
    // Product Management - Using GraphQL handler pattern
    // -------------------------------------------------------------------------
    /**
     * Retrieve products or subscriptions from Google Play by SKU.
     *
     * @param params [ProductRequest] with `skus` and an optional `type`
     *   ([ProductQueryType.InApp], [ProductQueryType.Subs], or [ProductQueryType.All];
     *   defaults to InApp).
     * @return A [FetchProductsResult] sealed variant — `Products` for InApp,
     *   `Subscriptions` for Subs, mixed list for All.
     * @throws OpenIapError on store rejection (unknown SKU, network failure, not connected).
     *
     * @see <a href="https://openiap.dev/docs/apis/fetch-products">fetch-products</a>
     */
    val fetchProducts: QueryFetchProductsHandler = { request ->
        OpenIapLog.info("fetchProducts called with SKUs: ${request.skus}, type: ${request.type}", "OpenIapStore")
        setLoading { it.fetchProducts = true }
        try {
            OpenIapLog.info("Calling module.fetchProducts", "OpenIapStore")
            val result = module.fetchProducts(request)
            OpenIapLog.info("module.fetchProducts returned: $result", "OpenIapStore")
            val (products, subscriptions) = when (result) {
                is FetchProductsResultProducts ->
                    result.value.orEmpty() to emptyList<ProductSubscription>()
                is FetchProductsResultSubscriptions ->
                    emptyList<Product>() to result.value.orEmpty()
                is FetchProductsResultAll -> {
                    val items = result.value.orEmpty()
                    items.mapNotNull { (it as? ProductOrSubscription.ProductItem)?.value as? ProductAndroid } to
                        items.mapNotNull {
                            (it as? ProductOrSubscription.ProductSubscriptionItem)?.value as? ProductSubscriptionAndroid
                        }
                }
            }
            // A re-fetch replaces entries by id so prices and offers stay current.
            _subscriptions.update { it.upsertById(subscriptions) { sub -> sub.id } }
            val subscriptionProducts = subscriptions
                .filterIsInstance<ProductSubscriptionAndroid>()
                .map { it.toProduct() }
            _products.update { it.upsertById(products + subscriptionProducts) { product -> product.id } }
            result
        } catch (e: Exception) {
            setError(e.message)
            throw e
        } finally {
            setLoading { it.fetchProducts = false }
        }
    }


    // -------------------------------------------------------------------------
    // Purchases / Restore - Using GraphQL handler pattern
    // -------------------------------------------------------------------------
    /**
     * List the owned/available purchases held by Play Billing — non-consumables,
     * active subscriptions, and any pending transactions returned by
     * `BillingClient.queryPurchasesAsync` for INAPP + SUBS. Use this to restore
     * purchases or to recover anything not finished previously. (iOS uses
     * `Transaction.unfinished` / `Transaction.all` semantics; on Android the
     * concept is "owned by the user", not strictly "unfinished".)
     *
     * @param options Optional [PurchaseOptions]. Most fields are iOS-only and ignored
     *   on Android.
     * @return List of [Purchase] currently owned according to Play Billing.
     * @throws OpenIapError when the Play Billing query fails.
     *
     * @see <a href="https://openiap.dev/docs/apis/get-available-purchases">get-available-purchases</a>
     */
    val getAvailablePurchases: QueryGetAvailablePurchasesHandler = { options ->
        OpenIapLog.info("getAvailablePurchases called, module type: ${module.javaClass.simpleName}", "OpenIapStore")
        setLoading { it.restorePurchases = true }
        try {
            OpenIapLog.info("Calling module.getAvailablePurchases(options)", "OpenIapStore")
            val result = module.getAvailablePurchases(options)
            OpenIapLog.info("module.getAvailablePurchases returned ${result.size} purchases", "OpenIapStore")
            _availablePurchases.value = result
            result
        } catch (e: Exception) {
            OpenIapLog.error("getAvailablePurchases exception: ${e.message}", e, "OpenIapStore")
            setError(e.message)
            throw e
        } finally {
            setLoading { it.restorePurchases = false }
        }
    }


    // -------------------------------------------------------------------------
    // Purchase Flow - Using GraphQL handler pattern
    // -------------------------------------------------------------------------
    /**
     * Initiate a purchase flow. The result is delivered via the purchase update listener,
     * NOT through the return value.
     *
     * @param props [RequestPurchaseProps]. Use `request.google.skus` and pass
     *   `subscriptionOffers = [{sku, offerToken}]` for subscriptions.
     * @return The dispatched purchase payload (do not rely on this for the actual outcome).
     * @throws OpenIapError on synchronous rejection (e.g. billing client not ready,
     *   developer error such as missing offerToken on subs).
     *
     * Warning: Event-based. Collect from `purchaseUpdatedListener` / `purchaseErrorListener`
     * (or `OpenIapStore.currentPurchase` and `OpenIapStore.status.lastError` flows) for the
     * final state — there is no `currentError` field; errors live on `status.lastError`.
     *
     * @see <a href="https://openiap.dev/docs/apis/request-purchase">request-purchase</a>
     */
    val requestPurchase: MutationRequestPurchaseHandler = { props ->
        // Refused here, before native admission, so the purchase in flight keeps its flag and pending
        // sku. Like a native refusal, it reaches the error listeners too.
        val skus = OpenIapStorePurchaseRequestResolver.skus(props)
        val sku = skus.firstOrNull()
        val claim = sku?.let {
            claimPurchasing(skus + listOfNotNull(OpenIapStorePurchaseRequestResolver.deferredFromSku(props)))
        }
        if (sku != null && claim == null) {
            val refusal = OpenIapError.PurchaseInProgress().withProductId(sku)
            for (listener in purchaseErrorListeners) runCatching { listener.onPurchaseError(refusal) }
            throw refusal
        }
        val displaced = claim?.let(pendingRequest::getAndSet)

        try {
            module.requestPurchase(props).also { result ->
                // By identity: a listener may already have started the next request for the same SKU.
                if (result is RequestPurchaseResultPurchases && result.value?.isEmpty() == true) {
                    pendingRequest.compareAndSet(claim, null)
                }
            }
        } catch (refusal: OpenIapError.PurchaseInProgress) {
            // The module still had a purchase open: its outcome reports the request this one displaced.
            pendingRequest.compareAndSet(claim, displaced)
            throw refusal
        } finally {
            releasePurchasing(claim)
        }
    }


    /**
     * Complete a purchase transaction. Call after server-side verification.
     * Clears [currentPurchase] when it holds this purchase, as the Apple store does.
     *
     * @param purchase The [PurchaseInput] to finalize.
     * @param isConsumable Pass `true` for consumables (consumes the token so the SKU can be
     *   bought again), `false` for non-consumables and subscriptions (acknowledges only).
     * @throws OpenIapError when the Play Billing finalize call fails.
     *
     * Important: Google auto-refunds Android purchases NOT acknowledged/consumed within 3 days.
     *
     * @see <a href="https://openiap.dev/docs/apis/finish-transaction">finish-transaction</a>
     */
    val finishTransaction: MutationFinishTransactionHandler = { purchaseInput, isConsumable ->
        finishOncePerToken(purchaseInput, isConsumable)
        _currentPurchase.update { if (it?.id == purchaseInput.id) null else it }
    }

    /**
     * Finishes each purchase token once: concurrent callers share one attempt and its failure,
     * and a failure allows a retry. A cancelled attempt is no result, so its waiters run their own.
     * An acknowledged purchase can still be consumed; a consumed one needs no acknowledgement.
     */
    private suspend fun finishOncePerToken(purchase: PurchaseInput, isConsumable: Boolean?) {
        val consume = isConsumable == true
        val key = purchase.purchaseToken?.let { it to consume }
        while (true) {
            val attempt = CompletableDeferred<Unit>()
            val shared = key?.let { (token, _) ->
                finishesByToken[key] ?: finishesByToken[token to true] ?: finishesByToken.putIfAbsent(key, attempt)
            }
            if (shared != null) {
                try {
                    shared.await()
                    return
                } catch (e: CancellationException) {
                    if (!shared.isCancelled) throw e
                    currentCoroutineContext().ensureActive()
                    continue
                }
            }
            try {
                module.finishTransaction(purchase, isConsumable)
                attempt.complete(Unit)
                return
            } catch (e: CancellationException) {
                key?.let { finishesByToken.remove(it, attempt) }
                attempt.cancel()
                throw e
            } catch (e: Exception) {
                key?.let { finishesByToken.remove(it, attempt) }
                attempt.completeExceptionally(e)
                setError(e.message)
                throw e
            }
        }
    }


    // -------------------------------------------------------------------------
    // Subscriptions
    // -------------------------------------------------------------------------
    /**
     * Get details of all currently active subscriptions.
     *
     * @see <a href="https://openiap.dev/docs/apis/get-active-subscriptions">https://openiap.dev/docs/apis/get-active-subscriptions</a>
     */
    suspend fun getActiveSubscriptions(subscriptionIds: List<String>? = null): List<ActiveSubscription> =
        module.getActiveSubscriptions(subscriptionIds)

    suspend fun restorePurchases() = module.restorePurchases()

    suspend fun verifyAppOwnership(options: VerifyAppOwnershipProps? = null): AppOwnershipVerificationResult =
        module.verifyAppOwnership(options)

    /** Verify a purchase with the configured provider. */
    suspend fun verifyPurchaseWithProvider(
        options: VerifyPurchaseWithProviderProps
    ): VerifyPurchaseWithProviderResult = module.verifyPurchaseWithProvider(options)

    /**
     * Check whether the user has any active subscription.
     *
     * @see <a href="https://openiap.dev/docs/apis/has-active-subscriptions">https://openiap.dev/docs/apis/has-active-subscriptions</a>
     */
    suspend fun hasActiveSubscriptions(subscriptionIds: List<String>? = null): Boolean =
        module.hasActiveSubscriptions(subscriptionIds)

    /**
     * Open the platform's subscription management UI.
     *
     * @see <a href="https://openiap.dev/docs/apis/deep-link-to-subscriptions">https://openiap.dev/docs/apis/deep-link-to-subscriptions</a>
     */
    suspend fun deepLinkToSubscriptions(options: DeepLinkOptions) = module.deepLinkToSubscriptions(options)

    // -------------------------------------------------------------------------
    // Billing Programs (Google Play Billing Library 8.2.0+)
    // -------------------------------------------------------------------------
    /**
     * Check whether a billing program (e.g., External Payments) is available.
     *
     * @see <a href="https://openiap.dev/docs/apis/android/is-billing-program-available-android">https://openiap.dev/docs/apis/android/is-billing-program-available-android</a>
     */
    suspend fun isBillingProgramAvailable(program: BillingProgramAndroid): BillingProgramAvailabilityResultAndroid =
        module.isBillingProgramAvailable(program)

    /**
     * Create the reporting payload Google requires after a Developer-Provided Billing transaction (Play Billing 8.3.0+).
     *
     * @see <a href="https://openiap.dev/docs/apis/android/create-billing-program-reporting-details-android">https://openiap.dev/docs/apis/android/create-billing-program-reporting-details-android</a>
     */
    suspend fun createBillingProgramReportingDetails(
        program: BillingProgramAndroid,
        developerBillingType: DeveloperBillingTypeAndroid? = null
    ): BillingProgramReportingDetailsAndroid =
        module.createBillingProgramReportingDetails(program, developerBillingType)

    /**
     * Launch an external content/offer link from inside the Billing Programs flow (Play Billing 8.2.0+).
     *
     * @see <a href="https://openiap.dev/docs/apis/android/launch-external-link-android">https://openiap.dev/docs/apis/android/launch-external-link-android</a>
     */
    suspend fun launchExternalLink(activity: Activity, params: LaunchExternalLinkParamsAndroid): Boolean =
        module.launchExternalLink(activity, params)

    /**
     * Whether this device and storefront may link out to an external purchase.
     *
     * @see <a href="https://openiap.dev/docs/apis/is-external-purchase-link-available">https://openiap.dev/docs/apis/is-external-purchase-link-available</a>
     */
    suspend fun isExternalPurchaseLinkAvailable(): Boolean = module.isExternalPurchaseLinkAvailable()

    /**
     * Show Play's disclosure, open the link only after the user continues, and return the report token.
     *
     * @see <a href="https://openiap.dev/docs/apis/open-external-purchase-link">https://openiap.dev/docs/apis/open-external-purchase-link</a>
     */
    suspend fun openExternalPurchaseLink(
        activity: Activity,
        request: ExternalPurchaseLinkRequest
    ): ExternalPurchaseLinkResult = module.openExternalPurchaseLink(activity, request)

    /**
     * Open the Google Play offer/promo code redemption page (https://play.google.com/redeem)
     * so the user can enter a code. A listener can receive the redeemed purchase while the
     * app has an active billing connection; reconcile available purchases when the app
     * resumes. Does not require the billing client to be initialized.
     *
     * @see <a href="https://openiap.dev/docs/apis/open-redeem-offer-code">https://openiap.dev/docs/apis/open-redeem-offer-code</a>
     */
    suspend fun openRedeemOfferCode(activity: Activity): Boolean =
        module.openRedeemOfferCode(activity)

    /**
     * Fetch Billing Choice display assets for developer-rendered choice screens (Play Billing 9.1.0+).
     *
     * @see <a href="https://openiap.dev/docs/apis/android/get-billing-choice-info-android">https://openiap.dev/docs/apis/android/get-billing-choice-info-android</a>
     */
    suspend fun getBillingChoiceInfo(params: GetBillingChoiceInfoParamsAndroid): BillingChoiceInfoAndroid =
        module.getBillingChoiceInfo(params)

    /**
     * Show the mandatory information dialog before a developer-rendered,
     * in-app Billing Choice screen (Play Billing 9.1.0+).
     *
     * @see <a href="https://openiap.dev/docs/apis/android/show-billing-program-information-dialog-android">https://openiap.dev/docs/apis/android/show-billing-program-information-dialog-android</a>
     */
    suspend fun showBillingProgramInformationDialog(
        activity: Activity,
        params: BillingProgramInformationDialogParamsAndroid
    ): BillingResultAndroid =
        module.showBillingProgramInformationDialog(activity, params)

    suspend fun showAlternativeBillingOnlyInformationDialog(activity: Activity): BillingResultAndroid =
        module.showAlternativeBillingOnlyInformationDialog(activity)

    /**
     * Show Play billing in-app messages such as payment issues or price-change confirmations.
     *
     * @see <a href="https://openiap.dev/docs/apis/android/show-in-app-messages-android">https://openiap.dev/docs/apis/android/show-in-app-messages-android</a>
     */
    suspend fun showInAppMessages(
        activity: Activity,
        params: InAppMessageParamsAndroid? = null
    ): InAppMessageResultAndroid =
        module.showInAppMessages(activity, params)

    /**
     * Enable a billing program for the next connection (8.2.0+; Billing Choice 9.1.0+).
     * This should be called BEFORE initConnection to configure the BillingClient.
     *
     * @param program The billing program to enable
     */
    fun enableBillingProgram(program: BillingProgramAndroid) = module.enableBillingProgram(program)

    // -------------------------------------------------------------------------
    // Event listeners passthrough
    // -------------------------------------------------------------------------
    fun addPurchaseUpdateListener(listener: OpenIapPurchaseUpdateListener) = module.addPurchaseUpdateListener(listener)
    fun removePurchaseUpdateListener(listener: OpenIapPurchaseUpdateListener) = module.removePurchaseUpdateListener(listener)
    fun addPurchaseErrorListener(listener: OpenIapPurchaseErrorListener) {
        purchaseErrorListeners.add(listener)
        module.addPurchaseErrorListener(listener)
    }
    fun removePurchaseErrorListener(listener: OpenIapPurchaseErrorListener) {
        purchaseErrorListeners.remove(listener)
        module.removePurchaseErrorListener(listener)
    }
    fun addUserChoiceBillingListener(listener: dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener) = module.addUserChoiceBillingListener(listener)
    fun removeUserChoiceBillingListener(listener: dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener) = module.removeUserChoiceBillingListener(listener)
    fun addDeveloperProvidedBillingListener(listener: dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener) = module.addDeveloperProvidedBillingListener(listener)
    fun removeDeveloperProvidedBillingListener(listener: dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener) = module.removeDeveloperProvidedBillingListener(listener)
    fun addSubscriptionBillingIssueListener(listener: dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener) = module.addSubscriptionBillingIssueListener(listener)
    fun removeSubscriptionBillingIssueListener(listener: dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener) = module.removeSubscriptionBillingIssueListener(listener)

    // -------------------------------------------------------------------------
    // Status helpers
    // -------------------------------------------------------------------------
    private fun setLoading(block: (LoadingStates) -> Unit) {
        _status.update { it.copy(loadings = it.loadings.copy().also(block)) }
    }

    private fun setError(message: String?) {
        setStatusMessage(
            message = message ?: "Operation failed",
            status = PurchaseResultStatus.Error,
            lastError = message?.let { ErrorData(code = "ERROR", message = it) },
        )
    }

    private fun setStatusMessage(
        message: String,
        status: PurchaseResultStatus,
        productId: String? = null,
        transactionId: String? = null,
        code: String? = null,
        lastError: ErrorData?,
    ) {
        val result = PurchaseResultData(
            productId = productId,
            transactionId = transactionId,
            message = message,
            status = status,
            code = code
        )
        _status.update { it.copy(lastPurchaseResult = result, lastError = lastError) }
    }

    fun postStatusMessage(
        message: String,
        status: PurchaseResultStatus,
        productId: String? = null
    ) {
        setStatusMessage(
            message = message,
            status = status,
            productId = productId,
            lastError = if (status == PurchaseResultStatus.Error) {
                ErrorData(code = "ERROR", message = message)
            } else {
                null
            },
        )
    }

    fun clearStatusMessage() {
        _status.update { it.copy(lastPurchaseResult = null) }
    }

    private class PurchaseClaim(skus: List<String>) {
        // A copy, since the caller may reuse its list while the outcome is pending.
        val skus: List<String> = skus.toList()
        val sku: String get() = skus.first()
        val released = java.util.concurrent.atomic.AtomicBoolean(false)

        /** Whether an event naming [productIds] can be this request's outcome; one naming none can. */
        fun mayOwn(productIds: List<String>): Boolean {
            val named = productIds.filter(String::isNotBlank)
            // Horizon reports a subscription under its SKU plus a `:` term suffix.
            return named.isEmpty() || named.any { id -> skus.any { id == it || id.startsWith("$it:") } }
        }
    }

    /** Flags the first of [skus] as purchasing unless another purchase is already in flight. */
    private fun claimPurchasing(skus: List<String>): PurchaseClaim? {
        var claimed = false
        setLoading {
            claimed = it.purchasing.isEmpty()
            if (claimed) it.purchasing = it.purchasing + skus.first()
        }
        return if (claimed) PurchaseClaim(skus).also(purchaseClaim::set) else null
    }

    /** Ends the request an event naming [productIds] can report, and returns it. */
    private fun endRequestFor(productIds: List<String>): PurchaseClaim? {
        val ended = pendingRequest.get()?.takeIf { it.mayOwn(productIds) } ?: return null
        // Frees only the claim of the request this event ends, so a newer request keeps its flag.
        if (!pendingRequest.compareAndSet(ended, null)) return null
        releasePurchasing(ended)
        return ended
    }

    /** Frees [claim] once, so a late release cannot drop the flag of the request that follows it. */
    private fun releasePurchasing(claim: PurchaseClaim?) {
        if (claim?.released?.compareAndSet(false, true) != true) return
        purchaseClaim.compareAndSet(claim, null)
        setLoading { it.purchasing = it.purchasing - claim.sku }
    }

}

/** Replaces entries whose id is in [updates] and appends the rest; the update wins. */
private fun <T> List<T>.upsertById(updates: List<T>, id: (T) -> String): List<T> {
    val updatesById = updates.associateBy(id)
    val kept = map { updatesById[id(it)] ?: it }
    val existingIds = mapTo(HashSet(), id)
    return kept + updatesById.values.filter { id(it) !in existingIds }
}

// -----------------------------------------------------------------------------
// Status types (aligned with openiap-apple)
// -----------------------------------------------------------------------------
@Suppress("DEPRECATION")
data class IapStatus(
    val loadings: LoadingStates = LoadingStates(),
    val lastPurchaseResult: PurchaseResultData? = null,
    val lastError: ErrorData? = null,
    @Deprecated(NEVER_SET_STATUS_FIELD)
    val currentOperation: IapOperation? = null,
    @Deprecated(NEVER_SET_STATUS_FIELD)
    val operationHistory: List<IapOperation> = emptyList()
) {
    fun isPurchasing(productId: String) = loadings.purchasing.contains(productId)
    val isLoading: Boolean
        get() = loadings.initConnection || loadings.fetchProducts || loadings.restorePurchases || loadings.purchasing.isNotEmpty()
}

data class LoadingStates(
    var initConnection: Boolean = false,
    var fetchProducts: Boolean = false,
    var restorePurchases: Boolean = false,
    var purchasing: Set<String> = emptySet()
)

data class PurchaseResultData(
    val productId: String?,
    val transactionId: String?,
    val message: String,
    val status: PurchaseResultStatus = PurchaseResultStatus.Success,
    val code: String? = null,
    val timestamp: Long = System.currentTimeMillis()
)

enum class PurchaseResultStatus { Success, Info, Error }

data class ErrorData(
    val code: String,
    val message: String,
    val productId: String? = null,
    val timestamp: Long = System.currentTimeMillis()
)

private const val NEVER_SET_STATUS_FIELD =
    "OpenIapStore never sets this; it will be removed in the next major release."

@Deprecated(NEVER_SET_STATUS_FIELD)
@Suppress("DEPRECATION")
data class IapOperation(
    val type: IapOperationType,
    val productId: String? = null,
    val timestamp: Long = System.currentTimeMillis(),
    val result: IapOperationResult? = null
)

@Deprecated(NEVER_SET_STATUS_FIELD)
enum class IapOperationType {
    InitConnection,
    EndConnection,
    FetchProducts,
    RequestPurchase,
    FinishTransaction,
    RestorePurchases,
    ValidateReceipt,
}

@Deprecated(NEVER_SET_STATUS_FIELD)
sealed class IapOperationResult {
    object Success : IapOperationResult()
    data class Failure(val message: String) : IapOperationResult()
    object Cancelled : IapOperationResult()
}

private val storeAliases = mapOf(
    "google" to "play",
    "gplay" to "play",
    "googleplay" to "play",
    "google-play" to "play",
    "gms" to "play",
    "meta" to "horizon",
    "quest" to "horizon",
    "fire" to "amazon",
    "fireos" to "amazon",
    "fire-os" to "amazon",
)

/**
 * The store is fixed by the linked flavor; [store] only checks the caller's expectation.
 * Horizon reads its app id from manifest meta-data, so [appId] is accepted for source
 * compatibility and otherwise unused.
 */
private fun buildModule(context: Context, store: String?, appId: String?): OpenIapProtocol {
    val factory = OpenIapProvider.factory(context)
    val linked = factory.storeId
    val requested = store?.trim()?.lowercase(java.util.Locale.ROOT)?.let { storeAliases[it] ?: it }
    if (requested != null && requested != linked) {
        OpenIapLog.warn(
            "Requested store '$store' but this binary links the $linked flavor; using $linked",
            "OpenIapStore",
        )
    }
    if (appId != null) {
        OpenIapLog.debug("Horizon app id comes from AndroidManifest meta-data; constructor value ignored", "OpenIapStore")
    }
    OpenIapLog.info("Linked Android store = $linked", "OpenIapStore")
    return OpenIapProvider.create(context, factory)
}
