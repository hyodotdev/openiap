package dev.hyo.openiap

import androidx.test.core.app.ApplicationProvider
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.InternalForInheritanceCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * A failed Play setup rejects initConnection with the code Play answered, so an app can tell a
 * device without billing from a store outage (#665).
 */
@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [29])
class PlayConnectionSetupErrorTest {
    private fun result(code: Int, debugMessage: String = "setup failed") =
        BillingResult.newBuilder().setResponseCode(code).setDebugMessage(debugMessage).build()

    @Test
    fun `a connected setup has no error`() {
        assertNull(playSetupError(result(BillingResponseCode.OK)))
    }

    @Test
    fun `BILLING_UNAVAILABLE maps to billing-unavailable with Play's message`() {
        val error = playSetupError(result(BillingResponseCode.BILLING_UNAVAILABLE, "no account"))

        assertTrue(error is OpenIapError.BillingUnavailable)
        assertEquals(ErrorCode.BillingUnavailable.rawValue, error!!.code)
        assertEquals("no account", (error as OpenIapError.BillingUnavailable).debugMessage)
    }

    @Test
    fun `other setup codes map to their error code`() {
        val expected = mapOf(
            BillingResponseCode.SERVICE_UNAVAILABLE to ErrorCode.ServiceError,
            BillingResponseCode.SERVICE_DISCONNECTED to ErrorCode.ServiceDisconnected,
            BillingResponseCode.FEATURE_NOT_SUPPORTED to ErrorCode.FeatureNotSupported,
            BillingResponseCode.NETWORK_ERROR to ErrorCode.NetworkError,
            BillingResponseCode.ERROR to ErrorCode.ServiceError,
        )
        expected.forEach { (code, errorCode) ->
            assertEquals("Play code $code", errorCode.rawValue, playSetupError(result(code))?.code)
        }
    }

    @Test
    fun `DEVELOPER_ERROR stays false, since a thrown developer-error means a refused rebuild`() {
        assertNull(playSetupError(result(BillingResponseCode.DEVELOPER_ERROR)))
    }

    @Test
    fun `Play's setup answer rejects the attempt that owns the client`() {
        val module = module()
        val client = billingClient()
        val attempt = ownedAttempt(module, client)

        module.handleBillingSetupFinished(
            attempt,
            client,
            result(BillingResponseCode.BILLING_UNAVAILABLE, "no account"),
        )

        val thrown = assertThrows(OpenIapError.BillingUnavailable::class.java) {
            runBlocking { attempt.completion.await() }
        }
        assertEquals("no account", thrown.debugMessage)
        assertNull(field(module, "billingClient"))
    }

    @Test
    fun `a new client that reports ready still waits for Play's setup answer`() {
        val module = module()
        val client = billingClient(autoReconnect = true)
        // Auto reconnection reports a new client ready before setup has run.
        assertTrue(client.isReady)
        val attempt = ownedAttempt(module, client)

        // Robolectric has no Play Store, so Play answers BILLING_UNAVAILABLE as a device without billing does.
        assertThrows(OpenIapError.BillingUnavailable::class.java) {
            runBlocking(Dispatchers.IO) { module.startBillingConnection(attempt, client) }
        }
    }

    @Test
    fun `DEVELOPER_ERROR and a superseded attempt end false without an error`() {
        val module = module()
        val client = billingClient()
        val developer = ownedAttempt(module, client)
        module.handleBillingSetupFinished(developer, client, result(BillingResponseCode.DEVELOPER_ERROR))
        assertFalse(runBlocking { developer.completion.await() })

        val superseded = ownedAttempt(module, client)
        // endConnection ran while setup was pending.
        setField(module, "connectionAttempt", null)
        module.handleBillingSetupFinished(superseded, client, result(BillingResponseCode.BILLING_UNAVAILABLE))
        assertFalse(runBlocking { superseded.completion.await() })
    }

    @Test
    fun `a caller that joined the failed attempt rejects with its code`() {
        assertThrows(OpenIapError.BillingUnavailable::class.java) {
            joinThenFailSetup(config = null).getOrThrow()
        }
    }

    @Test
    fun `a caller during setup joins the attempt although the new client reports ready`() {
        assertThrows(OpenIapError.BillingUnavailable::class.java) {
            joinThenFailSetup(config = null, autoReconnect = true).getOrThrow()
        }
    }

    @Test
    fun `a cancelled setup wait settles the attempt for callers that joined it`() = runBlocking {
        val module = module()
        val client = billingClient()
        val completion = WatchedCompletion()
        val attempt = ownedAttempt(module, client, completion)
        val waiter = launch(Dispatchers.IO) { module.awaitBillingSetup(attempt, client) }
        withTimeout(20_000) { completion.waited.await() }
        waiter.cancelAndJoin()

        assertFalse(withTimeout(20_000) { attempt.completion.await() })
        assertNull(field(module, "connectionAttempt"))
        assertNull(field(module, "billingClient"))
    }

    @Test
    fun `a caller that joined with another config still connects with its own`() {
        val externalOffer = InitConnectionConfig(
            enableBillingProgramAndroid = BillingProgramAndroid.ExternalOffer,
        )
        // Its own attempt then stops at the Play services check, which Robolectric lacks.
        assertEquals(false, joinThenFailSetup(externalOffer).getOrThrow())
    }

    /** Starts initConnection while another attempt waits for setup, then fails that setup. */
    private fun joinThenFailSetup(
        config: InitConnectionConfig?,
        autoReconnect: Boolean = false,
    ): Result<Boolean> = runBlocking {
        val module = module()
        val client = billingClient(autoReconnect)
        val completion = WatchedCompletion()
        val attempt = ownedAttempt(module, client, completion)
        val joiner = async(Dispatchers.IO) { runCatching { module.initConnection(config) } }
        // Setup answers only once the joiner waits on the running attempt.
        withTimeout(20_000) { completion.waited.await() }
        module.handleBillingSetupFinished(attempt, client, result(BillingResponseCode.BILLING_UNAVAILABLE))
        withTimeout(20_000) { joiner.await() }
    }

    private fun module(): OpenIapModule =
        OpenIapModule(ApplicationProvider.getApplicationContext<android.content.Context>())

    /** Not started unless a test starts it; only startConnection reaches Play. */
    private fun billingClient(autoReconnect: Boolean = false): BillingClient =
        BillingClient.newBuilder(ApplicationProvider.getApplicationContext())
            .setListener { _, _ -> }
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
            )
            .apply { if (autoReconnect) enableAutoServiceReconnection() }
            .build()

    /** The state initConnection leaves while it waits for Play's setup answer. */
    private fun ownedAttempt(
        module: OpenIapModule,
        client: BillingClient,
        completion: CompletableDeferred<Boolean> = CompletableDeferred(),
    ): OpenIapModule.ConnectionAttempt {
        val attempt = OpenIapModule.ConnectionAttempt(
            generation = field(module, "connectionGeneration") as Long,
            configuration = playConnectionConfiguration(emptySet(), null),
            pendingPrograms = emptySet(),
            completion = completion,
        )
        setField(module, "billingClient", client)
        setField(module, "connectionAttempt", attempt)
        return attempt
    }

    /** Signals when a joiner starts waiting, in place of a sleep. */
    @OptIn(InternalForInheritanceCoroutinesApi::class)
    private class WatchedCompletion(
        private val inner: CompletableDeferred<Boolean> = CompletableDeferred(),
    ) : CompletableDeferred<Boolean> by inner {
        val waited = CompletableDeferred<Unit>()

        override suspend fun await(): Boolean {
            waited.complete(Unit)
            return inner.await()
        }

        override suspend fun join() {
            waited.complete(Unit)
            inner.join()
        }
    }

    private fun field(module: OpenIapModule, name: String): Any? =
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.get(module)

    private fun setField(module: OpenIapModule, name: String, value: Any?) {
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.set(module, value)
    }
}
