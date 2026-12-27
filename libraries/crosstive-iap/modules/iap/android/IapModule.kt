package io.github.hyodotdev.crosstive.iap

import android.app.Activity
import android.content.pm.PackageManager
import dev.hyo.openiap.BillingProgramAndroid
import dev.hyo.openiap.BillingProgramInformationDialogParamsAndroid
import dev.hyo.openiap.DeepLinkOptions
import dev.hyo.openiap.DeveloperBillingTypeAndroid
import dev.hyo.openiap.ExternalPurchaseLinkRequest
import dev.hyo.openiap.FetchProductsResultAll
import dev.hyo.openiap.FetchProductsResultProducts
import dev.hyo.openiap.FetchProductsResultSubscriptions
import dev.hyo.openiap.GetBillingChoiceInfoParamsAndroid
import dev.hyo.openiap.InAppMessageParamsAndroid
import dev.hyo.openiap.InitConnectionConfig
import dev.hyo.openiap.LaunchExternalLinkParamsAndroid
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.OpenIapProvider
import dev.hyo.openiap.ProductRequest
import dev.hyo.openiap.PurchaseAndroid
import dev.hyo.openiap.PurchaseOptions
import dev.hyo.openiap.RequestPurchaseProps
import dev.hyo.openiap.RequestPurchaseResultPurchase
import dev.hyo.openiap.RequestPurchaseResultPurchases
import dev.hyo.openiap.VerifyAppOwnershipProps
import dev.hyo.openiap.VerifyPurchaseProps
import dev.hyo.openiap.VerifyPurchaseWithProviderProps
import dev.hyo.openiap.helpers.OpenIapFirstPurchaseNotice
import dev.hyo.openiap.helpers.finishPurchaseToken
import dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener
import dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener
import dev.hyo.openiap.utils.redeemOfferCode
import io.github.hyodotdev.crosstive.Broadcast
import io.github.hyodotdev.crosstive.Crosstive
import io.github.hyodotdev.crosstive.Json
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicReference

/**
 * Hands OpenIAP's JSON forms to JavaScript and back. Purchase rules live in
 * openiap-google and in the package's TypeScript, not here.
 */
class IapModule : IapSpec {
    private val updates = Broadcast<Json>(waits = true)
    private val errors = Broadcast<Json>(waits = true)
    private val billingIssues = Broadcast<Json>(waits = true)
    private val userChoices = Broadcast<Json>(waits = true)
    private val developerBilling = Broadcast<Json>(waits = true)

    private val lazyStore = lazy {
        OpenIapProvider.create(Crosstive.applicationContext).apply {
            addPurchaseUpdateListener(OpenIapPurchaseUpdateListener { updates.send(Json.from(it.toJson())) })
            addPurchaseErrorListener(OpenIapPurchaseErrorListener { errors.send(Json.from(it.toJSON())) })
            addSubscriptionBillingIssueListener(
                OpenIapSubscriptionBillingIssueListener { billingIssues.send(Json.from(it.toJson())) }
            )
            addUserChoiceBillingListener(
                OpenIapUserChoiceBillingListener { userChoices.send(Json.from(it.toJson())) }
            )
            addDeveloperProvidedBillingListener(
                OpenIapDeveloperProvidedBillingListener { developerBilling.send(Json.from(it.toJson())) }
            )
        }
    }
    private val store by lazyStore

    // A connection must not open while the previous one closes.
    private val connection = Mutex()

    override fun javaScriptStopped() {
        forgetEvents()
        Crosstive.scope.launch(Dispatchers.Main) { runCatching { disconnect() } }
    }

    // Crosstive forgets a paused activity, which can still show a purchase.
    private var lastActivity = WeakReference<Activity>(null)

    private val currentActivity: Activity?
        get() {
            Crosstive.currentActivity?.let { lastActivity = WeakReference(it) }
            return lastActivity.get()?.takeUnless { it.isFinishing || it.isDestroyed }
        }

    // Connection

    override suspend fun initConnection(config: Json) = run(
        OpenIapError.InitConnection.CODE,
        // `developer-error` here tells useIAP that the store kept a live connection.
        wrongArgument = OpenIapError.InitConnection.CODE,
    ) {
        connection.withLock {
            // Parsed first, so a wrong config leaves a live connection alone.
            val parsed = config.fieldsOrNull()?.let(InitConnectionConfig::fromJson)
            // Meta Horizon needs the activity before it connects.
            currentActivity?.let(store::setActivity)
            if (!store.initConnection(parsed)) {
                throw OpenIapError.InitConnection.forProvider(Crosstive.applicationContext)
            }
            true
        }
    }

    override suspend fun endConnection() = run(OpenIapError.ServiceDisconnected.CODE) { disconnect() }

    private suspend fun disconnect() = connection.withLock {
        try {
            !lazyStore.isInitialized() || store.endConnection()
        } finally {
            forgetEvents()
        }
    }

    // Events of a closed connection must not reach the next one.
    private fun forgetEvents() {
        listOf(updates, errors, billingIssues, userChoices, developerBilling).forEach { events ->
            events.forget { true }
        }
    }

    // Products and purchases

    override suspend fun fetchProducts(request: Json) = run(OpenIapError.QueryProduct.CODE) {
        val products = when (val result = store.fetchProducts(required(ProductRequest.fromJson(request.fields())))) {
            is FetchProductsResultAll -> result.value.orEmpty().map { it.toJson() }
            is FetchProductsResultProducts -> result.value.orEmpty().map { it.toJson() }
            is FetchProductsResultSubscriptions -> result.value.orEmpty().map { it.toJson() }
        }
        Json.from(products)
    }

    override suspend fun requestPurchase(request: Json) = run(OpenIapError.PurchaseFailed.CODE) {
        val props = RequestPurchaseProps.fromJson(request.fields())
        store.setActivity(currentActivity)
        // The store returns nothing for a failed request and sends the reason to its
        // listeners first. Reject with it, as iOS does.
        val failure = AtomicReference<OpenIapError>()
        val listener = OpenIapPurchaseErrorListener { error ->
            // Another request was refused; this one goes on.
            if (error !is OpenIapError.PurchaseInProgress) failure.set(error)
        }
        store.addPurchaseErrorListener(listener)
        val purchases = try {
            when (val result = store.requestPurchase(props)) {
                is RequestPurchaseResultPurchase -> listOfNotNull(result.value)
                is RequestPurchaseResultPurchases -> result.value.orEmpty()
                null -> emptyList()
            }
        } finally {
            store.removePurchaseErrorListener(listener)
        }
        if (purchases.isEmpty()) failure.get()?.let { throw it }
        Json.from(purchases.map { it.toJson() })
    }

    override suspend fun finishTransaction(purchase: Json, isConsumable: Boolean) =
        run(OpenIapError.DeveloperError.CODE) {
            store.finishTransaction(PurchaseAndroid.fromJson(purchase.fields()), isConsumable)
        }

    override suspend fun acknowledgePurchaseAndroid(purchaseToken: String) = run {
        store.finishPurchaseToken(purchaseToken, isConsumable = false)
    }

    override suspend fun consumePurchaseAndroid(purchaseToken: String) = run {
        store.finishPurchaseToken(purchaseToken, isConsumable = true)
    }

    override suspend fun restorePurchases() = run { store.restorePurchases() }

    override suspend fun getAvailablePurchases(options: Json) = run {
        Json.from(store.getAvailablePurchases(PurchaseOptions.fromJson(options.fields())).map { it.toJson() })
    }

    override suspend fun getActiveSubscriptions(subscriptionIds: List<String>?) = run {
        Json.from(store.getActiveSubscriptions(subscriptionIds).map { it.toJson() })
    }

    override suspend fun hasActiveSubscriptions(subscriptionIds: List<String>?) = run {
        store.hasActiveSubscriptions(subscriptionIds)
    }

    override suspend fun getStorefront() = run { store.getStorefront() }

    override suspend fun deepLinkToSubscriptions(options: Json) = run {
        store.deepLinkToSubscriptions(DeepLinkOptions.fromJson(options.fields()))
    }

    override suspend fun openRedeemOfferCode() = run {
        Json.from(redeemOfferCode(store, currentActivity)?.toJson())
    }

    override suspend fun claimFirstPurchaseNotice() = run {
        OpenIapFirstPurchaseNotice.claim(Crosstive.applicationContext)
    }

    // External purchase links

    override suspend fun isExternalPurchaseLinkAvailable() = run { store.isExternalPurchaseLinkAvailable() }

    override suspend fun openExternalPurchaseLink(request: Json) = run {
        val link = required(ExternalPurchaseLinkRequest.fromJson(request.fields()))
        Json.from(store.openExternalPurchaseLink(activity(), link).toJson())
    }

    // Verification

    override suspend fun verifyPurchase(options: Json) = run(OpenIapError.VerificationFailed.CODE) {
        Json.from(store.verifyPurchase(VerifyPurchaseProps.fromJson(options.fields())).toJson())
    }

    override suspend fun verifyPurchaseWithProvider(options: Json) = run(OpenIapError.VerificationFailed.CODE) {
        val props = required(VerifyPurchaseWithProviderProps.fromJson(options.fields()))
        val iapkit = props.iapkit?.let { if (it.apiKey.isNullOrBlank()) it.copy(apiKey = appIapkitKey()) else it }
        Json.from(store.verifyPurchaseWithProvider(props.copy(iapkit = iapkit)).toJson())
    }

    /** The key that `android.metaData` in crosstive.json gives the whole app. */
    private fun appIapkitKey(): String? {
        val context = Crosstive.applicationContext
        return context.packageManager
            .getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
            .metaData?.getString("dev.iapkit.API_KEY")
    }

    override suspend fun verifyAppOwnership(options: Json) = run {
        Json.from(store.verifyAppOwnership(VerifyAppOwnershipProps.fromJson(options.fields())).toJson())
    }

    // Google Play billing programs

    override suspend fun isBillingProgramAvailableAndroid(program: String) = run {
        Json.from(store.isBillingProgramAvailable(BillingProgramAndroid.fromJsonStrict(program)).toJson())
    }

    override suspend fun createBillingProgramReportingDetailsAndroid(
        program: String,
        developerBillingType: String?,
    ) = run {
        val details = store.createBillingProgramReportingDetails(
            BillingProgramAndroid.fromJsonStrict(program),
            developerBillingType?.let(DeveloperBillingTypeAndroid::fromJsonStrict),
        )
        Json.from(details.toJson())
    }

    override suspend fun getBillingChoiceInfoAndroid(params: Json) = run {
        Json.from(store.getBillingChoiceInfo(GetBillingChoiceInfoParamsAndroid.fromJson(params.fields())).toJson())
    }

    override suspend fun launchExternalLinkAndroid(params: Json) = run {
        val link = required(LaunchExternalLinkParamsAndroid.fromJson(params.fields()))
        store.launchExternalLink(activity(), link)
    }

    override suspend fun showAlternativeBillingOnlyInformationDialogAndroid() = run {
        Json.from(store.showAlternativeBillingOnlyInformationDialog(activity()).toJson())
    }

    override suspend fun showBillingProgramInformationDialogAndroid(params: Json) = run {
        val dialog = required(BillingProgramInformationDialogParamsAndroid.fromJson(params.fields()))
        Json.from(store.showBillingProgramInformationDialog(activity(), dialog).toJson())
    }

    override suspend fun showInAppMessagesAndroid(params: Json) = run {
        val messages = InAppMessageParamsAndroid.fromJson(params.fields())
        Json.from(store.showInAppMessages(activity(), messages).toJson())
    }

    // Events

    override fun purchaseUpdated() = updates.flow

    override fun purchaseError() = errors.flow

    override fun subscriptionBillingIssue() = billingIssues.flow

    override fun userChoiceBillingAndroid() = userChoices.flow

    override fun developerProvidedBillingAndroid() = developerBilling.flow

    /** Runs one operation; a failure becomes the JSON form of a `PurchaseError`. */
    private suspend fun <T> run(
        fallback: String = OpenIapError.ServiceUnavailable.CODE,
        wrongArgument: String = OpenIapError.DeveloperError.CODE,
        body: suspend () -> T,
    ): T = withContext(Dispatchers.Main) {
        try {
            body()
        } catch (error: CancellationException) {
            throw error
        } catch (error: OpenIapError) {
            throw IapError.Failed(Json.from(error.toJSON()))
        } catch (error: Exception) {
            // OpenIAP's `fromJson` rejects a wrong argument this way.
            val code = if (error is IllegalArgumentException) wrongArgument else fallback
            val message = error.message ?: OpenIapError.defaultMessage(code)
            throw IapError.Failed(Json.from(mapOf("code" to code, "message" to message, "platform" to "android")))
        }
    }

    private fun activity(): Activity = currentActivity ?: throw OpenIapError.MissingCurrentActivity

    private fun <T : Any> required(value: T?): T =
        requireNotNull(value) { "The request misses a required field" }

    private fun Json.fields(): Map<String, Any?> = fieldsOrNull().orEmpty()

    @Suppress("UNCHECKED_CAST")
    private fun Json.fieldsOrNull() = toAny() as? Map<String, Any?>
}
