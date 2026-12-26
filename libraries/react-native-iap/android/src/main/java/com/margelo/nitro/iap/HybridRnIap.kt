package com.margelo.nitro.iap

import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.NullType
import com.margelo.nitro.core.Promise
import dev.hyo.openiap.AndroidSubscriptionOfferInput as OpenIapAndroidSubscriptionOfferInput
import dev.hyo.openiap.DeepLinkOptions as OpenIapDeepLinkOptions
import dev.hyo.openiap.FetchProductsResult
import dev.hyo.openiap.FetchProductsResultAll
import dev.hyo.openiap.FetchProductsResultProducts
import dev.hyo.openiap.FetchProductsResultSubscriptions
import dev.hyo.openiap.PurchaseError as OpenIapPurchaseError
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.OpenIapProvider
import dev.hyo.openiap.OpenIapProtocol
import dev.hyo.openiap.ProductAndroid
import dev.hyo.openiap.ProductQueryType
import dev.hyo.openiap.ProductRequest
import dev.hyo.openiap.ProductSubscriptionAndroid
import dev.hyo.openiap.ProductCommon
import dev.hyo.openiap.ProductType as OpenIapProductType
import dev.hyo.openiap.Purchase as OpenIapPurchase
import dev.hyo.openiap.PurchaseAndroid
import dev.hyo.openiap.RequestPurchaseAndroidProps
import dev.hyo.openiap.RequestPurchaseProps
import dev.hyo.openiap.RequestPurchasePropsByPlatforms
import dev.hyo.openiap.RequestPurchaseResultPurchase
import dev.hyo.openiap.RequestPurchaseResultPurchases
import dev.hyo.openiap.RequestSubscriptionAndroidProps
import dev.hyo.openiap.RequestSubscriptionPropsByPlatforms
import dev.hyo.openiap.SubResponseCodeAndroid as OpenIapSubResponseCodeAndroid
import dev.hyo.openiap.SubscriptionProductReplacementParamsAndroid as OpenIapSubscriptionProductReplacementParams
import dev.hyo.openiap.SubscriptionReplacementModeAndroid as OpenIapSubscriptionReplacementMode
import dev.hyo.openiap.VerifyPurchaseGoogleOptions
import dev.hyo.openiap.VerifyPurchaseHorizonOptions
import dev.hyo.openiap.VerifyPurchaseProps
import dev.hyo.openiap.VerifyPurchaseResultAndroid
import dev.hyo.openiap.VerifyPurchaseResultHorizon
import dev.hyo.openiap.InitConnectionConfig as OpenIapInitConnectionConfig
import dev.hyo.openiap.helpers.finishPurchaseToken
import dev.hyo.openiap.listener.OpenIapConnectionStateListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener
import dev.hyo.openiap.BillingChoiceImageLayoutAndroid as OpenIapBillingChoiceImageLayout
import dev.hyo.openiap.BillingChoiceScreenTypeAndroid as OpenIapBillingChoiceScreenType
import dev.hyo.openiap.BillingProgramInformationDialogParamsAndroid as OpenIapBillingProgramInformationDialogParams
import dev.hyo.openiap.BillingProgramAndroid as OpenIapBillingProgramAndroid
import dev.hyo.openiap.DeveloperBillingTypeAndroid as OpenIapDeveloperBillingType
import dev.hyo.openiap.DeveloperBillingLaunchModeAndroid as OpenIapDeveloperBillingLaunchMode
import dev.hyo.openiap.DeveloperBillingOptionParamsAndroid as OpenIapDeveloperBillingOptionParams
import dev.hyo.openiap.GetBillingChoiceInfoParamsAndroid as OpenIapGetBillingChoiceInfoParams
import dev.hyo.openiap.InAppMessageCategoryAndroid as OpenIapInAppMessageCategory
import dev.hyo.openiap.InAppMessageParamsAndroid as OpenIapInAppMessageParams
import dev.hyo.openiap.InAppMessageResponseCodeAndroid as OpenIapInAppMessageResponseCode
import dev.hyo.openiap.LaunchExternalLinkParamsAndroid as OpenIapLaunchExternalLinkParams
import dev.hyo.openiap.ExternalLinkLaunchModeAndroid as OpenIapExternalLinkLaunchMode
import dev.hyo.openiap.ExternalLinkTypeAndroid as OpenIapExternalLinkType
import dev.hyo.openiap.ExternalPurchaseLinkRequest as OpenIapExternalPurchaseLinkRequest
import dev.hyo.openiap.ExternalPurchaseLinkStatus as OpenIapExternalPurchaseLinkStatus
import dev.hyo.openiap.IapPlatform as OpenIapPlatform
import dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener
import dev.hyo.openiap.helpers.OpenIapFirstPurchaseNotice
import dev.hyo.openiap.store.OpenIapStore
import dev.hyo.openiap.utils.redeemOfferCode
import java.io.PrintStream
import java.io.PrintWriter
import java.util.Locale
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

internal fun mapSubResponseCode(
    code: OpenIapSubResponseCodeAndroid?
): SubResponseCodeAndroid? = when (code) {
    null -> null
    OpenIapSubResponseCodeAndroid.NoApplicableSubResponseCode ->
        SubResponseCodeAndroid.NO_APPLICABLE_SUB_RESPONSE_CODE
    OpenIapSubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds ->
        SubResponseCodeAndroid.PAYMENT_DECLINED_DUE_TO_INSUFFICIENT_FUNDS
    OpenIapSubResponseCodeAndroid.UserIneligible ->
        SubResponseCodeAndroid.USER_INELIGIBLE
}

/** Sends only PurchaseError JSON through fbjni while retaining the native cause. */
class OpenIapException internal constructor(
    internal val purchaseError: OpenIapPurchaseError,
    cause: Throwable? = null,
) : Exception(cause) {
    override val message: String
        get() = serializePurchaseError(purchaseError)

    override fun toString(): String = message

    override fun printStackTrace(stream: PrintStream) = stream.println(message)

    override fun printStackTrace(writer: PrintWriter) = writer.println(message)

    override fun fillInStackTrace(): Throwable {
        // The cause retains the native frames; the wrapper needs none.
        return this
    }
}

internal fun parseOpenIapError(err: Throwable): OpenIapError {
    var cause: Throwable? = err
    while (cause != null) {
        if (cause is OpenIapError) return cause
        cause = cause.cause
    }

    cause = err
    while (cause != null) {
        val message = cause.message ?: ""
        when {
            message.contains("not prepared", ignoreCase = true) ||
                message.contains("not initialized", ignoreCase = true) -> return OpenIapError.NotPrepared
            message.contains("developer error", ignoreCase = true) ||
                message.contains("activity not available", ignoreCase = true) -> return OpenIapError.DeveloperError()
            message.contains("network", ignoreCase = true) -> return OpenIapError.NetworkError
            message.contains("service unavailable", ignoreCase = true) ||
                message.contains("billing unavailable", ignoreCase = true) -> return OpenIapError.ServiceUnavailable()
        }
        cause = cause.cause
    }
    return OpenIapError.ServiceUnavailable()
}

internal fun normalizeAvailablePurchasesType(type: NitroAvailablePurchasesAndroidType?): String? =
    when (type) {
        NitroAvailablePurchasesAndroidType.IN_APP -> "in-app"
        NitroAvailablePurchasesAndroidType.SUBS -> "subs"
        null -> null
    }

internal fun rejectDisconnectedPurchase(
    isInitialized: Boolean,
    sendError: (OpenIapError) -> Unit,
): Boolean {
    if (isInitialized) return false
    sendError(OpenIapError.NotPrepared)
    return true
}

internal suspend fun endRnConnectionWithCleanup(
    endConnection: suspend () -> Boolean,
    cleanup: () -> Unit,
): Boolean {
    val result = endConnection()
    cleanup()
    return result
}

internal suspend fun endRnConnectionOrReset(
    provider: Lazy<*>,
    endConnection: suspend () -> Boolean,
    cleanup: () -> Unit,
): Boolean {
    if (!provider.isInitialized()) {
        cleanup()
        return true
    }
    return endRnConnectionWithCleanup(endConnection, cleanup)
}

internal fun mapEndConnectionError(error: Exception): OpenIapError =
    error as? OpenIapError ?: OpenIapError.ServiceDisconnected(error.message)

internal fun mapInitConnectionError(error: Exception, context: Context?): OpenIapError =
    error as? OpenIapError ?: (context?.let { OpenIapError.InitConnection.forProvider(it) } ?: OpenIapError.InitConnection)

/** The JS-facing error for a failed native initConnection; the native error stays as its cause. */
internal fun nativeInitFailure(err: Exception, context: Context?): OpenIapException {
    val error = mapInitConnectionError(err, context)
    return OpenIapException(
        toPurchaseError(
            error = error,
            debugMessage = err.message,
            messageOverride = err.message
        ),
        cause = error,
    )
}

internal fun toPurchaseError(
    error: OpenIapError,
    productId: String? = null,
    debugMessage: String? = null,
    messageOverride: String? = null
): OpenIapPurchaseError {
    val code = OpenIapError.Companion.toCode(error)
    val message = messageOverride?.takeIf { it.isNotBlank() }
        ?: error.message.takeIf { it.isNotBlank() }
        ?: OpenIapError.Companion.defaultMessage(code)
    val errorMap = error.toJSON().toMutableMap()
    errorMap["code"] = code
    errorMap["message"] = message
    errorMap["productId"] = productId
        ?: errorMap["productId"] as? String
        ?: when (error) {
            is OpenIapError.ProductNotFound -> error.productId
            is OpenIapError.SkuNotFound -> error.sku
            else -> null
        }
    errorMap["debugMessage"] = debugMessage ?: errorMap["debugMessage"] as? String ?: error.message

    return OpenIapPurchaseError.fromJson(errorMap)
}

private fun serializePurchaseError(error: OpenIapPurchaseError): String = try {
    JSONObject(error.toJson().filter { (key, value) -> key != "__typename" && value != null }).toString()
} catch (_: Exception) {
    "${error.code.rawValue}: ${error.message}"
}

/** openiap-google refuses a rebuild during a purchase and keeps the live client. */
internal fun isRefusedRebuild(error: Throwable): Boolean =
    generateSequence(error) { it.cause }.any { it is OpenIapError.DeveloperError }

/** Whether initConnection left the store connected, as the connection queue reports it. */
internal class ConnectionReadiness {
    @Volatile
    var isInitialized = false

    fun committed(connected: Boolean) {
        isInitialized = connected
    }

    /** A refused rebuild keeps the live client; any other failure leaves the store disconnected. */
    fun failed(error: Throwable) {
        isInitialized = isInitialized && isRefusedRebuild(error)
    }
}

/**
 * Removes the singleton JS fan-out listener without relying on callback identity.
 * Nitro creates a fresh Kotlin callback wrapper for each bridge invocation, so
 * the wrapper received by remove is not equal to the one received by add.
 */
internal fun <T> removeSingletonBridgeListener(
    registeredListeners: MutableList<T>,
    @Suppress("UNUSED_PARAMETER") removalWrapper: T,
) {
    synchronized(registeredListeners) {
        registeredListeners.clear()
    }
}

internal fun requireValidSubscriptionOffers(
    offers: Array<AndroidSubscriptionOfferInput>?,
): List<OpenIapAndroidSubscriptionOfferInput> {
    require(offers.orEmpty().all { it.sku.isNotBlank() && it.offerToken.isNotBlank() }) {
        "Every subscription offer must include non-empty sku and offerToken strings"
    }
    return offers.orEmpty().map { offer ->
        OpenIapAndroidSubscriptionOfferInput(
            sku = offer.sku,
            offerToken = offer.offerToken,
        )
    }
}

internal fun requireMatchingPurchaseOptions(
    type: ProductQueryType,
    hasSubscriptionOffers: Boolean,
    hasSubscriptionReplacementParams: Boolean,
    purchaseToken: String?,
    originalExternalTransactionId: String?,
    offerToken: String?,
) {
    when (type) {
        ProductQueryType.InApp -> require(
            !hasSubscriptionOffers &&
                !hasSubscriptionReplacementParams &&
                purchaseToken == null &&
                originalExternalTransactionId == null,
        ) { "Subscription options require product type subs" }
        ProductQueryType.Subs -> require(offerToken == null) {
            "offerToken requires product type in-app"
        }
        ProductQueryType.All -> throw IllegalArgumentException(
            "Product type all is only supported for product queries"
        )
    }
}

internal inline fun <T> catchNonCancellation(
    block: () -> T,
    onFailure: (Exception) -> T,
): T = try {
    block()
} catch (error: CancellationException) {
    throw error
} catch (error: Exception) {
    onFailure(error)
}

/**
 * Bound for the pending purchase-event queues, matching expo-iap's
 * ExpoIapHelper.MAX_BUFFERED_EVENTS. Oldest entries are dropped on overflow.
 */
private const val MAX_PENDING_EVENTS = 200

class HybridRnIap : HybridRnIapSpec() {
    private companion object {
        val connectionOwner = ConnectionOwner()
    }

    // Get ReactApplicationContext lazily from NitroModules
    private val context: ReactApplicationContext by lazy {
        NitroModules.applicationContext as ReactApplicationContext
    }

    // OpenIAP backend + local cache for product types
    private val openIapLazy: Lazy<OpenIapProtocol> = lazy { OpenIapProvider.create(context) }
    private val openIap: OpenIapProtocol get() = openIapLazy.value
    private val connectionCloser = ConnectionCloser { openIap.endConnection() }
    private val productTypeBySku = mutableMapOf<String, String>()

    // Event listeners
    private val purchaseUpdatedListeners = TokenizedListenerRegistry<(NitroPurchase) -> Unit>()
    private val purchaseErrorListeners = mutableListOf<(NitroPurchaseResult) -> Unit>()

    // Purchase updates and errors queue here while no bridge listener is attached
    // (#166), like expo-iap's ExpoIapHelper.emitOrQueue: events fired during
    // initConnection before JS attaches (e.g. the already-owned recovery
    // republish) or while every screen is unmounted. The next registration
    // flushes them FIFO from a listener snapshot, so a listener added mid-flush
    // gets only later events. endConnection clears the queues; unmount/remount
    // keeps them, because useIAP keeps the connection open across screens.
    private val pendingPurchaseUpdates = PendingEventBuffer<NitroPurchase>(MAX_PENDING_EVENTS) {
        RnIapLog.warn("pendingPurchaseUpdates overflow; dropping oldest")
    }
    private val pendingPurchaseErrors = PendingEventBuffer<NitroPurchaseResult>(MAX_PENDING_EVENTS) {
        RnIapLog.warn("pendingPurchaseErrors overflow; dropping oldest")
    }
    private val promotedProductListenersIOS = mutableListOf<(NitroProduct) -> Unit>()
    private val userChoiceBillingListenersAndroid = mutableListOf<(UserChoiceBillingDetails) -> Unit>()
    private val developerProvidedBillingListenersAndroid = mutableListOf<(DeveloperProvidedBillingDetailsAndroid) -> Unit>()
    private val subscriptionBillingIssueListeners = mutableListOf<(NitroPurchase) -> Unit>()
    private var listenersAttached = false
    private val readiness = ConnectionReadiness()
    private val connectionLifecycleQueue = ConnectionLifecycleQueue()
    
    // Variant wrapper helpers shared by the generated Nitrogen bindings.
    private fun String?.wrapVariant(): Variant_NullType_String? = this?.let { Variant_NullType_String.Second(it) }
    private fun Double?.wrapVariant(): Variant_NullType_Double? = this?.let { Variant_NullType_Double.Second(it) }
    private fun Boolean?.wrapVariant(): Variant_NullType_Boolean? = this?.let { Variant_NullType_Boolean.Second(it) }
    private fun List<String>?.wrapVariant(): Variant_NullType_Array_String_? =
        this?.let { Variant_NullType_Array_String_.Second(it.toTypedArray()) }
    private fun dev.hyo.openiap.PendingPurchaseUpdateAndroid?.wrapVariant(): Variant_NullType_PendingPurchaseUpdateAndroid? =
        this?.let {
            Variant_NullType_PendingPurchaseUpdateAndroid.Second(
                PendingPurchaseUpdateAndroid(
                    products = it.products.toTypedArray(),
                    purchaseToken = it.purchaseToken
                )
            )
        }
    private fun Variant_NullType_String?.unwrapString(): String? = (this as? Variant_NullType_String.Second)?.value
    private fun Variant_NullType_Double?.unwrapDouble(): Double? = (this as? Variant_NullType_Double.Second)?.value
    private fun Variant_NullType_Boolean?.unwrapBool(): Boolean? = (this as? Variant_NullType_Boolean.Second)?.value

    // Connection methods
    override fun initConnection(config: Variant_NullType_InitConnectionConfig?): Promise<Boolean> {
        val configValue = (config as? Variant_NullType_InitConnectionConfig.Second)?.value
        val order = connectionOwner.nextOrder()
        val performInit: suspend () -> Boolean = initOperation@{
            RnIapLog.payload("initConnection", configValue)
            // A reload can replace this runtime while the request waits in the queue.
            if (!connectionOwner.claim(this, order) { closeReplacedConnection("endConnection.reload") }) {
                throw replacedByReload()
            }

            // Set the Activity before initConnection: Horizon's OVRPlatform init needs it
            // for the right returnComponent.
            // https://github.com/meta-quest/Meta-Spatial-SDK-Samples/issues/82#issuecomment-3452577530
            try {
                withContext(Dispatchers.Main) {
                    runCatching { context.currentActivity }
                        .onSuccess { activity ->
                            if (activity != null) {
                                RnIapLog.debug("Activity available: ${activity.javaClass.name}")
                                openIap.setActivity(activity)
                            } else {
                                RnIapLog.warn("Activity is null during initConnection")
                            }
                        }
                        .onFailure {
                            RnIapLog.warn("Activity not available during initConnection")
                        }
                }
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                val error = mapInitConnectionError(err, context)
                val errorMessage = err.message ?: err.javaClass.name
                RnIapLog.failure("initConnection.setActivity", err)
                throw OpenIapException(
                    toPurchaseError(
                        error = error,
                        debugMessage = errorMessage,
                        messageOverride = "Failed to set activity: $errorMessage"
                    )
                )
            }

            try {
                if (!listenersAttached) {
                    RnIapLog.payload("listeners.attach", null)
                    // Service drop: clear the cached flag so requestPurchase fails
                    // fast (#408). JS still learns of it only from the next call.
                    openIap.addConnectionStateListener(
                        OpenIapConnectionStateListener {
                            readiness.isInitialized = false
                            RnIapLog.warn(
                                "billing service disconnected; connection must be re-initialized"
                            )
                        }
                    )
                    openIap.addPurchaseUpdateListener(OpenIapPurchaseUpdateListener { p ->
                        runCatching {
                            RnIapLog.result(
                                "purchaseUpdatedListener",
                                mapOf("productId" to p.productId)
                            )
                            sendPurchaseUpdate(convertToNitroPurchase(p))
                        }.onFailure { RnIapLog.failure("purchaseUpdatedListener", it) }
                    })
                    openIap.addPurchaseErrorListener(OpenIapPurchaseErrorListener { e ->
                        val code = OpenIapError.toCode(e)
                        val message = e.message
                        runCatching {
                            RnIapLog.result(
                                "purchaseErrorListener",
                                mapOf("code" to code, "message" to message)
                            )
                            sendPurchaseError(toErrorResult(e))
                        }.onFailure { RnIapLog.failure("purchaseErrorListener", it) }
                    })
                    openIap.addUserChoiceBillingListener(OpenIapUserChoiceBillingListener { details ->
                        runCatching {
                            RnIapLog.result(
                                "userChoiceBillingListener",
                                mapOf("products" to details.products, "token" to details.externalTransactionToken)
                            )
                            val nitroDetails = UserChoiceBillingDetails(
                                externalTransactionToken = details.externalTransactionToken,
                                originalExternalTransactionId = details.originalExternalTransactionId.wrapVariant(),
                                productDetailsAndroid = details.productDetailsAndroid?.map { product ->
                                    DeveloperProvidedBillingProductAndroid(
                                        id = product.id,
                                        offerToken = product.offerToken.wrapVariant(),
                                        type = when (product.type) {
                                            OpenIapProductType.InApp -> ProductType.IN_APP
                                            OpenIapProductType.Subs -> ProductType.SUBS
                                        }
                                    )
                                }?.toTypedArray()?.let {
                                    Variant_NullType_Array_DeveloperProvidedBillingProductAndroid_.Second(it)
                                },
                                products = details.products.toTypedArray()
                            )
                            sendUserChoiceBilling(nitroDetails)
                        }.onFailure { RnIapLog.failure("userChoiceBillingListener", it) }
                    })
                    // Developer Provided Billing listener (External Payments 8.3.0+, Billing Choice 9.1.0+)
                    openIap.addDeveloperProvidedBillingListener(OpenIapDeveloperProvidedBillingListener { details ->
                        runCatching {
                            RnIapLog.result(
                                "developerProvidedBillingListener",
                                mapOf("productCount" to details.products.size)
                            )
                            val nitroDetails = DeveloperProvidedBillingDetailsAndroid(
                                externalTransactionToken = details.externalTransactionToken.wrapVariant(),
                                linkUri = details.linkUri.wrapVariant(),
                                originalExternalTransactionId = details.originalExternalTransactionId.wrapVariant(),
                                products = details.products.map { product ->
                                    DeveloperProvidedBillingProductAndroid(
                                        id = product.id,
                                        offerToken = product.offerToken.wrapVariant(),
                                        type = when (product.type) {
                                            OpenIapProductType.InApp -> ProductType.IN_APP
                                            OpenIapProductType.Subs -> ProductType.SUBS
                                        }
                                    )
                                }.toTypedArray()
                            )
                            sendDeveloperProvidedBilling(nitroDetails)
                        }.onFailure { RnIapLog.failure("developerProvidedBillingListener", it) }
                    })
                    listenersAttached = true
                    RnIapLog.result("listeners.attach", "attached")
                }
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                listenersAttached = false
                val error = mapInitConnectionError(err, context)
                val errorMessage = err.message ?: err.javaClass.name
                RnIapLog.failure("initConnection.listeners", err)
                val wrapped = OpenIapException(
                    toPurchaseError(
                        error = error,
                        debugMessage = errorMessage,
                        messageOverride = "Failed to register billing listeners: $errorMessage"
                    )
                )
                throw wrapped
            }

            try {
                // OpenIapInitConnectionConfig enables the billing program itself.
                val openIapConfig = configValue?.let {
                    OpenIapInitConnectionConfig(
                        enableBillingProgramAndroid = configValue.enableBillingProgramAndroid?.let { program ->
                            mapBillingProgram(program)
                        },
                        billingChoiceScreenTypeAndroid = configValue.billingChoiceScreenTypeAndroid?.let { type ->
                            mapBillingChoiceScreenTypeToOpenIap(type)
                        }
                    )
                }
                val ok = try {
                    RnIapLog.payload("initConnection.native", openIapConfig)
                    withContext(Dispatchers.Main) {
                        // Amazon registers its one listener in this same main-thread step, so a
                        // replaced runtime that stops here cannot take it from the new one.
                        if (connectionOwner.owns(this@HybridRnIap)) openIap.initConnection(openIapConfig) else null
                    }
                } catch (err: CancellationException) {
                    throw err
                } catch (err: Exception) {
                    RnIapLog.failure("initConnection.native", err)
                    throw nativeInitFailure(err, context)
                }
                if (ok == null) throw replacedByReload()
                if (!ok) {
                    val error = OpenIapError.InitConnection.forProvider(context)
                    RnIapLog.failure("initConnection.native", Exception(error.message))
                    // No override: the error names the store this binary links,
                    // which a fixed string here would throw away.
                    throw OpenIapException(toPurchaseError(error = error))
                }
                // A reload can replace this runtime while it connects, before there is anything to close.
                if (!connectionOwner.owns(this)) {
                    closeReplacedConnection("endConnection.replaced")
                    throw replacedByReload()
                }
                true
            } catch (e: Exception) {
                RnIapLog.failure("initConnection", e)
                throw e
            }
        }
        val invocation = connectionLifecycleQueue.enqueueInit(
            operation = performInit,
            onCommitted = { value ->
                readiness.committed(value)
                RnIapLog.result("initConnection", value)
            },
            onFailed = readiness::failed,
            config = configValue
        )
        return Promise.async {
            invocation.await()
        }
    }
    
    private suspend fun closeReplacedConnection(operation: String) {
        try {
            connectionCloser.close()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            RnIapLog.failure(operation, e)
        }
    }

    private fun replacedByReload() = OpenIapException(
        toPurchaseError(
            OpenIapError.ServiceDisconnected("A newer React Native runtime took over the store connection")
        )
    )

    override fun endConnection(): Promise<Boolean> {
        val pendingInitError = OpenIapException(
            toPurchaseError(
                error = OpenIapError.ServiceDisconnected(
                    "Connection ended while initialization was in progress"
                )
            )
        )
        val invocation = connectionLifecycleQueue.enqueueEnd(pendingInitError) {
            RnIapLog.payload("endConnection", null)
            try {
                val result = endRnConnectionOrReset(
                    provider = openIapLazy,
                    endConnection = connectionCloser::close,
                    cleanup = {
                        connectionOwner.release(this)
                        productTypeBySku.clear()
                        readiness.isInitialized = false
                        // Native listener sets persist; clear only bridge callbacks and
                        // the pending event queues.
                        synchronized(purchaseUpdatedListeners) {
                            purchaseUpdatedListeners.clear()
                            pendingPurchaseUpdates.clear()
                        }
                        synchronized(purchaseErrorListeners) {
                            purchaseErrorListeners.clear()
                            pendingPurchaseErrors.clear()
                        }
                        promotedProductListenersIOS.clear()
                        synchronized(userChoiceBillingListenersAndroid) { userChoiceBillingListenersAndroid.clear() }
                        synchronized(developerProvidedBillingListenersAndroid) { developerProvidedBillingListenersAndroid.clear() }
                        clearSubscriptionBillingIssueListeners()
                    },
                )
                RnIapLog.result("endConnection", result)
                result
            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapException) {
                throw e
            } catch (e: Exception) {
                RnIapLog.failure("endConnection", e)
                throw OpenIapException(toPurchaseError(mapEndConnectionError(e)))
            }
        }
        return Promise.async {
            invocation.await()
        }
    }
    
    // Product methods
    override fun fetchProducts(skus: Array<String>, type: String): Promise<Array<NitroProduct>> {
        return Promise.async {
            RnIapLog.payload(
                "fetchProducts",
                mapOf(
                    "skus" to skus.toList(),
                    "type" to type
                )
            )

            if (skus.isEmpty()) {
                throw OpenIapException(toPurchaseError(OpenIapError.EmptySkuList))
            }


            val queryType = parseProductQueryType(type)
            val skusList = skus.toList()

            val products: List<ProductCommon> = try {
                RnIapLog.payload(
                    "fetchProducts.native",
                    mapOf("skus" to skusList, "type" to queryType.rawValue)
                )
                // Pass the query type through unchanged: the native module resolves
                // ProductQueryType.All itself, so each sku keeps its real product type
                // instead of being shadowed by a per-type not-found placeholder.
                val fetched = openIap.fetchProducts(ProductRequest(skusList, queryType)).productsOrEmpty()
                RnIapLog.result(
                    "fetchProducts.native",
                    fetched.map { mapOf("id" to it.id, "type" to it.type.rawValue) }
                )

                // Match the iOS bridge's result shape: preserve input order,
                // drop duplicate skus, then append any fetched products that
                // were not requested.
                val byId = fetched.associateBy { it.id }
                val seenIds = mutableSetOf<String>()
                val orderedProducts = mutableListOf<ProductCommon>()
                skusList.forEach { sku ->
                    byId[sku]?.takeIf { seenIds.add(it.id) }?.let(orderedProducts::add)
                }
                fetched.forEach { product ->
                    if (seenIds.add(product.id)) orderedProducts.add(product)
                }
                orderedProducts
            } catch (e: OpenIapError) {
                throw OpenIapException(toPurchaseError(e))
            }

            products.forEach { p -> productTypeBySku[p.id] = p.type.rawValue }

            RnIapLog.result(
                "fetchProducts",
                products.map { mapOf("id" to it.id, "type" to it.type.rawValue) }
            )
            products.map { convertToNitroProduct(it) }.toTypedArray()
        }
    }
    
    // Purchase methods (Unified)
    override fun requestPurchase(request: NitroPurchaseRequest): Promise<RequestPurchaseResult> {
        return Promise.async {
            val defaultResult = RequestPurchaseResult.create(emptyArray<com.margelo.nitro.iap.Purchase>())

            val androidRequest =
                (request.google as? Variant_NullType_NitroRequestPurchaseAndroid.Second)?.value

            RnIapLog.payload(
                "requestPurchase",
                mapOf(
                    "androidSkus" to (androidRequest?.skus?.toList() ?: emptyList()),
                    "hasApple" to (request.apple != null)
                )
            )

            if (androidRequest == null) {
                RnIapLog.warn("requestPurchase called without android payload")
                sendPurchaseError(toErrorResult(OpenIapError.DeveloperError()))
                return@async defaultResult
            }

            if (androidRequest.skus.isEmpty()) {
                RnIapLog.warn("requestPurchase received empty SKU list")
                sendPurchaseError(toErrorResult(OpenIapError.EmptySkuList))
                return@async defaultResult
            }

            if (rejectDisconnectedPurchase(readiness.isInitialized) { error ->
                RnIapLog.warn("requestPurchase without an active billing connection")
                sendPurchaseError(toErrorResult(error))
            }) {
                return@async defaultResult
            }

            var reachedOpenIapRequest = false
            try {

                // Ensure Activity is available for purchase flow
                val activity = withContext(Dispatchers.Main) {
                    runCatching { context.currentActivity }
                        .getOrNull()
                }

                if (activity == null) {
                    RnIapLog.warn("requestPurchase: Activity is null - cannot start purchase flow")
                    sendPurchaseError(toErrorResult(OpenIapError.MissingCurrentActivity))
                    return@async defaultResult
                }

                withContext(Dispatchers.Main) {
                    openIap.setActivity(activity)
                }

                val queryType = request.type?.let { requestType ->
                    when (requestType) {
                        NitroPurchaseRequestType.SUBS -> ProductQueryType.Subs
                        NitroPurchaseRequestType.IN_APP -> ProductQueryType.InApp
                    }
                } ?: run {
                    val missingSkus = androidRequest.skus.filterNot { productTypeBySku.containsKey(it) }
                    missingSkus.forEach { sku ->
                        RnIapLog.warn("requestPurchase missing type hint for $sku; attempting fetch")
                        val fetched = catchNonCancellation(
                            block = {
                                openIap.fetchProducts(
                                    ProductRequest(listOf(sku), ProductQueryType.All)
                                ).productsOrEmpty()
                            },
                            onFailure = { error ->
                                if (error is OpenIapError) throw error
                                RnIapLog.failure("requestPurchase.fetchMissing", error)
                                emptyList()
                            },
                        )
                        fetched.firstOrNull()?.let { productTypeBySku[it.id] = it.type.rawValue }
                        if (!productTypeBySku.containsKey(sku)) {
                            sendPurchaseError(toErrorResult(OpenIapError.SkuNotFound(sku)))
                            return@async defaultResult
                        }
                    }
                    parseProductQueryType(productTypeBySku[androidRequest.skus.first()] ?: "in-app")
                }

                try {
                    requireMatchingPurchaseOptions(
                        type = queryType,
                        hasSubscriptionOffers = androidRequest.subscriptionOffers is
                            Variant_NullType_Array_AndroidSubscriptionOfferInput_.Second,
                        hasSubscriptionReplacementParams =
                            androidRequest.subscriptionProductReplacementParams is
                                Variant_NullType_SubscriptionProductReplacementParamsAndroid.Second,
                        purchaseToken = androidRequest.purchaseToken.unwrapString(),
                        originalExternalTransactionId =
                            androidRequest.originalExternalTransactionId.unwrapString(),
                        offerToken = androidRequest.offerToken.unwrapString(),
                    )
                } catch (error: IllegalArgumentException) {
                    sendPurchaseError(
                        toErrorResult(OpenIapError.DeveloperError(error.message))
                    )
                    return@async defaultResult
                }

                val subscriptionOffers = try {
                    requireValidSubscriptionOffers(
                        (androidRequest.subscriptionOffers as?
                            Variant_NullType_Array_AndroidSubscriptionOfferInput_.Second)?.value,
                    )
                } catch (error: IllegalArgumentException) {
                    sendPurchaseError(
                        toErrorResult(OpenIapError.DeveloperError(error.message))
                    )
                    return@async defaultResult
                }
                val normalizedOffers = subscriptionOffers.takeIf { it.isNotEmpty() }
                val developerBillingOption =
                    (androidRequest.developerBillingOption as?
                        Variant_NullType_DeveloperBillingOptionParamsAndroid.Second)
                        ?.value
                        ?.let(::mapDeveloperBillingOption)

                val requestProps = when (queryType) {
                    ProductQueryType.Subs -> {
                        // Parse subscriptionProductReplacementParams (8.1.0+)
                        val subscriptionProductReplacementParams = (androidRequest.subscriptionProductReplacementParams as? Variant_NullType_SubscriptionProductReplacementParamsAndroid.Second)?.value?.let { params ->
                            OpenIapSubscriptionProductReplacementParams(
                                oldProductId = params.oldProductId,
                                replacementMode = parseSubscriptionReplacementMode(params.replacementMode)
                            )
                        }

                        val androidProps = RequestSubscriptionAndroidProps(
                            isOfferPersonalized = androidRequest.isOfferPersonalized.unwrapBool(),
                            obfuscatedAccountId = androidRequest.obfuscatedAccountId.unwrapString(),
                            obfuscatedProfileId = androidRequest.obfuscatedProfileId.unwrapString(),
                            developerBillingOption = developerBillingOption,
                            originalExternalTransactionId = androidRequest.originalExternalTransactionId.unwrapString(),
                            purchaseToken = androidRequest.purchaseToken.unwrapString(),
                            skus = androidRequest.skus.toList(),
                            subscriptionOffers = normalizedOffers,
                            subscriptionProductReplacementParams = subscriptionProductReplacementParams
                        )
                        RequestPurchaseProps(
                            request = RequestPurchaseProps.Request.Subscription(
                                RequestSubscriptionPropsByPlatforms(google = androidProps)
                            ),
                            type = ProductQueryType.Subs
                        )
                    }
                    ProductQueryType.InApp, ProductQueryType.All -> {
                        val androidProps = RequestPurchaseAndroidProps(
                            isOfferPersonalized = androidRequest.isOfferPersonalized.unwrapBool(),
                            obfuscatedAccountId = androidRequest.obfuscatedAccountId.unwrapString(),
                            obfuscatedProfileId = androidRequest.obfuscatedProfileId.unwrapString(),
                            developerBillingOption = developerBillingOption,
                            offerToken = androidRequest.offerToken.unwrapString(),
                            skus = androidRequest.skus.toList()
                        )
                        RequestPurchaseProps(
                            request = RequestPurchaseProps.Request.Purchase(
                                RequestPurchasePropsByPlatforms(google = androidProps)
                            ),
                            type = ProductQueryType.InApp
                        )
                    }
                }

                RnIapLog.payload(
                    "requestPurchase.native",
                    mapOf(
                        "skus" to androidRequest.skus.toList(),
                        "type" to requestProps.type.rawValue,
                        "offerCount" to (normalizedOffers?.size ?: 0)
                    )
                )

                val result = withContext(Dispatchers.Main) {
                    reachedOpenIapRequest = true
                    openIap.requestPurchase(requestProps)
                }
                val purchases = result.purchasesOrEmpty()
                RnIapLog.result(
                    "requestPurchase.native",
                    mapOf(
                        "purchaseCount" to purchases.size,
                        "productIds" to purchases.map { it.productId }
                    )
                )

                defaultResult
            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapError) {
                RnIapLog.failure("requestPurchase", e)
                if (!reachedOpenIapRequest) {
                    sendPurchaseError(toErrorResult(error = e, debugMessage = e.message))
                }
                // Tells requestPurchase in JS to forget this request; it still resolves there.
                if (e is OpenIapError.PurchaseInProgress) throw OpenIapException(toPurchaseError(e), e)
                defaultResult
            } catch (e: Exception) {
                RnIapLog.failure("requestPurchase", e)
                if (!reachedOpenIapRequest) {
                    sendPurchaseError(
                        toErrorResult(
                            error = OpenIapError.PurchaseFailed(),
                            debugMessage = e.message,
                            messageOverride = e.message
                        )
                    )
                }
                defaultResult
            }
        }
    }
    
    // Purchase history methods (Unified)
    override fun getAvailablePurchases(options: NitroAvailablePurchasesOptions?): Promise<Array<NitroPurchase>> {
        return Promise.async {
            try {
                val androidOptions = (options?.android as? Variant_NullType_NitroAvailablePurchasesAndroidOptions.Second)?.value

                val includeSuspended = androidOptions?.includeSuspended.unwrapBool() ?: false

                RnIapLog.payload(
                    "getAvailablePurchases",
                    mapOf("type" to androidOptions?.type?.name, "includeSuspended" to includeSuspended)
                )

                val normalizedType = normalizeAvailablePurchasesType(androidOptions?.type)

                // Create PurchaseOptions with includeSuspendedAndroid
                val purchaseOptions = dev.hyo.openiap.PurchaseOptions(
                    includeSuspendedAndroid = includeSuspended
                )

                val result: List<OpenIapPurchase> = if (normalizedType != null) {
                    val typeEnum = parseProductQueryType(normalizedType)
                    RnIapLog.payload(
                        "getAvailablePurchases.native",
                        mapOf("type" to typeEnum.rawValue, "includeSuspended" to includeSuspended)
                    )
                    // getAvailableItems takes no PurchaseOptions, so includeSuspended
                    // applies only when fetching all types.
                    openIap.getAvailableItems(typeEnum)
                } else {
                    RnIapLog.payload("getAvailablePurchases.native", mapOf("type" to "all", "includeSuspended" to includeSuspended))
                    openIap.getAvailablePurchases(purchaseOptions)
                }
                RnIapLog.result(
                    "getAvailablePurchases",
                    mapOf(
                        "purchaseCount" to result.size,
                        "productIds" to result.map { it.productId }
                    )
                )
                result.map { convertToNitroPurchase(it) }.toTypedArray()
            } catch (e: OpenIapError) {
                RnIapLog.failure("getAvailablePurchases", e)
                throw OpenIapException(toPurchaseError(e), e)
            }
        }
    }

    override fun getActiveSubscriptions(subscriptionIds: Array<String>?): Promise<Array<NitroActiveSubscription>> {
        return Promise.async {

            RnIapLog.payload(
                "getActiveSubscriptions",
                mapOf("subscriptionIds" to (subscriptionIds?.toList() ?: "all"))
            )

            try {
                RnIapLog.payload("getActiveSubscriptions.native", mapOf("type" to "subs"))
                val activeSubscriptions = openIap.getActiveSubscriptions(subscriptionIds?.toList())

                val nitroSubscriptions = activeSubscriptions.map { sub ->
                    NitroActiveSubscription(
                        productId = sub.productId,
                        isActive = sub.isActive,
                        transactionId = sub.transactionId,
                        purchaseToken = sub.purchaseToken.wrapVariant(),
                        transactionDate = sub.transactionDate,
                        // Android specific fields
                        autoRenewingAndroid = sub.autoRenewingAndroid.toNitroNullableBoolean(),
                        basePlanIdAndroid = sub.basePlanIdAndroid.wrapVariant(),
                        currentPlanId = sub.currentPlanId.wrapVariant(),
                        purchaseTokenAndroid = sub.purchaseTokenAndroid.wrapVariant(),
                        // iOS specific fields (null on Android)
                        expirationDateIOS = null,
                        environmentIOS = null,
                        daysUntilExpirationIOS = null,
                        renewalInfoIOS = null
                    )
                }

                RnIapLog.result(
                    "getActiveSubscriptions",
                    nitroSubscriptions.map { mapOf("productId" to it.productId, "isActive" to it.isActive) }
                )

                nitroSubscriptions.toTypedArray()
            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapError) {
                RnIapLog.failure("getActiveSubscriptions", e)
                throw OpenIapException(toPurchaseError(e))
            } catch (e: Exception) {
                RnIapLog.failure("getActiveSubscriptions", e)
                val error = OpenIapError.ServiceUnavailable()
                throw OpenIapException(
                    toPurchaseError(
                        error = error,
                        debugMessage = e.message,
                        messageOverride = "Failed to get active subscriptions: ${e.message}"
                    )
                )
            }
        }
    }

    override fun hasActiveSubscriptions(subscriptionIds: Array<String>?): Promise<Boolean> {
        return Promise.async {

            RnIapLog.payload(
                "hasActiveSubscriptions",
                mapOf("subscriptionIds" to (subscriptionIds?.toList() ?: "all"))
            )

            try {
                val hasActive = openIap.hasActiveSubscriptions(subscriptionIds?.toList())
                RnIapLog.result("hasActiveSubscriptions", hasActive)
                hasActive
            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapError) {
                RnIapLog.failure("hasActiveSubscriptions", e)
                throw OpenIapException(toPurchaseError(e))
            } catch (e: Exception) {
                RnIapLog.failure("hasActiveSubscriptions", e)
                val error = OpenIapError.ServiceUnavailable()
                throw OpenIapException(
                    toPurchaseError(
                        error = error,
                        debugMessage = e.message,
                        messageOverride = "Failed to check active subscriptions: ${e.message}"
                    )
                )
            }
        }
    }

    override fun restorePurchases(): Promise<Boolean> = Promise.async {
        try {
            openIap.restorePurchases()
            true
        } catch (error: OpenIapError) {
            throw OpenIapException(toPurchaseError(error), error)
        }
    }

    // Transaction management methods (Unified)
    override fun finishTransaction(params: NitroFinishTransactionParams): Promise<Variant_Boolean_NitroPurchaseResult> {
        return Promise.async {
            val androidParams = (params.android as? Variant_NullType_NitroFinishTransactionAndroidParams.Second)?.value
                ?: return@async Variant_Boolean_NitroPurchaseResult.First(true)
            val purchaseToken = androidParams.purchaseToken
            val purchaseJson = androidParams.purchaseJson
            val isConsumable = androidParams.isConsumable.unwrapBool() ?: false

            RnIapLog.payload(
                "finishTransaction",
                mapOf(
                    "purchaseToken" to "<hidden>",
                    "isConsumable" to isConsumable
                )
            )

            // Validate token early to avoid confusing native errors
            if (purchaseToken.isBlank() && purchaseJson == null) {
                RnIapLog.warn("finishTransaction called with missing purchaseToken")
                return@async Variant_Boolean_NitroPurchaseResult.Second(
                    NitroPurchaseResult(
                        responseCode = -1.0,
                        debugMessage = "Missing purchaseToken",
                        code = OpenIapError.toCode(OpenIapError.DeveloperError()),
                        message = "Missing purchaseToken",
                        purchaseToken = null,
                        productId = null,
                        productIds = null,
                        productType = null,
                        isEmptyProductList = null,
                        subResponseCodeAndroid = null
                    )
                )
            }

            try {
                if (purchaseJson != null) {
                    val purchase = PurchaseAndroid.fromJson(JSONObject(purchaseJson).toPurchaseMap())
                    openIap.finishTransaction(purchase, isConsumable)
                } else {
                    openIap.finishPurchaseToken(purchaseToken, isConsumable)
                }
                val result = Variant_Boolean_NitroPurchaseResult.Second(
                    NitroPurchaseResult(
                        responseCode = 0.0,
                        debugMessage = null,
                        code = "0",
                        message = "OK",
                        purchaseToken = purchaseToken,
                        productId = null,
                        productIds = null,
                        productType = null,
                        isEmptyProductList = null,
                        subResponseCodeAndroid = null
                    )
                )
                RnIapLog.result("finishTransaction", mapOf("success" to true))
                result
            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapError) {
                RnIapLog.failure("finishTransaction", e)
                Variant_Boolean_NitroPurchaseResult.Second(
                    NitroPurchaseResult(
                        responseCode = -1.0,
                        debugMessage = e.debugMessage ?: e.message,
                        code = OpenIapError.toCode(e),
                        message = e.message,
                        purchaseToken = purchaseToken,
                        productId = null,
                        productIds = null,
                        productType = null,
                        isEmptyProductList = null,
                        subResponseCodeAndroid = null
                    )
                )
            } catch (e: Exception) {
                val err = OpenIapError.BillingError()
                RnIapLog.failure("finishTransaction", e)
                Variant_Boolean_NitroPurchaseResult.Second(
                    NitroPurchaseResult(
                        responseCode = -1.0,
                        debugMessage = e.message,
                        code = OpenIapError.toCode(err),
                        message = e.message?.takeIf { it.isNotBlank() } ?: err.message,
                        purchaseToken = null,
                        productId = null,
                        productIds = null,
                        productType = null,
                        isEmptyProductList = null,
                        subResponseCodeAndroid = null
                    )
                )
            }
        }
    }

    // Internal to react-native-iap's first-purchase notice; not app API.
    override fun claimFirstPurchaseNotice(): Boolean = OpenIapFirstPurchaseNotice.claim(context)

    override fun getStorefront(): Promise<String> {
        return Promise.async {
            try {
                RnIapLog.payload("getStorefront", null)
                val value = openIap.getStorefront()
                if (value.isBlank()) {
                    throw OpenIapError.ServiceUnavailable(
                        "Storefront lookup returned no country code"
                    )
                }
                RnIapLog.result("getStorefront", value)
                value
            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapException) {
                RnIapLog.failure("getStorefront", e)
                throw e
            } catch (e: OpenIapError) {
                RnIapLog.failure("getStorefront", e)
                throw OpenIapException(toPurchaseError(e))
            } catch (e: Exception) {
                RnIapLog.failure("getStorefront", e)
                val error = OpenIapError.ServiceUnavailable(e.message)
                throw OpenIapException(
                    toPurchaseError(
                        error = error,
                        debugMessage = e.message,
                        messageOverride = "Failed to get storefront"
                    ),
                    e
                )
            }
        }
    }

    override val memorySize: Long
        get() = 0L
    
    // Event listener methods
    override fun addPurchaseUpdatedListener(
        listener: (purchase: NitroPurchase) -> Unit,
        options: PurchaseUpdatedListenerOptions?
    ): Double {
        val (token, shouldFlush) = synchronized(purchaseUpdatedListeners) {
            val token = purchaseUpdatedListeners.add(listener)
            val shouldFlush = pendingPurchaseUpdates.beginFlushIfNeeded()
            token to shouldFlush
        }
        if (shouldFlush) flushPendingPurchaseUpdates()
        return token
    }

    override fun addPurchaseErrorListener(listener: (error: NitroPurchaseResult) -> Unit) {
        val shouldFlush = synchronized(purchaseErrorListeners) {
            purchaseErrorListeners.add(listener)
            pendingPurchaseErrors.beginFlushIfNeeded()
        }
        if (shouldFlush) flushPendingPurchaseErrors()
    }

    private fun flushPendingPurchaseUpdates() {
        drainPendingEvents(
            takeDelivery = {
                synchronized(purchaseUpdatedListeners) {
                    pendingPurchaseUpdates.takeBatchOrFinish()?.let { backlog ->
                        PendingEventDelivery(
                            events = backlog,
                            listeners = purchaseUpdatedListeners.snapshot(),
                        )
                    }
                }
            },
            onDeliveryFailure = {
                RnIapLog.failure("purchaseUpdatedListener.flush", it)
            }
        )
    }

    private fun flushPendingPurchaseErrors() {
        drainPendingEvents(
            takeDelivery = {
                synchronized(purchaseErrorListeners) {
                    pendingPurchaseErrors.takeBatchOrFinish()?.let { backlog ->
                        PendingEventDelivery(
                            events = backlog,
                            listeners = ArrayList(purchaseErrorListeners),
                        )
                    }
                }
            },
            onDeliveryFailure = {
                RnIapLog.failure("purchaseErrorListener.flush", it)
            }
        )
    }

    override fun removePurchaseUpdatedListener(token: Double) {
        synchronized(purchaseUpdatedListeners) {
            purchaseUpdatedListeners.remove(token)
        }
    }

    override fun removePurchaseErrorListener(listener: (error: NitroPurchaseResult) -> Unit) {
        // The JS layer registers one native fan-out callback and calls remove
        // only after its final JS subscriber detaches. Clearing also matches
        // iOS and removes stale registrations left by earlier remounts.
        removeSingletonBridgeListener(purchaseErrorListeners, listener)
    }
    
    override fun addPromotedProductListenerIOS(listener: (product: NitroProduct) -> Unit) {
        // Promoted products are iOS-only, but we implement the interface for consistency
        promotedProductListenersIOS.add(listener)
        RnIapLog.warn("addPromotedProductListenerIOS called on Android - promoted products are iOS-only")
    }

    override fun removePromotedProductListenerIOS(listener: (product: NitroProduct) -> Unit) {
        // Promoted products are iOS-only, but we implement the interface for consistency
        val removed = promotedProductListenersIOS.remove(listener)
        if (!removed) RnIapLog.warn("removePromotedProductListenerIOS: listener not found")
        RnIapLog.warn("removePromotedProductListenerIOS called on Android - promoted products are iOS-only")
    }
    
    // Billing callbacks handled internally by OpenIAP
    
    // Helper methods
    
    /** Deliver a purchase update, or queue it while no listener is attached. */
    private fun sendPurchaseUpdate(purchase: NitroPurchase) {
        RnIapLog.result(
            "sendPurchaseUpdate",
            mapOf("productId" to purchase.productId, "store" to purchase.store)
        )
        val snapshot = synchronized(purchaseUpdatedListeners) {
            if (pendingPurchaseUpdates.enqueueIfNeeded(purchaseUpdatedListeners.isNotEmpty(), purchase)) {
                emptyList()
            } else {
                purchaseUpdatedListeners.snapshot()
            }
        }
        snapshot.forEach { it(purchase) }
    }

    /** Deliver a purchase error, or queue it while no listener is attached. */
    private fun sendPurchaseError(error: NitroPurchaseResult) {
        RnIapLog.result(
            "sendPurchaseError",
            mapOf("code" to error.code, "message" to error.message)
        )
        val snapshot = synchronized(purchaseErrorListeners) {
            if (pendingPurchaseErrors.enqueueIfNeeded(purchaseErrorListeners.isNotEmpty(), error)) {
                emptyList()
            } else {
                ArrayList(purchaseErrorListeners)
            }
        }
        snapshot.forEach { it(error) }
    }
    
    /**
     * Create purchase error result with proper format
     */
    private fun createPurchaseErrorResult(
        errorCode: String,
        message: String,
        sku: String? = null,
        responseCode: Int? = null,
        debugMessage: String? = null
    ): NitroPurchaseResult {
        return NitroPurchaseResult(
            responseCode = responseCode?.toDouble() ?: -1.0,
            debugMessage = debugMessage,
            code = errorCode,
            message = message,
            purchaseToken = null,
            productId = sku,
            productIds = null,
            productType = null,
            isEmptyProductList = null,
            subResponseCodeAndroid = null
        )
    }

    private fun parseProductQueryType(rawType: String): ProductQueryType {
        return when (rawType.trim().lowercase(Locale.US)) {
            "subs" -> ProductQueryType.Subs
            "all" -> ProductQueryType.All
            else -> ProductQueryType.InApp
        }
    }

    /**
     * Parse subscription replacement mode from Nitro enum to OpenIAP enum (8.1.0+)
     */
    private fun parseSubscriptionReplacementMode(mode: SubscriptionReplacementModeAndroid): OpenIapSubscriptionReplacementMode {
        return when (mode) {
            SubscriptionReplacementModeAndroid.WITH_TIME_PRORATION -> OpenIapSubscriptionReplacementMode.WithTimeProration
            SubscriptionReplacementModeAndroid.CHARGE_PRORATED_PRICE -> OpenIapSubscriptionReplacementMode.ChargeProratedPrice
            SubscriptionReplacementModeAndroid.CHARGE_FULL_PRICE -> OpenIapSubscriptionReplacementMode.ChargeFullPrice
            SubscriptionReplacementModeAndroid.WITHOUT_PRORATION -> OpenIapSubscriptionReplacementMode.WithoutProration
            SubscriptionReplacementModeAndroid.DEFERRED -> OpenIapSubscriptionReplacementMode.Deferred
            SubscriptionReplacementModeAndroid.KEEP_EXISTING -> OpenIapSubscriptionReplacementMode.KeepExisting
            SubscriptionReplacementModeAndroid.UNKNOWN_REPLACEMENT_MODE -> OpenIapSubscriptionReplacementMode.UnknownReplacementMode
        }
    }

    private fun FetchProductsResult.productsOrEmpty(): List<ProductCommon> = when (this) {
        is FetchProductsResultProducts -> this.value.orEmpty().filterIsInstance<ProductCommon>()
        is FetchProductsResultSubscriptions -> this.value.orEmpty().filterIsInstance<ProductCommon>()
        is FetchProductsResultAll -> this.value.orEmpty().filterIsInstance<ProductCommon>()
    }

    private fun dev.hyo.openiap.RequestPurchaseResult?.purchasesOrEmpty(): List<OpenIapPurchase> = when (this) {
        is RequestPurchaseResultPurchases -> this.value.orEmpty().mapNotNull { it }
        is RequestPurchaseResultPurchase -> this.value?.let(::listOf).orEmpty()
        else -> emptyList()
    }

    /**
     * Serialize standardized SubscriptionOffer list to JSON string (OpenIAP 1.3.10+)
     */
    private fun serializeStandardizedSubscriptionOffers(offers: List<dev.hyo.openiap.SubscriptionOffer>): String {
        return JSONArray(subscriptionOfferMaps(offers)).toString()
    }

    /**
     * Serialize standardized DiscountOffer list to JSON string (OpenIAP 1.3.10+)
     */
    private fun serializeStandardizedDiscountOffers(offers: List<dev.hyo.openiap.DiscountOffer>): String {
        return JSONArray(discountOfferMaps(offers)).toString()
    }

    private fun convertToNitroProduct(product: ProductCommon): NitroProduct {
        val subscriptionOffers = when (product) {
            is ProductSubscriptionAndroid -> product.subscriptionOffers
            is ProductAndroid -> product.subscriptionOffers.orEmpty()
            else -> emptyList()
        }
        val discountOffers = when (product) {
            is ProductAndroid -> product.discountOffers.orEmpty()
            else -> emptyList()
        }

        var originalPriceAndroid: String? = null
        var originalPriceAmountMicrosAndroid: Double? = null
        var introductoryPriceValueAndroid: Double? = null
        var introductoryPriceCyclesAndroid: Double? = null
        var introductoryPricePeriodAndroid: String? = null
        var subscriptionPeriodAndroid: String? = null
        var freeTrialPeriodAndroid: String? = null

        if (product.type == OpenIapProductType.InApp) {
            discountOffers.firstOrNull()?.let { offer ->
                originalPriceAndroid = product.displayPrice
                originalPriceAmountMicrosAndroid =
                    offer.fullPriceMicrosAndroid?.toDoubleOrNull()
                        ?: product.price?.times(1_000_000)
            }
        } else {
            val phases = subscriptionOffers.firstOrNull()?.pricingPhasesAndroid?.pricingPhaseList.orEmpty()
            if (phases.isNotEmpty()) {
                val basePhase = phases.firstOrNull { it.recurrenceMode == 2 } ?: phases.last()
                originalPriceAndroid = basePhase.formattedPrice
                originalPriceAmountMicrosAndroid = basePhase.priceAmountMicros.toDoubleOrNull()
                subscriptionPeriodAndroid = basePhase.billingPeriod

                val introPhase = phases.firstOrNull {
                    it.billingCycleCount > 0 && (it.priceAmountMicros.toLongOrNull() ?: 0L) > 0L
                }
                if (introPhase != null) {
                    introductoryPriceValueAndroid = introPhase.priceAmountMicros.toDoubleOrNull()?.div(1_000_000.0)
                    introductoryPriceCyclesAndroid = introPhase.billingCycleCount.toDouble()
                    introductoryPricePeriodAndroid = introPhase.billingPeriod
                }

                val trialPhase = phases.firstOrNull { (it.priceAmountMicros.toLongOrNull() ?: 0L) == 0L }
                if (trialPhase != null) {
                    freeTrialPeriodAndroid = trialPhase.billingPeriod
                }
            }
        }

        val nameAndroid = when (product) {
            is ProductAndroid -> product.nameAndroid
            is ProductSubscriptionAndroid -> product.nameAndroid
            else -> null
        }

        // Extract productStatusAndroid (OpenIAP 1.3.14+, Billing Library 8.0+)
        val productStatusAndroid = when (product) {
            is ProductAndroid -> product.productStatusAndroid?.rawValue
            is ProductSubscriptionAndroid -> product.productStatusAndroid?.rawValue
            else -> null
        }

        // Serialize standardized cross-platform subscriptionOffers (OpenIAP 1.3.10+)
        val standardizedSubsOffers = when (product) {
            is ProductSubscriptionAndroid -> product.subscriptionOffers
            is ProductAndroid -> product.subscriptionOffers
            else -> null
        }
        val subscriptionOffersStandardizedJson = standardizedSubsOffers?.takeIf { it.isNotEmpty() }?.let {
            serializeStandardizedSubscriptionOffers(it)
        }

        // Serialize standardized cross-platform discountOffers (OpenIAP 1.3.10+)
        val standardizedDiscountOffers = when (product) {
            is ProductAndroid -> product.discountOffers
            else -> null
        }
        val discountOffersJson = standardizedDiscountOffers?.takeIf { it.isNotEmpty() }?.let {
            serializeStandardizedDiscountOffers(it)
        }

        return NitroProduct(
            id = product.id,
            title = product.title,
            description = product.description,
            debugDescription = product.nitroDebugDescription(),
            type = product.type.rawValue,
            displayName = product.displayName.wrapVariant(),
            displayPrice = product.displayPrice,
            currency = product.currency,
            price = product.price.wrapVariant(),
            platform = IapPlatform.ANDROID,
            typeIOS = null,
            isFamilyShareableIOS = null,
            jsonRepresentationIOS = null,
            pricingTermsIOS = null,
            bundledSubscriptionsIOS = null,
            subscriptionPeriodUnitIOS = null,
            subscriptionPeriodNumberIOS = null,
            introductoryPriceIOS = null,
            introductoryPriceAsAmountIOS = null,
            introductoryPricePaymentModeIOS = PaymentModeIOS.EMPTY,
            introductoryPriceNumberOfPeriodsIOS = null,
            introductoryPriceSubscriptionPeriodIOS = null,
            subscriptionGroupIdIOS = null,
            subscriptionOffers = subscriptionOffersStandardizedJson.wrapVariant(),
            discountOffers = discountOffersJson.wrapVariant(),
            nameAndroid = nameAndroid.wrapVariant(),
            originalPriceAndroid = originalPriceAndroid.wrapVariant(),
            originalPriceAmountMicrosAndroid = originalPriceAmountMicrosAndroid.wrapVariant(),
            introductoryPriceValueAndroid = introductoryPriceValueAndroid.wrapVariant(),
            introductoryPriceCyclesAndroid = introductoryPriceCyclesAndroid.wrapVariant(),
            introductoryPricePeriodAndroid = introductoryPricePeriodAndroid.wrapVariant(),
            subscriptionPeriodAndroid = subscriptionPeriodAndroid.wrapVariant(),
            freeTrialPeriodAndroid = freeTrialPeriodAndroid.wrapVariant(),
            productStatusAndroid = productStatusAndroid.wrapVariant()
        )
    }

    // Purchase state is provided as enum value by OpenIAP
    
    private fun convertToNitroPurchase(purchase: OpenIapPurchase): NitroPurchase {
        val androidPurchase = purchase as? PurchaseAndroid
        val purchaseStateAndroidNumeric = when (purchase.purchaseState) {
            dev.hyo.openiap.PurchaseState.Purchased -> 1.0
            dev.hyo.openiap.PurchaseState.Pending -> 2.0
            else -> 0.0
        }
        return NitroPurchase(
            id = purchase.id,
            transactionId = androidPurchase?.transactionId.wrapVariant(),
            productId = purchase.productId,
            transactionDate = purchase.transactionDate,
            purchaseToken = purchase.purchaseToken.wrapVariant(),
            currentPlanId = purchase.currentPlanId.wrapVariant(),
            ids = purchase.ids.wrapVariant(),
            store = mapIapStore(purchase.store),
            storeId = purchase.storeId,
            platform = IapPlatform.ANDROID,
            quantity = purchase.quantity.toDouble(),
            purchaseState = mapPurchaseState(purchase.purchaseState),
            isAutoRenewing = purchase.isAutoRenewing,
            advancedCommerceInfoIOS = null,
            billingPlanTypeIOS = null,
            bundleOriginalTransactionIdIOS = null,
            bundleProductIdIOS = null,
            bundleSubscriptionGroupIdIOS = null,
            bundleTransactionIdIOS = null,
            commitmentInfoIOS = null,
            quantityIOS = null,
            originalTransactionDateIOS = null,
            originalTransactionIdentifierIOS = null,
            previousOriginalTransactionIdIOS = null,
            appAccountToken = null,
            appBundleIdIOS = null,
            countryCodeIOS = null,
            currencyCodeIOS = null,
            currencySymbolIOS = null,
            environmentIOS = null,
            expirationDateIOS = null,
            isUpgradedIOS = null,
            offerIOS = null,
            ownershipTypeIOS = null,
            reasonIOS = null,
            reasonStringRepresentationIOS = null,
            revocationDateIOS = null,
            revocationReasonIOS = null,
            revocationTypeIOS = null,
            storefrontCountryCodeIOS = null,
            subscriptionGroupIdIOS = null,
            transactionReasonIOS = null,
            webOrderLineItemIdIOS = null,
            renewalInfoIOS = null,
            purchaseTokenAndroid = androidPurchase?.purchaseToken.wrapVariant(),
            dataAndroid = androidPurchase?.dataAndroid.wrapVariant(),
            signatureAndroid = androidPurchase?.signatureAndroid.wrapVariant(),
            autoRenewingAndroid = androidPurchase?.autoRenewingAndroid.toNitroNullableBoolean(),
            purchaseStateAndroid = purchaseStateAndroidNumeric.wrapVariant(),
            isAcknowledgedAndroid = androidPurchase?.isAcknowledgedAndroid.wrapVariant(),
            packageNameAndroid = androidPurchase?.packageNameAndroid.wrapVariant(),
            obfuscatedAccountIdAndroid = androidPurchase?.obfuscatedAccountIdAndroid.wrapVariant(),
            obfuscatedProfileIdAndroid = androidPurchase?.obfuscatedProfileIdAndroid.wrapVariant(),
            developerPayloadAndroid = androidPurchase?.developerPayloadAndroid.wrapVariant(),
            isSuspendedAndroid = androidPurchase?.isSuspendedAndroid.wrapVariant(),
            pendingPurchaseUpdateAndroid = androidPurchase?.pendingPurchaseUpdateAndroid.wrapVariant(),
            userIdAmazon = androidPurchase?.userIdAmazon.wrapVariant(),
            userMarketplaceAmazon = androidPurchase?.userMarketplaceAmazon.wrapVariant()
        )
    }

    private fun mapPurchaseState(state: dev.hyo.openiap.PurchaseState): PurchaseState {
        return when (state) {
            dev.hyo.openiap.PurchaseState.Purchased -> PurchaseState.PURCHASED
            dev.hyo.openiap.PurchaseState.Pending -> PurchaseState.PENDING
            dev.hyo.openiap.PurchaseState.Unknown -> PurchaseState.UNKNOWN
        }
    }

    private fun mapIapStore(store: dev.hyo.openiap.IapStore): IapStore {
        return when (store) {
            dev.hyo.openiap.IapStore.Apple -> IapStore.APPLE
            dev.hyo.openiap.IapStore.Google -> IapStore.GOOGLE
            dev.hyo.openiap.IapStore.Horizon -> IapStore.HORIZON
            dev.hyo.openiap.IapStore.Amazon -> IapStore.AMAZON
            // Microsoft, Stripe and Paddle are not Android stores; Unknown keeps one such purchase from failing a whole restore.
            dev.hyo.openiap.IapStore.Unknown,
            dev.hyo.openiap.IapStore.Microsoft,
            dev.hyo.openiap.IapStore.Stripe,
            dev.hyo.openiap.IapStore.Paddle -> IapStore.UNKNOWN
        }
    }

    // Billing error messages handled by OpenIAP
    
    override fun verifyAppOwnership(optionsJson: String): Promise<String> = Promise.async {
        try {
            val options = dev.hyo.openiap.VerifyAppOwnershipProps.fromJson(JSONObject(optionsJson).toPurchaseMap())
            JSONObject(openIap.verifyAppOwnership(options).toJson()).toString()
        } catch (e: CancellationException) {
            throw e
        } catch (e: OpenIapError) {
            throw OpenIapException(toPurchaseError(e), e)
        } catch (e: Exception) {
            val error = if (e is IllegalArgumentException || e is org.json.JSONException) {
                OpenIapError.DeveloperError(e.message)
            } else {
                OpenIapError.ServiceUnavailable(e.message)
            }
            throw OpenIapException(toPurchaseError(error), e)
        }
    }

    // iOS-specific method - not supported on Android
    override fun getAppTransactionIOS(): Promise<Variant_NullType_String> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    // Android-specific deep link to subscription management
    override fun deepLinkToSubscriptionsAndroid(options: NitroDeepLinkOptionsAndroid): Promise<Unit> {
        return Promise.async {
            try {
                OpenIapDeepLinkOptions(
                    skuAndroid = options.skuAndroid.unwrapString(),
                    packageNameAndroid = options.packageNameAndroid.unwrapString()
                ).let { openIap.deepLinkToSubscriptions(it) }
                RnIapLog.result("deepLinkToSubscriptionsAndroid", true)
            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapError) {
                throw OpenIapException(toPurchaseError(e), e)
            } catch (e: Exception) {
                RnIapLog.failure("deepLinkToSubscriptionsAndroid", e)
                throw e
            }
        }
    }

    // iOS-specific method - not supported on Android
    override fun getPromotedProductIOS(): Promise<Variant_NullType_NitroProduct> {
        return Promise.async {
            Variant_NullType_NitroProduct.First(NullType.NULL)
        }
    }


    override fun clearTransactionIOS(): Promise<Unit> {
        return Promise.async {
            // iOS-only (clears unfinished transactions); nothing to do on Android.
        }
    }

    override fun beginRefundRequestIOS(sku: String): Promise<Variant_NullType_String> {
        return Promise.async {
            // Android doesn't have in-app refund requests like iOS
            // Refunds on Android are handled through Google Play Console
            Variant_NullType_String.First(NullType.NULL)
        }
    }

    // Returns the updated subscriptions, per the spec.
    override fun showManageSubscriptionsIOS(): Promise<Array<NitroPurchase>> {
        return Promise.async {
            // Not supported on Android. Return empty list for iOS-only API.
            emptyArray()
        }
    }

    override fun deepLinkToSubscriptionsIOS(): Promise<Boolean> {
        return Promise.async {
            false
        }
    }

    // Receipt validation - calls OpenIAP's verifyPurchase
    override fun verifyPurchase(params: NitroPurchaseVerificationParams): Promise<Variant_NitroPurchaseVerificationResultIOS_NitroPurchaseVerificationResultAndroid_NitroPurchaseVerificationResultHorizon> {
        return Promise.async {
            try {
                val nitroHorizonOptions =
                    (params.horizon as? Variant_NullType_NitroPurchaseVerificationHorizonOptions.Second)?.value
                if (nitroHorizonOptions != null) {
                    val validations = mapOf(
                        "horizon.sku" to nitroHorizonOptions.sku,
                        "horizon.userId" to nitroHorizonOptions.userId,
                        "horizon.accessToken" to nitroHorizonOptions.accessToken
                    )
                    for ((name, value) in validations) {
                        if (value.isEmpty()) {
                            throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Missing or empty required parameter: $name"))
                        }
                    }

                    RnIapLog.payload("verifyPurchase", mapOf(
                        "store" to "horizon",
                        "sku" to nitroHorizonOptions.sku
                    ))
                    val props = VerifyPurchaseProps(
                        horizon = VerifyPurchaseHorizonOptions(
                            sku = nitroHorizonOptions.sku,
                            userId = nitroHorizonOptions.userId,
                            accessToken = nitroHorizonOptions.accessToken
                        )
                    )
                    val horizonResult = openIap.verifyPurchase(props) as? VerifyPurchaseResultHorizon
                        ?: throw OpenIapException(toPurchaseError(OpenIapError.InvalidPurchaseVerification, debugMessage = "Unexpected Horizon result type from verifyPurchase"))
                    val result = NitroPurchaseVerificationResultHorizon(
                        isValid = horizonResult.isValid,
                        grantTime = horizonResult.grantTime.wrapVariant(),
                    )
                    return@async Variant_NitroPurchaseVerificationResultIOS_NitroPurchaseVerificationResultAndroid_NitroPurchaseVerificationResultHorizon.Third(result)
                }

                val nitroGoogleOptions = (params.google as? Variant_NullType_NitroPurchaseVerificationGoogleOptions.Second)?.value
                    ?: throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Missing required parameter: google options"))

                // Validate required google fields
                val validations = mapOf(
                    "google.sku" to nitroGoogleOptions.sku,
                    "google.accessToken" to nitroGoogleOptions.accessToken,
                    "google.packageName" to nitroGoogleOptions.packageName,
                    "google.purchaseToken" to nitroGoogleOptions.purchaseToken
                )
                for ((name, value) in validations) {
                    if (value.isEmpty()) {
                        throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Missing or empty required parameter: $name"))
                    }
                }

                RnIapLog.payload("verifyPurchase", mapOf(
                    "sku" to nitroGoogleOptions.sku,
                    "packageName" to nitroGoogleOptions.packageName,
                    "isSub" to nitroGoogleOptions.isSub.unwrapBool()
                ))

                // Create OpenIAP VerifyPurchaseGoogleOptions
                val googleOptions = VerifyPurchaseGoogleOptions(
                    sku = nitroGoogleOptions.sku,
                    accessToken = nitroGoogleOptions.accessToken,
                    packageName = nitroGoogleOptions.packageName,
                    purchaseToken = nitroGoogleOptions.purchaseToken,
                    isSub = nitroGoogleOptions.isSub.unwrapBool()
                )

                // Create OpenIAP VerifyPurchaseProps
                val props = VerifyPurchaseProps(google = googleOptions)

                // Call OpenIAP's verifyPurchase - this makes the actual Google Play API call
                val verifyResult = openIap.verifyPurchase(props)

                // Cast to Android result type (on Android, verifyPurchase returns VerifyPurchaseResultAndroid)
                val androidResult = verifyResult as? VerifyPurchaseResultAndroid
                    ?: throw OpenIapException(toPurchaseError(OpenIapError.InvalidPurchaseVerification, debugMessage = "Unexpected result type from verifyPurchase"))
                RnIapLog.result(
                    "verifyPurchase",
                    mapOf(
                        "productId" to androidResult.productId,
                        "testTransaction" to androidResult.testTransaction
                    )
                )

                // Convert OpenIAP result to Nitro result
                val result = NitroPurchaseVerificationResultAndroid(
                    isValid = androidResult.isValid,
                    autoRenewing = androidResult.autoRenewing,
                    betaProduct = androidResult.betaProduct,
                    cancelDate = androidResult.cancelDate.wrapVariant(),
                    cancelReason = androidResult.cancelReason.wrapVariant(),
                    deferredDate = androidResult.deferredDate.wrapVariant(),
                    deferredSku = androidResult.deferredSku.wrapVariant(),
                    freeTrialEndDate = androidResult.freeTrialEndDate,
                    gracePeriodEndDate = androidResult.gracePeriodEndDate,
                    parentProductId = androidResult.parentProductId,
                    productId = androidResult.productId,
                    productType = androidResult.productType,
                    purchaseDate = androidResult.purchaseDate,
                    quantity = androidResult.quantity.toDouble(),
                    receiptId = androidResult.receiptId,
                    renewalDate = androidResult.renewalDate,
                    term = androidResult.term,
                    termSku = androidResult.termSku,
                    testTransaction = androidResult.testTransaction
                )

                Variant_NitroPurchaseVerificationResultIOS_NitroPurchaseVerificationResultAndroid_NitroPurchaseVerificationResultHorizon.Second(result)

            } catch (e: CancellationException) {
                throw e
            } catch (e: OpenIapException) {
                RnIapLog.failure("verifyPurchase", e)
                throw e
            } catch (e: Exception) {
                if (e is OpenIapError) throw OpenIapException(toPurchaseError(e), e)
                RnIapLog.failure("verifyPurchase", e)
                val debugMessage = e.message
                val error = OpenIapError.InvalidPurchaseVerification
                throw OpenIapException(
                    toPurchaseError(
                        error = error,
                        debugMessage = debugMessage,
                        messageOverride = "Receipt validation failed: ${debugMessage ?: "unknown reason"}"
                    )
                )
            }
        }
    }

    override fun verifyPurchaseWithProvider(params: NitroVerifyPurchaseWithProviderProps): Promise<NitroVerifyPurchaseWithProviderResult> {
        return Promise.async {
            try {
                // Convert Nitro enum to string (e.g., IAPKIT -> "iapkit")
                val providerString = params.provider.name.lowercase(java.util.Locale.ROOT)
                RnIapLog.payload("verifyPurchaseWithProvider", mapOf("provider" to providerString))

                // Build the props map for OpenIAP - use string value for provider
                val propsMap = mutableMapOf<String, Any?>("provider" to providerString)
                (params.iapkit as? Variant_NullType_NitroVerifyPurchaseWithIapkitProps.Second)?.value?.let { iapkit ->
                    val iapkitMap = mutableMapOf<String, Any?>()
                    // Use provided apiKey, or fallback to host app AndroidManifest meta-data.
                    val apiKey = iapkit.apiKey.unwrapString() ?: getIapkitApiKeyFromManifest()
                    apiKey?.let { iapkitMap["apiKey"] = it }
                    iapkit.baseUrl.unwrapString()?.let { iapkitMap["baseUrl"] = it }
                    iapkit.includeClientPayload.unwrapBool()?.let {
                        iapkitMap["includeClientPayload"] = it
                    }
                    (iapkit.google as? Variant_NullType_NitroVerifyPurchaseWithIapkitGoogleProps.Second)?.value?.let { google ->
                        iapkitMap["google"] = mapOf("purchaseToken" to google.purchaseToken)
                    }
                    (iapkit.horizon as? Variant_NullType_NitroVerifyPurchaseWithIapkitHorizonProps.Second)?.value?.let { horizon ->
                        val horizonMap = mutableMapOf<String, Any?>("sku" to horizon.sku)
                        horizon.userId.unwrapString()?.let { horizonMap["userId"] = it }
                        horizon.sandbox.unwrapBool()?.let { horizonMap["sandbox"] = it }
                        iapkitMap["horizon"] = horizonMap
                    }
                    (iapkit.amazon as? Variant_NullType_NitroVerifyPurchaseWithIapkitAmazonProps.Second)?.value?.let { amazon ->
                        val amazonMap = mutableMapOf<String, Any?>(
                            "receiptId" to amazon.receiptId
                        )
                        amazon.expectedProductId.unwrapString()?.let {
                            amazonMap["expectedProductId"] = it
                        }
                        amazon.userId.unwrapString()?.let { amazonMap["userId"] = it }
                        amazon.sandbox.unwrapBool()?.let { amazonMap["sandbox"] = it }
                        iapkitMap["amazon"] = amazonMap
                    }
                    (iapkit.apple as? Variant_NullType_NitroVerifyPurchaseWithIapkitAppleProps.Second)?.value?.let { apple ->
                        iapkitMap["apple"] = mapOf("jws" to apple.jws)
                    }
                    propsMap["iapkit"] = iapkitMap
                }

                val props = dev.hyo.openiap.VerifyPurchaseWithProviderProps.fromJson(propsMap)
                    ?: throw Exception("Failed to parse VerifyPurchaseWithProviderProps")
                val result = openIap.verifyPurchaseWithProvider(props)

                RnIapLog.result("verifyPurchaseWithProvider", mapOf("provider" to result.provider, "hasIapkit" to (result.iapkit != null)))

                // Convert result to Nitro types
                val nitroIapkitResult = result.iapkit?.let { item ->
                    val clientPayload = item.clientPayload?.let { payload ->
                        NitroIapkitProductClientPayload(
                            body = payload.body,
                            format = when (payload.format.rawValue) {
                                "toml" -> IapkitClientPayloadFormat.TOML
                                "json" -> IapkitClientPayloadFormat.JSON
                                else -> IapkitClientPayloadFormat.TEXT
                            },
                            updatedAt = payload.updatedAt,
                            version = payload.version
                        )
                    }
                    NitroVerifyPurchaseWithIapkitResult(
                        clientPayload = clientPayload?.let {
                            Variant_NullType_NitroIapkitProductClientPayload.Second(it)
                        },
                        environment = item.environment?.let { Variant_NullType_String.Second(it) },
                        isValid = item.isValid,
                        productId = item.productId?.let { Variant_NullType_String.Second(it) },
                        // Use rawValue ("pending-acknowledgment"), not the Kotlin
                        // enum constant name ("PendingAcknowledgment") — the
                        // mappers match separator-delimited spellings, so
                        // multi-word states would otherwise degrade to UNKNOWN.
                        state = mapIapkitPurchaseState(item.state.rawValue),
                        store = mapIapkitStore(item.store.rawValue),
                        storeId = item.storeId
                    )
                }

                // Convert errors if present
                val nitroErrors = result.errors?.map { error ->
                    NitroVerifyPurchaseWithProviderError(
                        code = error.code?.let { Variant_NullType_String.Second(it) },
                        message = error.message
                    )
                }?.toTypedArray()

                NitroVerifyPurchaseWithProviderResult(
                    iapkit = nitroIapkitResult?.let { Variant_NullType_NitroVerifyPurchaseWithIapkitResult.Second(it) },
                    errors = nitroErrors?.let { Variant_NullType_Array_NitroVerifyPurchaseWithProviderError_.Second(it) },
                    provider = mapPurchaseVerificationProvider(result.provider.rawValue)
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (e is OpenIapException) throw e
                if (e is OpenIapError) throw OpenIapException(toPurchaseError(e), e)
                RnIapLog.failure("verifyPurchaseWithProvider", e)
                val error = OpenIapError.VerificationFailed
                throw OpenIapException(
                    toPurchaseError(
                        error = error,
                        debugMessage = e.message,
                        messageOverride = "Verification failed: ${e.message ?: "unknown reason"}"
                    )
                )
            }
        }
    }

    // iOS-specific methods - Not applicable on Android, return appropriate defaults
    override fun subscriptionStatusIOS(sku: String): Promise<Variant_NullType_Array_NitroSubscriptionStatus_> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }
    
    override fun currentEntitlementIOS(sku: String): Promise<Variant_NullType_NitroPurchase> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }
    
    override fun latestTransactionIOS(sku: String): Promise<Variant_NullType_NitroPurchase> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }
    
    override fun getPendingTransactionsIOS(): Promise<Array<NitroPurchase>> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }
    
    override fun getAllTransactionsIOS(): Promise<Array<NitroPurchase>> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun syncIOS(): Promise<Boolean> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }
    
    
    
    override fun isEligibleForIntroOfferIOS(groupID: String): Promise<Boolean> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun canMakePaymentsIOS(): Promise<Boolean> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }
    
    override fun getReceiptDataIOS(): Promise<String> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun requestReceiptRefreshIOS(): Promise<String> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun isTransactionVerifiedIOS(sku: String): Promise<Boolean> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }
    
    override fun getTransactionJwsIOS(sku: String): Promise<Variant_NullType_String> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    // User Choice Billing listener
    override fun addUserChoiceBillingListenerAndroid(listener: (UserChoiceBillingDetails) -> Unit) {
        synchronized(userChoiceBillingListenersAndroid) {
            userChoiceBillingListenersAndroid.add(listener)
        }
    }

    override fun removeUserChoiceBillingListenerAndroid(listener: (UserChoiceBillingDetails) -> Unit) {
        removeSingletonBridgeListener(userChoiceBillingListenersAndroid, listener)
    }

    private fun sendUserChoiceBilling(details: UserChoiceBillingDetails) {
        val snapshot = synchronized(userChoiceBillingListenersAndroid) { ArrayList(userChoiceBillingListenersAndroid) }
        snapshot.forEach { it(details) }
    }

    // Developer Provided Billing listener (External Payments - 8.3.0+)
    override fun addDeveloperProvidedBillingListenerAndroid(listener: (DeveloperProvidedBillingDetailsAndroid) -> Unit) {
        synchronized(developerProvidedBillingListenersAndroid) {
            developerProvidedBillingListenersAndroid.add(listener)
        }
    }

    override fun removeDeveloperProvidedBillingListenerAndroid(listener: (DeveloperProvidedBillingDetailsAndroid) -> Unit) {
        removeSingletonBridgeListener(developerProvidedBillingListenersAndroid, listener)
    }

    private fun sendDeveloperProvidedBilling(details: DeveloperProvidedBillingDetailsAndroid) {
        val snapshot = synchronized(developerProvidedBillingListenersAndroid) { ArrayList(developerProvidedBillingListenersAndroid) }
        snapshot.forEach { it(details) }
    }

    // -------------------------------------------------------------------------
    // Subscription billing-issue listener (cross-platform event)
    // Source: Play Billing 8.1+ Purchase.isSuspended detection inside openiap-google.
    // -------------------------------------------------------------------------

    @Volatile
    private var subscriptionBillingIssueAttached = false
    private val subscriptionBillingIssueAttachLock = Any()
    private var subscriptionBillingIssueNativeListener: dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener? = null

    override fun addSubscriptionBillingIssueListener(listener: (purchase: NitroPurchase) -> Unit) {
        synchronized(subscriptionBillingIssueAttachLock) {
            synchronized(subscriptionBillingIssueListeners) {
                subscriptionBillingIssueListeners.add(listener)
            }
            attachSubscriptionBillingIssueIfNeeded()
        }
    }

    override fun removeSubscriptionBillingIssueListener(listener: (purchase: NitroPurchase) -> Unit) {
        synchronized(subscriptionBillingIssueAttachLock) {
            removeSingletonBridgeListener(subscriptionBillingIssueListeners, listener)
        }
    }

    private fun attachSubscriptionBillingIssueIfNeeded() {
        synchronized(subscriptionBillingIssueAttachLock) {
            if (subscriptionBillingIssueAttached) return
            val nativeListener = dev.hyo.openiap.listener.OpenIapSubscriptionBillingIssueListener { purchase ->
                runCatching {
                    val nitro = convertToNitroPurchase(purchase)
                    val snapshot = synchronized(subscriptionBillingIssueListeners) {
                        ArrayList(subscriptionBillingIssueListeners)
                    }
                    snapshot.forEach { it(nitro) }
                }.onFailure { RnIapLog.failure("subscriptionBillingIssueListener", it) }
            }
            openIap.addSubscriptionBillingIssueListener(nativeListener)
            subscriptionBillingIssueNativeListener = nativeListener
            subscriptionBillingIssueAttached = true
        }
    }

    private fun detachSubscriptionBillingIssueIfNeeded() {
        synchronized(subscriptionBillingIssueAttachLock) {
            subscriptionBillingIssueNativeListener?.let {
                openIap.removeSubscriptionBillingIssueListener(it)
            }
            subscriptionBillingIssueNativeListener = null
            subscriptionBillingIssueAttached = false
        }
    }

    private fun clearSubscriptionBillingIssueListeners() {
        synchronized(subscriptionBillingIssueAttachLock) {
            synchronized(subscriptionBillingIssueListeners) {
                subscriptionBillingIssueListeners.clear()
            }
            detachSubscriptionBillingIssueIfNeeded()
        }
    }

    // -------------------------------------------------------------------------
    // Billing Programs API (Android 8.2.0+)
    // -------------------------------------------------------------------------

    // Create OpenIapStore lazily for Billing Programs API
    private val openIapStore: OpenIapStore by lazy { OpenIapStore(openIap) }

    override fun enableBillingProgramAndroid(program: BillingProgramAndroid) {
        RnIapLog.payload("enableBillingProgramAndroid", mapOf("program" to program.name))
        catchNonCancellation(
            block = {
                val openIapProgram = mapBillingProgram(program)
                openIapStore.enableBillingProgram(openIapProgram)
                RnIapLog.result("enableBillingProgramAndroid", true)
            },
            onFailure = { err ->
                RnIapLog.failure("enableBillingProgramAndroid", err)
            },
        )
    }

    override fun isBillingProgramAvailableAndroid(program: BillingProgramAndroid): Promise<NitroBillingProgramAvailabilityResultAndroid> {
        return Promise.async {
            RnIapLog.payload("isBillingProgramAvailableAndroid", mapOf("program" to program.name))
            try {
                val openIapProgram = mapBillingProgram(program)
                val result = openIapStore.isBillingProgramAvailable(openIapProgram)
                val nitroResult = NitroBillingProgramAvailabilityResultAndroid(
                    billingProgram = program,
                    choiceScreenType = result.choiceScreenType?.let { mapBillingChoiceScreenType(it) },
                    isAvailable = result.isAvailable,
                    isExternalLinkAvailable = result.isExternalLinkAvailable.wrapVariant()
                )
                RnIapLog.result("isBillingProgramAvailableAndroid", mapOf("isAvailable" to result.isAvailable))
                nitroResult
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("isBillingProgramAvailableAndroid", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    override fun getBillingChoiceInfoAndroid(params: NitroGetBillingChoiceInfoParamsAndroid): Promise<NitroBillingChoiceInfoAndroid> {
        return Promise.async {
            RnIapLog.payload("getBillingChoiceInfoAndroid", mapOf(
                "billingProgram" to params.billingProgram.name,
                "playBillingChoiceImageLayout" to params.playBillingChoiceImageLayout.name,
                "userLocale" to params.userLocale.unwrapString()
            ))
            try {
                val result = openIapStore.getBillingChoiceInfo(
                    OpenIapGetBillingChoiceInfoParams(
                        billingProgram = mapBillingProgram(params.billingProgram),
                        playBillingChoiceImageLayout = mapBillingChoiceImageLayout(params.playBillingChoiceImageLayout),
                        userLocale = params.userLocale.unwrapString()
                    )
                )
                val nitroResult = NitroBillingChoiceInfoAndroid(
                    playBillingChoiceImageUrl = result.playBillingChoiceImageUrl,
                    playBillingLoyaltyInfo = result.playBillingLoyaltyInfo.wrapVariant()
                )
                RnIapLog.result("getBillingChoiceInfoAndroid", mapOf("hasImageUrl" to result.playBillingChoiceImageUrl.isNotBlank()))
                nitroResult
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("getBillingChoiceInfoAndroid", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    override fun createBillingProgramReportingDetailsAndroid(
        program: BillingProgramAndroid,
        developerBillingType: DeveloperBillingTypeAndroid?
    ): Promise<NitroBillingProgramReportingDetailsAndroid> {
        return Promise.async {
            RnIapLog.payload(
                "createBillingProgramReportingDetailsAndroid",
                mapOf("program" to program.name, "developerBillingType" to developerBillingType?.name)
            )
            try {
                val openIapProgram = mapBillingProgram(program)
                val result = openIapStore.createBillingProgramReportingDetails(
                    openIapProgram,
                    mapDeveloperBillingType(developerBillingType)
                )
                val nitroResult = NitroBillingProgramReportingDetailsAndroid(
                    billingProgram = program,
                    externalTransactionToken = result.externalTransactionToken
                )
                RnIapLog.result("createBillingProgramReportingDetailsAndroid", mapOf("hasToken" to true))
                nitroResult
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("createBillingProgramReportingDetailsAndroid", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    override fun showBillingProgramInformationDialogAndroid(
        params: NitroBillingProgramInformationDialogParamsAndroid
    ): Promise<NitroBillingResultAndroid> {
        return Promise.async {
            RnIapLog.payload("showBillingProgramInformationDialogAndroid", mapOf("program" to params.billingProgram.name))
            try {
                val activity = withContext(Dispatchers.Main) {
                    runCatching { context.currentActivity }.getOrNull()
                } ?: throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Activity not available"))
                val result = withContext(Dispatchers.Main) {
                    openIapStore.showBillingProgramInformationDialog(
                        activity,
                        OpenIapBillingProgramInformationDialogParams(
                            billingProgram = mapBillingProgram(params.billingProgram),
                            externalTransactionToken = params.externalTransactionToken
                        )
                    )
                }
                RnIapLog.result("showBillingProgramInformationDialogAndroid", mapOf("responseCode" to result.responseCode))
                NitroBillingResultAndroid(
                    responseCode = result.responseCode.toDouble(),
                    debugMessage = result.debugMessage.wrapVariant(),
                    subResponseCode = mapSubResponseCode(result.subResponseCode)
                )
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("showBillingProgramInformationDialogAndroid", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    override fun showAlternativeBillingOnlyInformationDialogAndroid(): Promise<NitroBillingResultAndroid> =
        Promise.async {
            RnIapLog.payload("showAlternativeBillingOnlyInformationDialogAndroid", null)
            try {
                val activity = withContext(Dispatchers.Main) {
                    runCatching { context.currentActivity }.getOrNull()
                } ?: throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Activity not available"))
                val result = withContext(Dispatchers.Main) {
                    openIapStore.showAlternativeBillingOnlyInformationDialog(activity)
                }
                RnIapLog.result("showAlternativeBillingOnlyInformationDialogAndroid", mapOf("responseCode" to result.responseCode))
                NitroBillingResultAndroid(
                    responseCode = result.responseCode.toDouble(),
                    debugMessage = result.debugMessage.wrapVariant(),
                    subResponseCode = mapSubResponseCode(result.subResponseCode)
                )
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("showAlternativeBillingOnlyInformationDialogAndroid", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }

    override fun showInAppMessagesAndroid(
        params: Variant_NullType_NitroInAppMessageParamsAndroid?
    ): Promise<NitroInAppMessageResultAndroid> {
        return Promise.async {
            val messageParams = params?.asSecondOrNull()
            val categories = messageParams?.categories?.asSecondOrNull()
            RnIapLog.payload("showInAppMessagesAndroid", mapOf("categories" to categories?.map { it.name }))
            try {
                val activity = withContext(Dispatchers.Main) {
                    runCatching { context.currentActivity }.getOrNull()
                } ?: throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Activity not available"))
                val result = withContext(Dispatchers.Main) {
                    openIapStore.showInAppMessages(
                        activity,
                        messageParams?.let {
                            OpenIapInAppMessageParams(
                                categories = categories?.map { category -> mapInAppMessageCategory(category) }
                            )
                        }
                    )
                }
                RnIapLog.result("showInAppMessagesAndroid", mapOf("responseCode" to result.responseCode.name))
                NitroInAppMessageResultAndroid(
                    responseCode = mapInAppMessageResponseCode(result.responseCode),
                    purchaseToken = result.purchaseToken.wrapVariant()
                )
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("showInAppMessagesAndroid", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    override fun launchExternalLinkAndroid(params: NitroLaunchExternalLinkParamsAndroid): Promise<Boolean> {
        return Promise.async {
            RnIapLog.payload("launchExternalLinkAndroid", mapOf(
                "billingProgram" to params.billingProgram.name,
                "launchMode" to params.launchMode.name,
                "linkType" to params.linkType.name,
                "linkUri" to params.linkUri
            ))
            try {

                val activity = withContext(Dispatchers.Main) {
                    runCatching { context.currentActivity }.getOrNull()
                } ?: throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Activity not available"))

                val openIapParams = OpenIapLaunchExternalLinkParams(
                    billingProgram = mapBillingProgram(params.billingProgram),
                    externalTransactionToken = params.externalTransactionToken.unwrapString(),
                    launchMode = mapExternalLinkLaunchMode(params.launchMode),
                    linkType = mapExternalLinkType(params.linkType),
                    linkUri = params.linkUri
                )

                val result = withContext(Dispatchers.Main) {
                    openIapStore.launchExternalLink(activity, openIapParams)
                }
                RnIapLog.result("launchExternalLinkAndroid", result)
                result
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("launchExternalLinkAndroid", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message))
            }
        }
    }

    override fun openRedeemOfferCode(): Promise<Variant_NullType_NitroPurchase> {
        return Promise.async {
            RnIapLog.payload("openRedeemOfferCode", null)
            try {
                val result = withContext(Dispatchers.Main) {
                    redeemOfferCode(openIap, runCatching { context.currentActivity }.getOrNull())
                }
                RnIapLog.result("openRedeemOfferCode", result != null)
                if (result == null) Variant_NullType_NitroPurchase.First(NullType.NULL)
                else Variant_NullType_NitroPurchase.Second(convertToNitroPurchase(result))
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("openRedeemOfferCode", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    override fun isExternalPurchaseLinkAvailable(): Promise<Boolean> {
        return Promise.async {
            RnIapLog.payload("isExternalPurchaseLinkAvailable", null)
            try {
                val available = openIap.isExternalPurchaseLinkAvailable()
                RnIapLog.result("isExternalPurchaseLinkAvailable", available)
                available
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("isExternalPurchaseLinkAvailable", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    override fun openExternalPurchaseLink(request: NitroExternalPurchaseLinkRequest): Promise<NitroExternalPurchaseLinkResult> {
        return Promise.async {
            RnIapLog.payload("openExternalPurchaseLink", mapOf("url" to request.url))
            try {
                val activity = withContext(Dispatchers.Main) {
                    runCatching { context.currentActivity }.getOrNull()
                } ?: throw OpenIapException(toPurchaseError(OpenIapError.DeveloperError(), debugMessage = "Activity not available"))

                val openIapRequest = OpenIapExternalPurchaseLinkRequest(url = request.url)
                val result = withContext(Dispatchers.Main) {
                    openIap.openExternalPurchaseLink(activity, openIapRequest)
                }
                RnIapLog.result("openExternalPurchaseLink", mapOf("status" to result.status.rawValue))
                NitroExternalPurchaseLinkResult(
                    platform = when (result.platform) {
                        OpenIapPlatform.Ios -> IapPlatform.IOS
                        OpenIapPlatform.Android -> IapPlatform.ANDROID
                        // An Android billing client never reports the hosted-checkout or Windows platform.
                        OpenIapPlatform.Web, OpenIapPlatform.Windows ->
                            throw IllegalStateException("openExternalPurchaseLink returned the ${result.platform.rawValue} platform")
                    },
                    reportToken = result.reportToken.wrapVariant(),
                    status = when (result.status) {
                        OpenIapExternalPurchaseLinkStatus.Opened -> ExternalPurchaseLinkStatus.OPENED
                        OpenIapExternalPurchaseLinkStatus.Cancelled -> ExternalPurchaseLinkStatus.CANCELLED
                        OpenIapExternalPurchaseLinkStatus.Unavailable -> ExternalPurchaseLinkStatus.UNAVAILABLE
                    }
                )
            } catch (err: CancellationException) {
                throw err
            } catch (err: Exception) {
                RnIapLog.failure("openExternalPurchaseLink", err)
                val errorType = parseOpenIapError(err)
                throw OpenIapException(toPurchaseError(errorType, debugMessage = err.message), err)
            }
        }
    }

    // Billing Programs helper functions
    private fun mapBillingProgram(program: BillingProgramAndroid): OpenIapBillingProgramAndroid {
        return when (program) {
            BillingProgramAndroid.UNSPECIFIED -> OpenIapBillingProgramAndroid.Unspecified
            BillingProgramAndroid.EXTERNAL_CONTENT_LINK -> OpenIapBillingProgramAndroid.ExternalContentLink
            BillingProgramAndroid.EXTERNAL_OFFER -> OpenIapBillingProgramAndroid.ExternalOffer
            BillingProgramAndroid.EXTERNAL_PAYMENTS -> OpenIapBillingProgramAndroid.ExternalPayments
            BillingProgramAndroid.USER_CHOICE_BILLING -> OpenIapBillingProgramAndroid.UserChoiceBilling
            BillingProgramAndroid.ALTERNATIVE_BILLING_ONLY -> OpenIapBillingProgramAndroid.AlternativeBillingOnly
            BillingProgramAndroid.BILLING_CHOICE -> OpenIapBillingProgramAndroid.BillingChoice
        }
    }

    private fun mapBillingChoiceImageLayout(layout: BillingChoiceImageLayoutAndroid): OpenIapBillingChoiceImageLayout {
        return when (layout) {
            BillingChoiceImageLayoutAndroid.RECTANGULAR_FOUR_BY_ONE -> OpenIapBillingChoiceImageLayout.RectangularFourByOne
            BillingChoiceImageLayoutAndroid.RECTANGULAR_THREE_BY_ONE -> OpenIapBillingChoiceImageLayout.RectangularThreeByOne
            BillingChoiceImageLayoutAndroid.RECTANGULAR_TWO_BY_TWO -> OpenIapBillingChoiceImageLayout.RectangularTwoByTwo
        }
    }

    private fun mapBillingChoiceScreenType(type: OpenIapBillingChoiceScreenType): BillingChoiceScreenTypeAndroid {
        return when (type) {
            OpenIapBillingChoiceScreenType.Unspecified -> BillingChoiceScreenTypeAndroid.UNSPECIFIED
            OpenIapBillingChoiceScreenType.DeveloperRendered -> BillingChoiceScreenTypeAndroid.DEVELOPER_RENDERED
            OpenIapBillingChoiceScreenType.GoogleRendered -> BillingChoiceScreenTypeAndroid.GOOGLE_RENDERED
        }
    }

    private fun mapBillingChoiceScreenTypeToOpenIap(
        type: BillingChoiceScreenTypeAndroid
    ): OpenIapBillingChoiceScreenType {
        return when (type) {
            BillingChoiceScreenTypeAndroid.UNSPECIFIED -> OpenIapBillingChoiceScreenType.Unspecified
            BillingChoiceScreenTypeAndroid.DEVELOPER_RENDERED -> OpenIapBillingChoiceScreenType.DeveloperRendered
            BillingChoiceScreenTypeAndroid.GOOGLE_RENDERED -> OpenIapBillingChoiceScreenType.GoogleRendered
        }
    }

    private fun mapDeveloperBillingType(type: DeveloperBillingTypeAndroid?): OpenIapDeveloperBillingType? {
        return when (type) {
            null, DeveloperBillingTypeAndroid.DEVELOPER_BILLING_TYPE_UNSPECIFIED -> null
            DeveloperBillingTypeAndroid.IN_APP -> OpenIapDeveloperBillingType.InApp
            DeveloperBillingTypeAndroid.EXTERNAL_LINK -> OpenIapDeveloperBillingType.ExternalLink
        }
    }



    private fun mapDeveloperBillingOption(
        option: DeveloperBillingOptionParamsAndroid
    ): OpenIapDeveloperBillingOptionParams {
        val launchMode = when (option.launchMode) {
            null -> null
            DeveloperBillingLaunchModeAndroid.UNSPECIFIED -> OpenIapDeveloperBillingLaunchMode.Unspecified
            DeveloperBillingLaunchModeAndroid.LAUNCH_IN_EXTERNAL_BROWSER_OR_APP ->
                OpenIapDeveloperBillingLaunchMode.LaunchInExternalBrowserOrApp
            DeveloperBillingLaunchModeAndroid.CALLER_WILL_LAUNCH_LINK ->
                OpenIapDeveloperBillingLaunchMode.CallerWillLaunchLink
        }
        return OpenIapDeveloperBillingOptionParams(
            billingProgram = mapBillingProgram(option.billingProgram),
            externalTransactionToken = option.externalTransactionToken.unwrapString(),
            launchMode = launchMode,
            linkUri = option.linkUri.unwrapString()
        )
    }

    private fun mapInAppMessageCategory(category: InAppMessageCategoryAndroid): OpenIapInAppMessageCategory {
        return when (category) {
            InAppMessageCategoryAndroid.UNKNOWN_IN_APP_MESSAGE_CATEGORY_ID -> OpenIapInAppMessageCategory.UnknownInAppMessageCategoryId
            InAppMessageCategoryAndroid.TRANSACTIONAL -> OpenIapInAppMessageCategory.Transactional
        }
    }

    private fun mapInAppMessageResponseCode(code: OpenIapInAppMessageResponseCode): InAppMessageResponseCodeAndroid {
        return when (code) {
            OpenIapInAppMessageResponseCode.NoActionNeeded -> InAppMessageResponseCodeAndroid.NO_ACTION_NEEDED
            OpenIapInAppMessageResponseCode.SubscriptionStatusUpdated -> InAppMessageResponseCodeAndroid.SUBSCRIPTION_STATUS_UPDATED
        }
    }

    private fun mapExternalLinkLaunchMode(mode: ExternalLinkLaunchModeAndroid): OpenIapExternalLinkLaunchMode {
        return when (mode) {
            ExternalLinkLaunchModeAndroid.UNSPECIFIED -> OpenIapExternalLinkLaunchMode.Unspecified
            ExternalLinkLaunchModeAndroid.LAUNCH_IN_EXTERNAL_BROWSER_OR_APP -> OpenIapExternalLinkLaunchMode.LaunchInExternalBrowserOrApp
            ExternalLinkLaunchModeAndroid.CALLER_WILL_LAUNCH_LINK -> OpenIapExternalLinkLaunchMode.CallerWillLaunchLink
        }
    }

    private fun mapExternalLinkType(type: ExternalLinkTypeAndroid): OpenIapExternalLinkType {
        return when (type) {
            ExternalLinkTypeAndroid.UNSPECIFIED -> OpenIapExternalLinkType.Unspecified
            ExternalLinkTypeAndroid.LINK_TO_DIGITAL_CONTENT_OFFER -> OpenIapExternalLinkType.LinkToDigitalContentOffer
            ExternalLinkTypeAndroid.LINK_TO_APP_DOWNLOAD -> OpenIapExternalLinkType.LinkToAppDownload
        }
    }

    // -------------------------------------------------------------------------
    // External Purchase (iOS) - Not supported on Android
    // -------------------------------------------------------------------------

    override fun canPresentExternalPurchaseNoticeIOS(): Promise<Boolean> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun presentExternalPurchaseNoticeSheetIOS(): Promise<ExternalPurchaseNoticeResultIOS> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun presentExternalPurchaseLinkIOS(url: String): Promise<ExternalPurchaseLinkResultIOS> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    // ExternalPurchaseCustomLink (iOS 18.1+) - iOS only stubs
    override fun isEligibleForExternalPurchaseCustomLinkIOS(): Promise<Boolean> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun getExternalPurchaseCustomLinkTokenIOS(tokenType: ExternalPurchaseCustomLinkTokenTypeIOS): Promise<ExternalPurchaseCustomLinkTokenResultIOS> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    override fun showExternalPurchaseCustomLinkNoticeIOS(noticeType: ExternalPurchaseCustomLinkNoticeTypeIOS): Promise<ExternalPurchaseCustomLinkNoticeResultIOS> {
        return Promise.async {
            throw OpenIapException(toPurchaseError(OpenIapError.FeatureNotSupported()))
        }
    }

    // Helper functions to map OpenIAP enum values to Nitro enum values
    private fun mapIapkitPurchaseState(stateName: String): IapkitPurchaseState {
        return when (stateName.uppercase()) {
            "ENTITLED" -> IapkitPurchaseState.ENTITLED
            "PENDING_ACKNOWLEDGMENT", "PENDING-ACKNOWLEDGMENT" -> IapkitPurchaseState.PENDING_ACKNOWLEDGMENT
            "PENDING" -> IapkitPurchaseState.PENDING
            "CANCELED" -> IapkitPurchaseState.CANCELED
            "EXPIRED" -> IapkitPurchaseState.EXPIRED
            "READY_TO_CONSUME", "READY-TO-CONSUME" -> IapkitPurchaseState.READY_TO_CONSUME
            "CONSUMED" -> IapkitPurchaseState.CONSUMED
            "INAUTHENTIC" -> IapkitPurchaseState.INAUTHENTIC
            else -> IapkitPurchaseState.UNKNOWN
        }
    }

    private fun mapIapkitStore(storeName: String): IapStore {
        return when (storeName.uppercase()) {
            "APPLE" -> IapStore.APPLE
            "GOOGLE" -> IapStore.GOOGLE
            "HORIZON" -> IapStore.HORIZON
            "AMAZON" -> IapStore.AMAZON
            else -> IapStore.UNKNOWN
        }
    }

    private fun mapPurchaseVerificationProvider(providerName: String): PurchaseVerificationProvider {
        return when (providerName.uppercase()) {
            "IAPKIT" -> PurchaseVerificationProvider.IAPKIT
            else -> PurchaseVerificationProvider.NONE
        }
    }

    /**
     * Read IAPKit API key from AndroidManifest.xml meta-data.
     * Host app sets: <meta-data android:name="dev.iapkit.API_KEY" android:value="..." />
     */
    private fun getIapkitApiKeyFromManifest(): String? {
        return try {
            val appInfo = context.packageManager.getApplicationInfo(
                context.packageName,
                android.content.pm.PackageManager.GET_META_DATA
            )
            appInfo.metaData?.getString("dev.iapkit.API_KEY")
        } catch (e: Exception) {
            null
        }
    }

    private fun toErrorResult(
        error: OpenIapError,
        productId: String? = null,
        debugMessage: String? = null,
        messageOverride: String? = null
    ): NitroPurchaseResult {
        val purchaseError = toPurchaseError(error, productId, debugMessage, messageOverride)
        return NitroPurchaseResult(
            responseCode = purchaseError.responseCode?.toDouble() ?: -1.0,
            debugMessage = purchaseError.debugMessage,
            code = purchaseError.code.rawValue,
            message = purchaseError.message,
            purchaseToken = null,
            productId = purchaseError.productId,
            productIds = purchaseError.productIds?.toTypedArray(),
            productType = purchaseError.productType,
            isEmptyProductList = purchaseError.isEmptyProductList,
            subResponseCodeAndroid = mapSubResponseCode(purchaseError.subResponseCodeAndroid)
        )
    }
}

private fun JSONObject.toPurchaseMap(): Map<String, Any?> = keys().asSequence().associateWith { key ->
    fun value(raw: Any?): Any? = when (raw) {
        JSONObject.NULL -> null
        is JSONObject -> raw.toPurchaseMap()
        is JSONArray -> (0 until raw.length()).map { value(raw.opt(it)) }
        else -> raw
    }
    value(opt(key))
}
