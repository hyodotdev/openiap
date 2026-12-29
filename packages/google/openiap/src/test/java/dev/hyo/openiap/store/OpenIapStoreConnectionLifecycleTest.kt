package dev.hyo.openiap.store

import dev.hyo.openiap.DeveloperProvidedBillingDetailsAndroid
import dev.hyo.openiap.FetchProductsResult
import dev.hyo.openiap.FetchProductsResultProducts
import dev.hyo.openiap.IapStore
import dev.hyo.openiap.MutationAcknowledgePurchaseAndroidHandler
import dev.hyo.openiap.MutationConsumePurchaseAndroidHandler
import dev.hyo.openiap.MutationEndConnectionHandler
import dev.hyo.openiap.MutationFinishTransactionHandler
import dev.hyo.openiap.MutationInitConnectionHandler
import dev.hyo.openiap.MutationRequestPurchaseHandler
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.OpenIapProtocol
import dev.hyo.openiap.PendingPurchaseUpdateAndroid
import dev.hyo.openiap.Purchase
import dev.hyo.openiap.PurchaseAndroid
import dev.hyo.openiap.PurchaseState
import dev.hyo.openiap.QueryFetchProductsHandler
import dev.hyo.openiap.QueryGetAvailablePurchasesHandler
import dev.hyo.openiap.RequestPurchaseProps
import dev.hyo.openiap.RequestPurchaseResult
import dev.hyo.openiap.RequestPurchaseResultPurchases
import dev.hyo.openiap.UserChoiceBillingDetails
import dev.hyo.openiap.listener.OpenIapConnectionStateListener
import dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener
import java.lang.reflect.Proxy
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class OpenIapStoreConnectionLifecycleTest {
    @Test
    fun `an empty purchase completion does not label a later error with its sku`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        module.purchaseResult = RequestPurchaseResultPurchases(emptyList())

        try {
            store.requestPurchase(RequestPurchaseProps.fromJson(mapOf(
                "requestPurchase" to mapOf("google" to mapOf("skus" to listOf("coins"))),
            )))
            module.emitError(OpenIapError.PurchaseFailed("Unrelated store error"))

            assertFalse(store.status.value.loadings.purchasing.contains("coins"))
            assertNull(store.status.value.lastPurchaseResult?.productId)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a refused double tap leaves the purchase in flight untouched`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        val coins = RequestPurchaseProps.fromJson(mapOf(
            "requestPurchase" to mapOf("google" to mapOf("skus" to listOf("coins"))),
        ))
        val firstResult = CompletableDeferred<RequestPurchaseResult?>()

        try {
            module.onRequestPurchase = { firstResult.await() }
            val first = async { store.requestPurchase(coins) }
            runCurrent()
            var nativeRequests = 0
            module.onRequestPurchase = { nativeRequests++; null }
            val heard = mutableListOf<OpenIapError>()
            // A listener that throws does not stop the others or replace the refusal.
            store.addPurchaseErrorListener { if (it is OpenIapError.PurchaseInProgress) error("listener failure") }
            store.addPurchaseErrorListener { heard += it }

            val premium = RequestPurchaseProps.fromJson(mapOf(
                "requestPurchase" to mapOf("google" to mapOf("skus" to listOf("premium"))),
            ))
            val refused = listOf(coins, premium, coins).map { runCatching { store.requestPurchase(it) } }

            assertTrue(refused.all { it.exceptionOrNull() is OpenIapError.PurchaseInProgress })
            assertEquals("refused before native admission", 0, nativeRequests)
            assertEquals("each refusal reaches the error listeners", 3, heard.count { it is OpenIapError.PurchaseInProgress })
            assertEquals(setOf("coins"), store.status.value.loadings.purchasing)
            assertNull(store.status.value.lastError)
            module.emitError(OpenIapError.PurchaseFailed("The first purchase failed"))
            assertEquals("coins", store.status.value.lastPurchaseResult?.productId)
            firstResult.complete(RequestPurchaseResultPurchases(emptyList()))
            first.await()
            assertFalse(store.status.value.loadings.purchasing.contains("coins"))
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a listener starts the next purchase when the outcome arrives`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        val coins = RequestPurchaseProps.fromJson(mapOf(
            "requestPurchase" to mapOf("google" to mapOf("skus" to listOf("coins"))),
        ))
        val bought = PurchaseAndroid(
            id = "transaction-id",
            isAutoRenewing = false,
            productId = "coins",
            purchaseState = PurchaseState.Purchased,
            purchaseToken = "purchase-token",
            quantity = 1,
            store = IapStore.Google,
            storeId = "play",
            transactionDate = 1.0,
        )
        val choice = UserChoiceBillingDetails(externalTransactionToken = "token", products = listOf("coins"))
        val developerChoice = DeveloperProvidedBillingDetailsAndroid(products = emptyList())
        val outcomes = listOf<() -> Unit>(
            { module.emitPurchase(bought) },
            { module.emitError(OpenIapError.UserCancelled()) },
            { module.userChoiceBillingListeners.toList().forEach { it.onUserChoiceBilling(choice) } },
            { module.developerProvidedBillingListeners.toList().forEach { it.onDeveloperProvidedBilling(developerChoice) } },
        )

        try {
            for (emitOutcome in outcomes) {
                val nativeResults = ArrayDeque<CompletableDeferred<RequestPurchaseResult?>>()
                module.onRequestPurchase = { CompletableDeferred<RequestPurchaseResult?>().also(nativeResults::add).await() }
                val first = async { store.requestPurchase(coins) }
                runCurrent()
                // The module reports the outcome before the first call returns, as Play does.
                var next: kotlinx.coroutines.Deferred<RequestPurchaseResult?>? = null
                val startNext = { next = async(start = kotlinx.coroutines.CoroutineStart.UNDISPATCHED) { store.requestPurchase(coins) } }
                val onUpdate = OpenIapPurchaseUpdateListener { startNext() }
                // A refusal must not start another request, or a regression here would recurse.
                val onError = OpenIapPurchaseErrorListener { if (it !is OpenIapError.PurchaseInProgress) startNext() }
                val onChoice = OpenIapUserChoiceBillingListener { startNext() }
                val onDeveloperChoice = OpenIapDeveloperProvidedBillingListener { startNext() }
                store.addPurchaseUpdateListener(onUpdate)
                store.addPurchaseErrorListener(onError)
                store.addUserChoiceBillingListener(onChoice)
                store.addDeveloperProvidedBillingListener(onDeveloperChoice)
                emitOutcome()
                store.removePurchaseUpdateListener(onUpdate)
                store.removePurchaseErrorListener(onError)
                store.removeUserChoiceBillingListener(onChoice)
                store.removeDeveloperProvidedBillingListener(onDeveloperChoice)

                assertEquals("the next request reaches the module", 2, nativeResults.size)
                nativeResults.removeFirst().complete(RequestPurchaseResultPurchases(emptyList()))
                first.await()
                assertEquals("the first call's return keeps the next request flagged", setOf("coins"), store.status.value.loadings.purchasing)
                module.emitError(OpenIapError.PurchaseFailed("The next purchase failed"))
                assertEquals("and its sku", "coins", store.status.value.lastPurchaseResult?.productId)
                nativeResults.removeFirst().complete(RequestPurchaseResultPurchases(emptyList()))
                next!!.await()
                assertTrue(store.status.value.loadings.purchasing.isEmpty())
            }
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a repeated developer billing choice leaves the next request in flight`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        val nativeResults = ArrayDeque<CompletableDeferred<RequestPurchaseResult?>>()
        module.onRequestPurchase = { CompletableDeferred<RequestPurchaseResult?>().also(nativeResults::add).await() }
        val choice = DeveloperProvidedBillingDetailsAndroid(externalTransactionToken = "token", products = emptyList())
        fun choose() = module.developerProvidedBillingListeners.toList().forEach { it.onDeveloperProvidedBilling(choice) }

        try {
            val first = async { store.requestPurchase(purchaseProps("coins")) }
            runCurrent()
            choose()
            assertTrue(store.status.value.loadings.purchasing.isEmpty())
            val next = async { store.requestPurchase(purchaseProps("coins")) }
            runCurrent()
            choose()
            assertEquals(setOf("coins"), store.status.value.loadings.purchasing)
            nativeResults.forEach { it.complete(RequestPurchaseResultPurchases(emptyList())) }
            first.await()
            next.await()
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `an event for another product leaves the purchase in flight untouched`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        val nativeResult = CompletableDeferred<RequestPurchaseResult?>()
        module.onRequestPurchase = { nativeResult.await() }

        try {
            val request = async { store.requestPurchase(purchaseProps("coins")) }
            runCurrent()
            // A purchase that was pending completes in the background while the sheet is up.
            module.emitPurchase(purchase("gems"))
            assertEquals(setOf("coins"), store.status.value.loadings.purchasing)
            module.emitError(OpenIapError.PurchaseFailed("Another purchase failed").withProductId("gems"))
            assertEquals(setOf("coins"), store.status.value.loadings.purchasing)
            assertEquals("gems", store.status.value.lastPurchaseResult?.productId)

            module.emitError(OpenIapError.PurchaseFailed("The purchase failed"))
            assertEquals("an error naming no product ends it", "coins", store.status.value.lastPurchaseResult?.productId)
            assertTrue(store.status.value.loadings.purchasing.isEmpty())
            nativeResult.complete(RequestPurchaseResultPurchases(emptyList()))
            request.await()
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a deferred plan change reported under the old product ends its request`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        val nativeResult = CompletableDeferred<RequestPurchaseResult?>()
        module.onRequestPurchase = { nativeResult.await() }
        val change = RequestPurchaseProps.fromJson(mapOf(
            "requestSubscription" to mapOf("google" to mapOf(
                "skus" to listOf("basic"),
                "subscriptionProductReplacementParams" to mapOf(
                    "oldProductId" to "premium",
                    "replacementMode" to "deferred",
                ),
            )),
            "type" to "subs",
        ))

        try {
            val request = async { store.requestPurchase(change) }
            runCurrent()
            assertEquals(setOf("basic"), store.status.value.loadings.purchasing)
            module.emitPurchase(purchase("premium"))
            assertTrue(store.status.value.loadings.purchasing.isEmpty())
            nativeResult.complete(RequestPurchaseResultPurchases(emptyList()))
            request.await()
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a purchase that answers the request under another id ends it`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        val planChange = purchase("basic").copy(
            pendingPurchaseUpdateAndroid = PendingPurchaseUpdateAndroid(products = listOf("premium"), purchaseToken = "change-token"),
        )
        val answers = listOf(
            listOf("coins", "gems") to purchase("gems"),
            // A plan change still to be paid arrives on the subscription it replaces.
            listOf("premium") to planChange,
            // Horizon reports a subscription under its base SKU plus a term suffix.
            listOf("premium") to purchase("premium:SUBSCRIPTION__MONTHLY"),
        )

        try {
            for ((skus, answer) in answers) {
                val nativeResult = CompletableDeferred<RequestPurchaseResult?>()
                module.onRequestPurchase = { nativeResult.await() }
                val request = async { store.requestPurchase(purchaseProps(*skus.toTypedArray())) }
                runCurrent()

                module.emitPurchase(purchase("unrelated"))
                assertEquals("another product's purchase keeps it", setOf(skus.first()), store.status.value.loadings.purchasing)
                module.emitPurchase(answer)
                assertTrue("${answer.productId} ends $skus", store.status.value.loadings.purchasing.isEmpty())
                nativeResult.complete(RequestPurchaseResultPurchases(listOf(answer)))
                request.await()
            }
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a request the module refuses leaves the dispatched purchase's sku`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)

        try {
            // The module answers before the purchase ends, so the store's own guard is free again.
            store.requestPurchase(RequestPurchaseProps.fromJson(mapOf(
                "requestPurchase" to mapOf("google" to mapOf("skus" to listOf("coins"))),
            )))
            module.onRequestPurchase = { throw OpenIapError.PurchaseInProgress() }
            val refused = runCatching {
                store.requestPurchase(RequestPurchaseProps.fromJson(mapOf(
                    "requestPurchase" to mapOf("google" to mapOf("skus" to listOf("premium"))),
                )))
            }
            module.emitError(OpenIapError.PurchaseFailed("The dispatched purchase failed"))

            assertTrue(refused.exceptionOrNull() is OpenIapError.PurchaseInProgress)
            assertEquals("coins", store.status.value.lastPurchaseResult?.productId)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a dispatched purchase without a result keeps its sku until its error event`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)

        try {
            store.requestPurchase(RequestPurchaseProps.fromJson(mapOf(
                "requestPurchase" to mapOf("google" to mapOf("skus" to listOf("coins"))),
            )))
            module.emitError(OpenIapError.PurchaseFailed("Dispatched purchase failed"))

            assertEquals("coins", store.status.value.lastPurchaseResult?.productId)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `purchase updates survive a connection cycle`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        val purchase = PurchaseAndroid(
            id = "transaction-id",
            isAutoRenewing = false,
            productId = "premium",
            purchaseState = PurchaseState.Purchased,
            purchaseToken = "purchase-token",
            quantity = 1,
            store = IapStore.Google,
            storeId = "play",
            transactionDate = 1.0,
        )
        module.availablePurchases = listOf(purchase)

        try {
            assertEquals(1, module.purchaseUpdateListeners.size)
            assertEquals(1, module.purchaseErrorListeners.size)
            assertTrue(store.initConnection())
            assertEquals(1, module.purchaseUpdateListeners.size)
            assertEquals(1, module.purchaseErrorListeners.size)
            assertTrue(store.endConnection())
            assertEquals(0, module.purchaseUpdateListeners.size)
            assertEquals(0, module.purchaseErrorListeners.size)
            assertTrue(store.initConnection())
            assertEquals(1, module.purchaseUpdateListeners.size)
            assertEquals(1, module.purchaseErrorListeners.size)

            module.emitPurchase(purchase)
            assertEquals(purchase, store.currentPurchase.value)

            advanceUntilIdle()
            assertEquals(1, module.availablePurchaseRequests)
            assertEquals(listOf(purchase), store.availablePurchases.value)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a purchase that awaits payment is not reported as successful`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)
        fun result() = store.status.value.lastPurchaseResult?.let { it.status to it.message }

        try {
            module.emitPurchase(purchase("coins").copy(purchaseState = PurchaseState.Pending))
            assertEquals(PurchaseResultStatus.Info to "Purchase pending", result())
            module.emitPurchase(purchase("coins"))
            assertEquals(PurchaseResultStatus.Success to "Purchase successful", result())
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a service drop clears isConnected`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)

        try {
            assertTrue(store.initConnection())
            assertTrue(store.isConnected.value)

            module.emitBillingServiceDisconnected()
            assertFalse(store.isConnected.value)

            assertTrue(store.endConnection())
            module.emitBillingServiceDisconnected()
            assertEquals(0, module.connectionStateListeners.size)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a failed setup clears isConnected, a refused rebuild keeps it`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)

        try {
            assertTrue(store.initConnection())
            module.connectionError = OpenIapError.DeveloperError("purchase in progress")
            assertTrue(runCatching { store.initConnection() }.exceptionOrNull() is OpenIapError.DeveloperError)
            assertTrue(store.isConnected.value)

            module.connectionError = OpenIapError.BillingUnavailable("no account")
            assertTrue(runCatching { store.initConnection() }.exceptionOrNull() is OpenIapError.BillingUnavailable)
            assertFalse(store.isConnected.value)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `listeners return after a failed reconnect`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)

        try {
            assertTrue(store.initConnection())
            assertTrue(store.endConnection())
            module.connectionResult = false

            assertFalse(store.initConnection())
            assertEquals(1, module.purchaseUpdateListeners.size)
            assertEquals(1, module.purchaseErrorListeners.size)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `failed disconnect keeps connection listeners`() = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val module = FakeOpenIapProtocol()
        val store = OpenIapStore(module.protocol)

        try {
            assertTrue(store.initConnection())
            module.endConnectionError = IllegalStateException("disconnect failed")

            try {
                store.endConnection()
                fail("Expected endConnection to throw")
            } catch (error: IllegalStateException) {
                assertEquals("disconnect failed", error.message)
            }

            assertTrue(store.isConnected.value)
            assertEquals(1, module.purchaseUpdateListeners.size)
            assertEquals(1, module.purchaseErrorListeners.size)
        } finally {
            store.clear()
            Dispatchers.resetMain()
        }
    }

    private fun purchaseProps(vararg skus: String): RequestPurchaseProps = RequestPurchaseProps.fromJson(
        mapOf("requestPurchase" to mapOf("google" to mapOf("skus" to skus.toList()))),
    )

    private fun purchase(productId: String) = PurchaseAndroid(
        id = "$productId-transaction",
        isAutoRenewing = false,
        productId = productId,
        purchaseState = PurchaseState.Purchased,
        purchaseToken = "$productId-token",
        quantity = 1,
        store = IapStore.Google,
        storeId = "play",
        transactionDate = 1.0,
    )
}

internal class FakeOpenIapProtocol {
    val purchaseUpdateListeners = linkedSetOf<OpenIapPurchaseUpdateListener>()
    val purchaseErrorListeners = linkedSetOf<OpenIapPurchaseErrorListener>()
    val connectionStateListeners = linkedSetOf<OpenIapConnectionStateListener>()
    val userChoiceBillingListeners = linkedSetOf<OpenIapUserChoiceBillingListener>()
    val developerProvidedBillingListeners = linkedSetOf<OpenIapDeveloperProvidedBillingListener>()
    var availablePurchases: List<Purchase> = emptyList()
    var availablePurchaseRequests = 0
    var connectionResult = true
    var connectionError: OpenIapError? = null
    var endConnectionError: Exception? = null
    var purchaseResult: RequestPurchaseResult? = null
    var fetchProductsResult: FetchProductsResult = FetchProductsResultProducts(emptyList())
    val finishTransactionCalls = java.util.concurrent.atomic.AtomicInteger(0)
    var storeAcceptsFinish = true
    val finishedTokens = mutableListOf<String>()

    private val initConnection: MutationInitConnectionHandler = { connectionError?.let { throw it } ?: connectionResult }
    private val fetchProducts: QueryFetchProductsHandler = { fetchProductsResult }
    var finishDelayMillis = 0L
    var finishError: Exception? = null
    // A finish waits here while set, so tests can hold an attempt in flight.
    var finishGate: kotlinx.coroutines.CompletableDeferred<Unit>? = null
    private val finishTransaction: MutationFinishTransactionHandler = { _, _ ->
        finishTransactionCalls.incrementAndGet()
        kotlinx.coroutines.delay(finishDelayMillis)
        finishGate?.await()
        finishError?.let { throw it }
    }
    private val acknowledgePurchase: MutationAcknowledgePurchaseAndroidHandler = { token ->
        finishedTokens += "acknowledge:$token"
        storeAcceptsFinish
    }
    private val consumePurchase: MutationConsumePurchaseAndroidHandler = { token ->
        finishedTokens += "consume:$token"
        storeAcceptsFinish
    }
    private val endConnection: MutationEndConnectionHandler = {
        endConnectionError?.let { throw it }
        true
    }
    private val getAvailablePurchases: QueryGetAvailablePurchasesHandler = {
        availablePurchaseRequests += 1
        availablePurchases
    }
    var onRequestPurchase: suspend () -> RequestPurchaseResult? = { purchaseResult }
    private val requestPurchase: MutationRequestPurchaseHandler = { onRequestPurchase() }

    val protocol: OpenIapProtocol = Proxy.newProxyInstance(
        OpenIapProtocol::class.java.classLoader,
        arrayOf(OpenIapProtocol::class.java),
    ) { proxy, method, args ->
        when (method.name) {
            "getInitConnection" -> initConnection
            "getEndConnection" -> endConnection
            "getGetAvailablePurchases" -> getAvailablePurchases
            "getRequestPurchase" -> requestPurchase
            "getFetchProducts" -> fetchProducts
            "getFinishTransaction" -> finishTransaction
            "getAcknowledgePurchaseAndroid" -> acknowledgePurchase
            "getConsumePurchaseAndroid" -> consumePurchase
            "addPurchaseUpdateListener" -> {
                purchaseUpdateListeners += args.single() as OpenIapPurchaseUpdateListener
                Unit
            }
            "removePurchaseUpdateListener" -> {
                purchaseUpdateListeners -= args.single() as OpenIapPurchaseUpdateListener
                Unit
            }
            "addPurchaseErrorListener" -> {
                purchaseErrorListeners += args.single() as OpenIapPurchaseErrorListener
                Unit
            }
            "removePurchaseErrorListener" -> {
                purchaseErrorListeners -= args.single() as OpenIapPurchaseErrorListener
                Unit
            }
            "addUserChoiceBillingListener" -> {
                userChoiceBillingListeners += args.single() as OpenIapUserChoiceBillingListener
                Unit
            }
            "removeUserChoiceBillingListener" -> {
                userChoiceBillingListeners -= args.single() as OpenIapUserChoiceBillingListener
                Unit
            }
            "addDeveloperProvidedBillingListener" -> {
                developerProvidedBillingListeners += args.single() as OpenIapDeveloperProvidedBillingListener
                Unit
            }
            "removeDeveloperProvidedBillingListener" -> {
                developerProvidedBillingListeners -= args.single() as OpenIapDeveloperProvidedBillingListener
                Unit
            }
            "addConnectionStateListener" -> {
                connectionStateListeners += args.single() as OpenIapConnectionStateListener
                Unit
            }
            "removeConnectionStateListener" -> {
                connectionStateListeners -= args.single() as OpenIapConnectionStateListener
                Unit
            }
            "setActivity" -> Unit
            "equals" -> proxy === args.single()
            "hashCode" -> System.identityHashCode(proxy)
            "toString" -> "FakeOpenIapProtocol"
            else -> error("Unexpected OpenIapProtocol call: ${method.name}")
        }
    } as OpenIapProtocol

    fun emitPurchase(purchase: Purchase) {
        for (listener in purchaseUpdateListeners) {
            listener.onPurchaseUpdated(purchase)
        }
    }

    fun emitBillingServiceDisconnected() {
        for (listener in connectionStateListeners) {
            listener.onBillingServiceDisconnected()
        }
    }

    fun emitError(error: OpenIapError) {
        for (listener in purchaseErrorListeners) {
            listener.onPurchaseError(error)
        }
    }
}
