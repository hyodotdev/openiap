package io.github.hyochan.kmpiap

import android.content.ContextWrapper
import dev.hyo.openiap.MutationAcknowledgePurchaseAndroidHandler
import dev.hyo.openiap.MutationConsumePurchaseAndroidHandler
import dev.hyo.openiap.MutationEndConnectionHandler
import dev.hyo.openiap.MutationInitConnectionHandler
import dev.hyo.openiap.MutationRequestPurchaseHandler
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.QueryGetActiveSubscriptionsHandler
import dev.hyo.openiap.listener.OpenIapConnectionStateListener
import dev.hyo.openiap.listener.OpenIapDeveloperProvidedBillingListener
import dev.hyo.openiap.listener.OpenIapPurchaseErrorListener
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import dev.hyo.openiap.listener.OpenIapUserChoiceBillingListener
import io.github.hyochan.kmpiap.openiap.BillingProgramAndroid
import io.github.hyochan.kmpiap.openiap.ErrorCode
import io.github.hyochan.kmpiap.openiap.InitConnectionConfig
import io.github.hyochan.kmpiap.openiap.ProductQueryType
import io.github.hyochan.kmpiap.openiap.PurchaseError
import io.github.hyochan.kmpiap.openiap.PurchaseVerificationProvider
import io.github.hyochan.kmpiap.openiap.RequestPurchaseAndroidProps
import io.github.hyochan.kmpiap.openiap.RequestPurchaseProps
import io.github.hyochan.kmpiap.openiap.RequestPurchasePropsByPlatforms
import io.github.hyochan.kmpiap.openiap.RequestPurchaseResultPurchases
import io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitAmazonProps
import io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitGoogleProps
import io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitHorizonProps
import io.github.hyochan.kmpiap.openiap.RequestVerifyPurchaseWithIapkitProps
import io.github.hyochan.kmpiap.openiap.SubResponseCodeAndroid
import io.github.hyochan.kmpiap.openiap.VerifyPurchaseHorizonOptions
import io.github.hyochan.kmpiap.openiap.VerifyPurchaseProps
import io.github.hyochan.kmpiap.openiap.VerifyPurchaseResultHorizon
import io.github.hyochan.kmpiap.openiap.VerifyPurchaseWithProviderProps
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.yield
import java.util.concurrent.CopyOnWriteArraySet
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

@OptIn(ExperimentalCoroutinesApi::class)
class OpenIapDelegateTest {
    @Test
    // Runs once per flavor task; CI runs the Play, Horizon, and Amazon tasks.
    fun `the flavor under test delegates to openiap-google`() {
        assertTrue(createPlatformInAppPurchase() is OpenIapDelegateInAppPurchaseAndroid)
    }

    @Test
    fun `a restore burst reaches a collector still busy with the first purchase`() = runBlocking {
        val attached = AttachedListeners()
        val module = fakeModule { method, args ->
            check(attached.record(method, args)) { "Unexpected call: $method" }
            null
        }
        val delegate = delegateFor(Store.HORIZON, module, registerListeners = true)
        val firstHandled = CompletableDeferred<Unit>()
        val received = mutableListOf<String>()
        val collector = launch(start = CoroutineStart.UNDISPATCHED) {
            delegate.purchaseUpdatedListener.take(3).collect { purchase ->
                received += purchase.productId
                firstHandled.await()
            }
        }
        val listener = attached.get<OpenIapPurchaseUpdateListener>("PurchaseUpdateListener")

        listener.onPurchaseUpdated(nativePurchase("restored-0"))
        yield() // the collector takes the first purchase and stays busy with it
        listener.onPurchaseUpdated(nativePurchase("restored-1"))
        listener.onPurchaseUpdated(nativePurchase("restored-2"))
        firstHandled.complete(Unit)

        withTimeout(5_000) { collector.join() }
        assertEquals(listOf("restored-0", "restored-1", "restored-2"), received)
    }

    @Test
    fun `Play throws the failure its purchase request reported, once`() = runBlocking {
        for (store in listOf(Store.PLAY_STORE, Store.HORIZON)) {
            val errorListeners = CopyOnWriteArraySet<OpenIapPurchaseErrorListener>()
            val request: MutationRequestPurchaseHandler = {
                errorListeners.forEach { it.onPurchaseError(OpenIapError.UserCancelled("cancelled")) }
                dev.hyo.openiap.RequestPurchaseResultPurchases(emptyList())
            }
            val module = fakeModule { method, args ->
                when (method) {
                    "addPurchaseErrorListener" -> errorListeners.add(args!![0] as OpenIapPurchaseErrorListener)
                    "removePurchaseErrorListener" -> errorListeners.remove(args!![0])
                    "getRequestPurchase" -> request
                    else -> if (method.endsWith("Listener")) null else error("Unexpected call: $method")
                }
            }
            val delegate = delegateFor(store, module, registerListeners = true)
            val events = mutableListOf<PurchaseError>()
            val collector = launch(start = CoroutineStart.UNDISPATCHED) {
                delegate.purchaseErrorListener.collect { events += it }
            }

            if (store == Store.PLAY_STORE) {
                val failure = assertFailsWith<PurchaseException> { delegate.requestPurchase(purchaseRequest()) }
                assertEquals(ErrorCode.UserCancelled, failure.error.code)
            } else {
                // Horizon keeps returning the empty result it always has.
                val result = delegate.requestPurchase(purchaseRequest()) as RequestPurchaseResultPurchases
                assertEquals(emptyList(), result.value)
            }
            yield()
            collector.cancel()
            assertEquals(listOf(ErrorCode.UserCancelled), events.map { it.code }, "$store events")
            assertEquals(1, errorListeners.size, "$store request listener detached")
        }
    }

    @Test
    fun `a Play request ignores failures reported for other products`() = runBlocking {
        val errorListeners = CopyOnWriteArraySet<OpenIapPurchaseErrorListener>()
        val request: MutationRequestPurchaseHandler = {
            errorListeners.forEach { it.onPurchaseError(OpenIapError.SkuNotFound("other-product")) }
            dev.hyo.openiap.RequestPurchaseResultPurchases(emptyList())
        }
        val module = fakeModule { method, args ->
            when (method) {
                "addPurchaseErrorListener" -> errorListeners.add(args!![0] as OpenIapPurchaseErrorListener)
                "removePurchaseErrorListener" -> errorListeners.remove(args!![0])
                "getRequestPurchase" -> request
                else -> error("Unexpected call: $method")
            }
        }

        val result = delegateFor(Store.PLAY_STORE, module).requestPurchase(purchaseRequest())

        assertEquals(emptyList(), (result as RequestPurchaseResultPurchases).value)
    }

    @Test
    // The delegate drops the old 60 s UserCancelled timeout; openiap-google owns flow timeouts.
    fun `the delegate adds no purchase timeout of its own`() = runTest {
        val request: MutationRequestPurchaseHandler = {
            delay(10 * 60_000L)
            dev.hyo.openiap.RequestPurchaseResultPurchases(listOf(nativePurchase("premium")))
        }
        val module = fakeModule { method, _ ->
            when (method) {
                "getRequestPurchase" -> request
                else -> if (method.endsWith("Listener")) null else error("Unexpected call: $method")
            }
        }

        val result = delegateFor(Store.PLAY_STORE, module).requestPurchase(purchaseRequest())

        assertEquals("premium", (result as RequestPurchaseResultPurchases).value?.single()?.productId)
    }

    @Test
    fun `every store throws when it refuses an acknowledge or consume`() = runBlocking {
        val rejected: MutationAcknowledgePurchaseAndroidHandler = { false }
        val notConsumed: MutationConsumePurchaseAndroidHandler = { false }
        val module = fakeModule { method, _ ->
            when (method) {
                "getAcknowledgePurchaseAndroid" -> rejected
                "getConsumePurchaseAndroid" -> notConsumed
                else -> error("Unexpected call: $method")
            }
        }

        for (store in listOf(Store.PLAY_STORE, Store.HORIZON, Store.AMAZON, Store.UNKNOWN)) {
            val delegate = delegateFor(store, module)
            for (finish in listOf<suspend () -> Boolean>(
                { delegate.acknowledgePurchaseAndroid("token") },
                { delegate.consumePurchaseAndroid("token") },
            )) assertEquals(ErrorCode.ServiceError, assertFailsWith<PurchaseException> { finish() }.error.code, "$store")
        }
    }

    @Test
    fun `an empty subscription filter reaches the store unchanged`() = runBlocking {
        val queries = mutableListOf<List<String>?>()
        val active: QueryGetActiveSubscriptionsHandler = { queries += it; emptyList() }
        val module = fakeModule { method, _ ->
            check(method == "getGetActiveSubscriptions") { "Unexpected call: $method" }
            active
        }

        delegateFor(Store.PLAY_STORE, module).getActiveSubscriptions(emptyList())

        assertEquals(listOf<List<String>?>(emptyList()), queries)
    }

    @Test
    fun `Play choice resolvers fail fast unless initConnection enabled their program`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            val attached = AttachedListeners()
            val init: MutationInitConnectionHandler = { true }
            val module = fakeModule { method, args ->
                when {
                    attached.record(method, args) -> null
                    method == "setActivity" -> null
                    method == "getInitConnection" -> init
                    else -> error("Unexpected call: $method")
                }
            }
            val play = delegateFor(Store.PLAY_STORE, module, context = ContextWrapper(null), registerListeners = true)
            // Collecting the listener flow before initConnection is the documented pattern.
            val collected = async(start = CoroutineStart.UNDISPATCHED) {
                play.developerProvidedBillingListenerAndroid.first()
            }

            for (resolver in listOf<suspend () -> Any>(
                { play.userChoiceBillingAndroid() },
                { play.developerProvidedBillingAndroid() },
            )) {
                val failure = assertFailsWith<PurchaseException> { withTimeout(1_000) { resolver() } }
                assertEquals(ErrorCode.DeveloperError, failure.error.code)
            }

            assertTrue(play.initConnection(InitConnectionConfig(enableBillingProgramAndroid = BillingProgramAndroid.ExternalPayments)))
            val resolved = async(start = CoroutineStart.UNDISPATCHED) { play.developerProvidedBillingAndroid() }
            assertEquals(
                ErrorCode.DeveloperError,
                assertFailsWith<PurchaseException> { withTimeout(1_000) { play.userChoiceBillingAndroid() } }.error.code,
            )
            attached.get<OpenIapDeveloperProvidedBillingListener>("DeveloperProvidedBillingListener").onDeveloperProvidedBilling(
                dev.hyo.openiap.DeveloperProvidedBillingDetailsAndroid.fromJson(
                    mapOf("externalTransactionToken" to "developer-token", "products" to emptyList<Any>())
                )
            )

            assertEquals("developer-token", resolved.await().externalTransactionToken)
            assertEquals("developer-token", collected.await().externalTransactionToken)
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `Play rejects requestPurchase under the external-offer program`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            val init: MutationInitConnectionHandler = { true }
            val module = fakeModule { method, _ ->
                when (method) {
                    "setActivity" -> null
                    "getInitConnection" -> init
                    else -> error("Unexpected call: $method")
                }
            }
            val play = delegateFor(Store.PLAY_STORE, module, context = ContextWrapper(null))
            assertTrue(play.initConnection(InitConnectionConfig(enableBillingProgramAndroid = BillingProgramAndroid.ExternalOffer)))

            val failure = assertFailsWith<PurchaseException> { play.requestPurchase(purchaseRequest()) }

            assertEquals(ErrorCode.FeatureNotSupported, failure.error.code)
            assertTrue(failure.error.message.contains("launchExternalLinkAndroid"))
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a Play outcome collector can start the next purchase before the finished request returns`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            for (outcome in listOf("error", "purchase", "user choice")) {
                val play = FakePlay()
                val delegate = delegateFor(Store.PLAY_STORE, play.module, registerListeners = true)
                // Main is unconfined here, as Main.immediate is for a collector on the main thread.
                val next = async(Dispatchers.Main, start = CoroutineStart.UNDISPATCHED) {
                    when (outcome) {
                        "error" -> delegate.purchaseErrorListener.first()
                        "purchase" -> delegate.purchaseUpdatedListener.first()
                        else -> delegate.userChoiceBillingListenerAndroid.first()
                    }
                    runCatching { delegate.requestPurchase(purchaseRequest("next")) }
                }
                val first = async(start = CoroutineStart.UNDISPATCHED) {
                    runCatching { delegate.requestPurchase(purchaseRequest()) }
                }

                when (outcome) {
                    "error" -> play.fail(OpenIapError.ItemUnavailable("unavailable").withProductId("premium"))
                    "purchase" -> play.buy("premium")
                    else -> play.chooseAlternativeBilling("premium")
                }
                assertTrue(play.isPending, "$outcome: the collector started the next purchase")
                play.buy("next")

                val nextResult = next.await().getOrThrow() as RequestPurchaseResultPurchases
                assertEquals("next", nextResult.value?.single()?.productId, outcome)
                val firstResult = first.await()
                when (outcome) {
                    "error" -> assertEquals(
                        ErrorCode.ItemUnavailable,
                        assertIs<PurchaseException>(firstResult.exceptionOrNull()).error.code,
                    )
                    "purchase" -> assertEquals(
                        "premium",
                        (firstResult.getOrThrow() as RequestPurchaseResultPurchases).value?.single()?.productId,
                    )
                    else -> assertEquals(emptyList(), (firstResult.getOrThrow() as RequestPurchaseResultPurchases).value)
                }
            }
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a deferred same-product purchase and a rejected purchase leave the open Play request its own failure`() = runBlocking {
        val play = FakePlay()
        val delegate = delegateFor(Store.PLAY_STORE, play.module, registerListeners = true)
        val open = async(start = CoroutineStart.UNDISPATCHED) {
            runCatching { delegate.requestPurchase(purchaseRequest()) }
        }

        // An earlier Pending purchase of the same product completes; it does not end this request.
        play.deliverUnrelated("premium")
        val rejected = runCatching { delegate.requestPurchase(purchaseRequest()) }
        play.fail(OpenIapError.UserCancelled("cancelled").withProductId("premium"))

        assertEquals(ErrorCode.DeveloperError, assertIs<PurchaseException>(rejected.exceptionOrNull()).error.code)
        assertEquals(ErrorCode.UserCancelled, assertIs<PurchaseException>(open.await().exceptionOrNull()).error.code)
    }

    @Test
    fun `a Play request throws its own failure, not an earlier request's published around it`() = runBlocking {
        val queryFailed = OpenIapError.ServiceDisconnected("owned-purchase query failed")
        for (order in listOf("cancel, then own query failure", "own query failure, then cancel", "cancel, then own Play failure")) {
            val play = FakePlay()
            val delegate = delegateFor(Store.PLAY_STORE, play.module, registerListeners = true)
            val earlier = async(start = CoroutineStart.UNDISPATCHED) {
                runCatching { delegate.requestPurchase(purchaseRequest()) }
            }
            val gate = CompletableDeferred<Unit>()
            when (order) {
                "cancel, then own query failure" -> play.ownershipQuery = { gate.await(); queryFailed }
                "own query failure, then cancel" -> {
                    play.ownershipQuery = { queryFailed }
                    play.returnHop = { gate.await() }
                }
                else -> play.ownershipQuery = { gate.await(); null }
            }
            val waiting = async(start = CoroutineStart.UNDISPATCHED) {
                runCatching { delegate.requestPurchase(purchaseRequest()) }
            }

            // The earlier same-product request is cancelled while the second one is still in its call.
            play.fail(OpenIapError.UserCancelled("cancelled").withProductId("premium"))
            gate.complete(Unit)
            if (order == "cancel, then own Play failure") {
                yield()
                assertTrue(play.isPending, order)
                play.fail(OpenIapError.ItemUnavailable("unavailable").withProductId("premium"))
            }

            val earlierFailure = assertIs<PurchaseException>(earlier.await().exceptionOrNull())
            assertEquals(ErrorCode.UserCancelled, earlierFailure.error.code, order)
            val expected = if (order == "cancel, then own Play failure") ErrorCode.ItemUnavailable else ErrorCode.ServiceDisconnected
            assertEquals(expected, assertIs<PurchaseException>(waiting.await().exceptionOrNull()).error.code, order)
        }
    }

    @Test
    fun `Play billing programs reach openiap-google`() = runBlocking {
        val module = fakeModule { method, _ ->
            check(method == "isBillingProgramAvailable") { "Unexpected call: $method" }
            dev.hyo.openiap.BillingProgramAvailabilityResultAndroid(
                billingProgram = dev.hyo.openiap.BillingProgramAndroid.ExternalPayments,
                isAvailable = true,
            )
        }

        assertTrue(
            delegateFor(Store.PLAY_STORE, module)
                .isBillingProgramAvailableAndroid(BillingProgramAndroid.ExternalPayments)
                .isAvailable
        )
    }

    @Test
    fun `Play verifyPurchase reports a malformed request as a verification failure`() = runBlocking {
        val module = fakeModule { method, _ -> error("Unexpected call: $method") }

        val failure = assertFailsWith<PurchaseException> {
            delegateFor(Store.PLAY_STORE, module).verifyPurchase(VerifyPurchaseProps())
        }

        assertEquals(ErrorCode.PurchaseVerificationFailed, failure.error.code)
    }

    @Test
    fun `Horizon verifyPurchase sends horizon options to its module`() = runBlocking {
        var forwarded: dev.hyo.openiap.VerifyPurchaseProps? = null
        val verify: dev.hyo.openiap.MutationVerifyPurchaseHandler = { props ->
            forwarded = props
            dev.hyo.openiap.VerifyPurchaseResultHorizon(grantTime = 1744148687.0, isValid = true)
        }
        val module = fakeModule { method, _ ->
            if (method == "getVerifyPurchase") verify else error("Unexpected call: $method")
        }
        val request = VerifyPurchaseProps(
            horizon = VerifyPurchaseHorizonOptions(accessToken = "token", sku = "dev.hyo.martie.10bulbs", userId = "meta-user"),
        )

        val result = delegateFor(Store.HORIZON, module).verifyPurchase(request)

        assertEquals(request.toJson(), assertNotNull(forwarded, "Horizon skipped its module").toJson())
        assertEquals(VerifyPurchaseResultHorizon(grantTime = 1744148687.0, isValid = true), result)
    }

    @Test
    fun `a dropped billing service makes the next initConnection reconnect`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            var connects = 0
            val attached = AttachedListeners()
            val init: MutationInitConnectionHandler = { connects++; true }
            val module = fakeModule { method, args ->
                when {
                    attached.record(method, args) -> null
                    method == "setActivity" -> null
                    method == "getInitConnection" -> init
                    else -> error("Unexpected call: $method")
                }
            }
            val delegate = delegateFor(
                Store.PLAY_STORE,
                module,
                context = ContextWrapper(null),
                registerListeners = true,
            )

            assertTrue(delegate.initConnection(null))
            assertTrue(delegate.initConnection(null))
            assertEquals(1, connects)

            attached.get<OpenIapConnectionStateListener>("ConnectionStateListener").onBillingServiceDisconnected()

            assertTrue(delegate.initConnection(null))
            assertEquals(2, connects)
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `initConnection forwards every config and keeps a live connection without one`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            val configs = mutableListOf<String>()
            val init: MutationInitConnectionHandler = { config ->
                configs += config?.enableBillingProgramAndroid?.toJson() ?: "none"
                true
            }
            val module = fakeModule { method, _ ->
                when (method) {
                    "setActivity" -> null
                    "getInitConnection" -> init
                    else -> error("Unexpected call: $method")
                }
            }
            val play = delegateFor(Store.PLAY_STORE, module, context = ContextWrapper(null))
            val externalPayments = InitConnectionConfig(enableBillingProgramAndroid = BillingProgramAndroid.ExternalPayments)

            for (config in listOf(null, null, externalPayments, externalPayments, null)) {
                assertTrue(play.initConnection(config))
            }

            // openiap-google decides whether a config changes the live connection.
            assertEquals(listOf("none", "external-payments", "external-payments"), configs)
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a failed Play setup throws its own code and leaves the delegate disconnected`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            var calls = 0
            val init: MutationInitConnectionHandler = {
                calls++
                if (calls > 1) throw OpenIapError.BillingUnavailable("Billing service unavailable on device.")
                true
            }
            val module = fakeModule { method, _ ->
                when (method) {
                    "setActivity" -> null
                    "getInitConnection" -> init
                    else -> error("Unexpected call: $method")
                }
            }
            val play = delegateFor(Store.PLAY_STORE, module, context = ContextWrapper(null))
            val externalPayments = InitConnectionConfig(enableBillingProgramAndroid = BillingProgramAndroid.ExternalPayments)
            assertTrue(play.initConnection(null))

            val failed = assertFailsWith<PurchaseException> { play.initConnection(externalPayments) }

            assertEquals(ErrorCode.BillingUnavailable, failed.error.code)
            assertEquals(BillingProgramAndroid.ExternalPayments, enabledProgram(play))
            // Not connected anymore, so a call without a config reaches the store again.
            assertFailsWith<PurchaseException> { play.initConnection(null) }
            assertEquals(3, calls)
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a refused program change keeps the live connection, its program, and its listeners`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            val configs = mutableListOf<String>()
            val attached = AttachedListeners()
            val init: MutationInitConnectionHandler = { config ->
                configs += config?.enableBillingProgramAndroid?.toJson() ?: "none"
                if (configs.size > 1) {
                    throw OpenIapError.DeveloperError(
                        "initConnection cannot change the billing program while a purchase is in progress"
                    )
                }
                true
            }
            val module = fakeModule { method, args ->
                when {
                    attached.record(method, args) -> null
                    method == "setActivity" -> null
                    method == "getInitConnection" -> init
                    else -> error("Unexpected call: $method")
                }
            }
            val play = delegateFor(Store.PLAY_STORE, module, context = ContextWrapper(null), registerListeners = true)
            val externalPayments = InitConnectionConfig(enableBillingProgramAndroid = BillingProgramAndroid.ExternalPayments)
            assertTrue(play.initConnection(externalPayments))

            val refused = assertFailsWith<PurchaseException> { play.initConnection(InitConnectionConfig()) }

            assertEquals(ErrorCode.DeveloperError, refused.error.code)
            assertTrue(play.initConnection(null))
            assertEquals(listOf("external-payments", "none"), configs)
            assertEquals(BillingProgramAndroid.ExternalPayments, enabledProgram(play))
            assertTrue("PurchaseUpdateListener" in attached.byType)
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `a failed connect or a drop keeps the program for a reconnect without a config, and endConnection forgets it`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            val configs = mutableListOf<String>()
            var connects = false
            val attached = AttachedListeners()
            val init: MutationInitConnectionHandler = { config ->
                configs += config?.enableBillingProgramAndroid?.toJson() ?: "none"
                connects
            }
            val end: MutationEndConnectionHandler = { true }
            val module = fakeModule { method, args ->
                when {
                    attached.record(method, args) -> null
                    method == "setActivity" -> null
                    method == "getInitConnection" -> init
                    method == "getEndConnection" -> end
                    else -> error("Unexpected call: $method")
                }
            }
            val play = delegateFor(Store.PLAY_STORE, module, context = ContextWrapper(null), registerListeners = true)
            val drop = { attached.get<OpenIapConnectionStateListener>("ConnectionStateListener").onBillingServiceDisconnected() }
            assertFalse(play.initConnection(InitConnectionConfig(enableBillingProgramAndroid = BillingProgramAndroid.ExternalPayments)))

            connects = true
            assertTrue(play.initConnection(null))
            drop()
            assertTrue(play.initConnection(null))

            // openiap-google restores the program itself when no config is passed.
            assertEquals(listOf("external-payments", "none", "none"), configs)
            val resolved = async(start = CoroutineStart.UNDISPATCHED) { play.developerProvidedBillingAndroid() }
            attached.get<OpenIapDeveloperProvidedBillingListener>("DeveloperProvidedBillingListener").onDeveloperProvidedBilling(
                dev.hyo.openiap.DeveloperProvidedBillingDetailsAndroid.fromJson(
                    mapOf("externalTransactionToken" to "developer-token", "products" to emptyList<Any>())
                )
            )
            assertEquals("developer-token", resolved.await().externalTransactionToken)

            assertTrue(play.endConnection())
            assertNull(enabledProgram(play))
        } finally {
            Dispatchers.resetMain()
        }
    }

    private fun enabledProgram(delegate: OpenIapDelegateInAppPurchaseAndroid): Any? =
        delegate.javaClass.getDeclaredField("enabledBillingProgram").apply { isAccessible = true }.get(delegate)

    @Test
    fun `a drop while initConnection is still resuming survives its success`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            var connects = 0
            val setupFinished = CompletableDeferred<Boolean>()
            val attached = AttachedListeners()
            val init: MutationInitConnectionHandler = { connects++; if (connects == 1) setupFinished.await() else true }
            val module = fakeModule { method, args ->
                when {
                    attached.record(method, args) -> null
                    method == "setActivity" -> null
                    method == "getInitConnection" -> init
                    else -> error("Unexpected call: $method")
                }
            }
            val delegate = delegateFor(
                Store.PLAY_STORE,
                module,
                context = ContextWrapper(null),
                registerListeners = true,
            )

            val first = async(start = CoroutineStart.UNDISPATCHED) { delegate.initConnection(null) }
            // The store drops while initConnection is still suspended in it.
            attached.get<OpenIapConnectionStateListener>("ConnectionStateListener").onBillingServiceDisconnected()
            setupFinished.complete(true)
            assertTrue(first.await())

            assertTrue(delegate.initConnection(null))
            assertEquals(2, connects)
        } finally {
            Dispatchers.resetMain()
        }
    }

    @Test
    fun `billing selection listeners deliver every choice through KmpIAP`() = runBlocking {
        val attached = AttachedListeners()
        val module = fakeModule { method, args ->
            check(attached.record(method, args)) { "Unexpected call: $method" }
            null
        }
        val iap = KmpIAP(delegateFor(Store.PLAY_STORE, module, registerListeners = true))
        val developer = async(start = CoroutineStart.UNDISPATCHED) {
            iap.developerProvidedBillingListenerAndroid.take(2).toList()
        }
        val user = async(start = CoroutineStart.UNDISPATCHED) {
            iap.userChoiceBillingListenerAndroid.take(2).toList()
        }

        val developerListener = attached.get<OpenIapDeveloperProvidedBillingListener>("DeveloperProvidedBillingListener")
        val userListener = attached.get<OpenIapUserChoiceBillingListener>("UserChoiceBillingListener")
        repeat(2) {
            developerListener.onDeveloperProvidedBilling(
                dev.hyo.openiap.DeveloperProvidedBillingDetailsAndroid.fromJson(
                    mapOf("externalTransactionToken" to "developer-$it", "products" to emptyList<Any>())
                )
            )
            userListener.onUserChoiceBilling(
                dev.hyo.openiap.UserChoiceBillingDetails.fromJson(
                    mapOf("externalTransactionToken" to "user-$it", "products" to listOf("product"))
                )
            )
        }

        assertEquals(
            listOf("developer-0", "developer-1"),
            withTimeout(5_000) { developer.await() }.map { it.externalTransactionToken },
        )
        assertEquals(
            listOf("user-0", "user-1"),
            withTimeout(5_000) { user.await() }.map { it.externalTransactionToken },
        )
        val horizon = KmpIAP(delegateFor(Store.HORIZON, module))
        assertTrue(horizon.developerProvidedBillingListenerAndroid.toList().isEmpty())
        assertTrue(horizon.userChoiceBillingListenerAndroid.toList().isEmpty())
    }

    @Test
    fun `Play sub-response codes reach KMP errors`() {
        val mapped = OpenIapError.PurchaseFailed("declined")
            .withSubResponseCode(dev.hyo.openiap.SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds)
            .toKmpPurchaseError()

        assertEquals(SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds, mapped.subResponseCodeAndroid)
    }

    @Test
    fun `storefront country accepts only authoritative nonblank store value`() {
        assertEquals("KR", authoritativeStorefrontCountryOrNull(" KR "))
        assertNull(authoritativeStorefrontCountryOrNull("  "))
        assertNull(authoritativeStorefrontCountryOrNull(null))
    }

    /** openiap-google's Play request lifecycle: one request at a time, freed before its outcome is emitted. */
    private inner class FakePlay {
        private val updates = CopyOnWriteArraySet<OpenIapPurchaseUpdateListener>()
        private val errors = CopyOnWriteArraySet<OpenIapPurchaseErrorListener>()
        private val choices = CopyOnWriteArraySet<OpenIapUserChoiceBillingListener>()
        private var pending: CompletableDeferred<List<dev.hyo.openiap.Purchase>>? = null
        val isPending get() = pending != null
        // The owned-purchase query each request runs before Play admits it; an error ends the request.
        var ownershipQuery: suspend () -> OpenIapError? = { null }
        // The module's IO-to-caller hop after it published that error.
        var returnHop: suspend () -> Unit = {}

        private val request: MutationRequestPurchaseHandler = request@{
            ownershipQuery()?.let { failure ->
                errors.forEach { it.onPurchaseError(failure) }
                returnHop()
                return@request dev.hyo.openiap.RequestPurchaseResultPurchases(emptyList())
            }
            if (pending != null) {
                val busy = OpenIapError.DeveloperError("Another purchase is already in progress")
                errors.forEach { it.onPurchaseError(busy) }
                throw busy
            }
            val outcome = CompletableDeferred<List<dev.hyo.openiap.Purchase>>().also { pending = it }
            dev.hyo.openiap.RequestPurchaseResultPurchases(outcome.await())
        }

        val module = fakeModule { method, args ->
            when (method) {
                "addPurchaseUpdateListener" -> updates.add(args!![0] as OpenIapPurchaseUpdateListener)
                "removePurchaseUpdateListener" -> updates.remove(args!![0])
                "addPurchaseErrorListener" -> errors.add(args!![0] as OpenIapPurchaseErrorListener)
                "removePurchaseErrorListener" -> errors.remove(args!![0])
                "addUserChoiceBillingListener" -> choices.add(args!![0] as OpenIapUserChoiceBillingListener)
                "removeUserChoiceBillingListener" -> choices.remove(args!![0])
                "getRequestPurchase" -> request
                else -> if (method.endsWith("Listener")) null else error("Unexpected call: $method")
            }
        }

        private fun claim() = checkNotNull(pending) { "No purchase is pending" }.also { pending = null }

        fun fail(error: OpenIapError) {
            val claimed = claim()
            errors.forEach { it.onPurchaseError(error) }
            claimed.complete(emptyList())
        }

        fun buy(productId: String) {
            val claimed = claim()
            val purchase = nativePurchase(productId)
            updates.forEach { it.onPurchaseUpdated(purchase) }
            claimed.complete(listOf(purchase))
        }

        fun chooseAlternativeBilling(productId: String) {
            val claimed = claim()
            val details = dev.hyo.openiap.UserChoiceBillingDetails.fromJson(
                mapOf("externalTransactionToken" to "user-$productId", "products" to listOf(productId))
            )
            choices.forEach { it.onUserChoiceBilling(details) }
            claimed.complete(emptyList())
        }

        fun deliverUnrelated(productId: String) {
            val purchase = nativePurchase(productId)
            updates.forEach { it.onPurchaseUpdated(purchase) }
        }
    }

    @Test
    fun `store verification forwards the request unchanged to the module that completes it`() = runBlocking {
        val requests = listOf(
            Store.PLAY_STORE to RequestVerifyPurchaseWithIapkitProps(
                apiKey = "key",
                baseUrl = "https://kit.example.test",
                google = RequestVerifyPurchaseWithIapkitGoogleProps(purchaseToken = "token"),
            ),
            Store.HORIZON to RequestVerifyPurchaseWithIapkitProps(
                horizon = RequestVerifyPurchaseWithIapkitHorizonProps(sku = "dev.hyo.martie.10bulbs"),
            ),
            Store.HORIZON to RequestVerifyPurchaseWithIapkitProps(
                horizon = RequestVerifyPurchaseWithIapkitHorizonProps(sku = "dev.hyo.martie.10bulbs", userId = "meta-user"),
            ),
            Store.HORIZON to RequestVerifyPurchaseWithIapkitProps(
                horizon = RequestVerifyPurchaseWithIapkitHorizonProps(
                    sku = "dev.hyo.martie.10bulbs",
                    userId = "meta-user",
                    sandbox = true,
                ),
            ),
            Store.AMAZON to RequestVerifyPurchaseWithIapkitProps(
                amazon = RequestVerifyPurchaseWithIapkitAmazonProps(receiptId = "receipt"),
            ),
            Store.AMAZON to RequestVerifyPurchaseWithIapkitProps(
                amazon = RequestVerifyPurchaseWithIapkitAmazonProps(receiptId = "receipt", userId = "amazon-user"),
            ),
        )
        for ((store, iapkit) in requests) {
            var forwarded: dev.hyo.openiap.VerifyPurchaseWithProviderProps? = null
            val verify: dev.hyo.openiap.MutationVerifyPurchaseWithProviderHandler = { props ->
                forwarded = props
                dev.hyo.openiap.VerifyPurchaseWithProviderResult(
                    iapkit = dev.hyo.openiap.RequestVerifyPurchaseWithIapkitResult(
                        isValid = true,
                        state = dev.hyo.openiap.IapkitPurchaseState.Entitled,
                        store = dev.hyo.openiap.IapStore.Horizon,
                    ),
                    provider = dev.hyo.openiap.PurchaseVerificationProvider.Iapkit,
                )
            }
            val module = fakeModule { method, _ ->
                if (method == "getVerifyPurchaseWithProvider") verify else error("Unexpected call: $method")
            }

            val request = VerifyPurchaseWithProviderProps(iapkit = iapkit, provider = PurchaseVerificationProvider.Iapkit)
            val result = delegateFor(store, module).verifyPurchaseWithProvider(request)

            val sentProps = assertNotNull(forwarded, "$store skipped its module")
            assertEquals(request.toJson(), sentProps.toJson())
            assertEquals(PurchaseVerificationProvider.Iapkit, result.provider)
            assertEquals(true, result.iapkit?.isValid)
        }
    }

    @Test
    fun `store verification failures stay PurchaseVerificationFailed and reach the error listener`() = runBlocking {
        // What the modules throw: the validator's argument errors and the Horizon user lookup's OpenIapError.
        val failures = listOf<Exception>(
            IllegalArgumentException("IAPKit Horizon verification requires sku and userId"),
            OpenIapError.PurchaseVerificationFailed("Unable to resolve the logged-in Horizon user"),
            OpenIapError.DeveloperError("IAPKit baseUrl must be a valid HTTP(S) origin")
                .withSubResponseCode(dev.hyo.openiap.SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds),
        )
        var next = 0
        val verify: dev.hyo.openiap.MutationVerifyPurchaseWithProviderHandler = { throw failures[next++] }
        val module = fakeModule { method, _ ->
            if (method == "getVerifyPurchaseWithProvider") verify else error("Unexpected call: $method")
        }
        val delegate = delegateFor(Store.HORIZON, module)
        val horizon = RequestVerifyPurchaseWithIapkitProps(
            horizon = RequestVerifyPurchaseWithIapkitHorizonProps(sku = "dev.hyo.martie.10bulbs"),
        )
        val events = mutableListOf<PurchaseError>()
        val collector = launch(start = CoroutineStart.UNDISPATCHED) {
            delegate.purchaseErrorListener.collect { events += it }
        }

        val requests = List(failures.size) {
            VerifyPurchaseWithProviderProps(iapkit = horizon, provider = PurchaseVerificationProvider.Iapkit)
        } + VerifyPurchaseWithProviderProps(provider = PurchaseVerificationProvider.Iapkit)
        val messages = requests.map { options ->
            val failure = assertFailsWith<PurchaseException> { delegate.verifyPurchaseWithProvider(options) }
            assertEquals(ErrorCode.PurchaseVerificationFailed, failure.error.code)
            failure.error.message
        }
        yield()
        assertEquals(
            listOf(
                "IAPKit Horizon verification requires sku and userId",
                "Purchase verification failed: Unable to resolve the logged-in Horizon user",
                "IAPKit baseUrl must be a valid HTTP(S) origin",
                "IAPKit options are required for Android verification",
            ),
            messages,
        )
        assertEquals(requests.size, events.size)
        // Replacing the code keeps the rest of the native error, sub-response code included.
        assertEquals(ErrorCode.PurchaseVerificationFailed, events[2].code)
        assertEquals(SubResponseCodeAndroid.PaymentDeclinedDueToInsufficientFunds, events[2].subResponseCodeAndroid)
        collector.cancel()
    }

    @Test
    fun `store verification needs no initConnection`() = runBlocking {
        val delegate = OpenIapDelegateInAppPurchaseAndroid(Store.HORIZON.name, Store.HORIZON, "Android")

        val failure = assertFailsWith<PurchaseException> {
            delegate.verifyPurchaseWithProvider(
                VerifyPurchaseWithProviderProps(
                    iapkit = RequestVerifyPurchaseWithIapkitProps(
                        horizon = RequestVerifyPurchaseWithIapkitHorizonProps(sku = "dev.hyo.martie.10bulbs", userId = "meta-user"),
                    ),
                    provider = PurchaseVerificationProvider.Iapkit,
                )
            )
        }

        // No context in a unit test, so creating the module fails; it must not demand a connection first.
        assertEquals(ErrorCode.ServiceError, failure.error.code)
        assertEquals("Context not available", failure.error.message)
    }

    @Test
    @Suppress("DEPRECATION") // Pins the deprecated canMakePayments until kmp-iap 5.0.0 removes it.
    fun `canMakePaymentsIOS is false on Android and the deprecated canMakePayments stays true`() = runTest {
        val iap = createPlatformInAppPurchase()

        assertFalse(iap.canMakePaymentsIOS())
        assertTrue(iap.canMakePayments())
    }

    private fun purchaseRequest(sku: String = "premium") = RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Purchase(
            RequestPurchasePropsByPlatforms(google = RequestPurchaseAndroidProps(skus = listOf(sku)))
        ),
        type = ProductQueryType.InApp,
    )

    private fun nativePurchase(productId: String) = dev.hyo.openiap.PurchaseAndroid(
        id = "order-$productId",
        isAutoRenewing = false,
        productId = productId,
        purchaseState = dev.hyo.openiap.PurchaseState.Purchased,
        purchaseToken = "token-$productId",
        quantity = 1,
        store = dev.hyo.openiap.IapStore.Google,
        storeId = "play",
        transactionDate = 1.0,
    )
}
