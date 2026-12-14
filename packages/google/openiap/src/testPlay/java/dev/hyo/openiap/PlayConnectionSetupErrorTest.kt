package dev.hyo.openiap

import androidx.test.core.app.ApplicationProvider
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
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
    fun `a failed setup throws its error`() {
        val setupError = OpenIapError.BillingUnavailable("no account")

        val thrown = assertThrows(OpenIapError.BillingUnavailable::class.java) {
            connectionResult(connected = false, setupError = setupError)
        }

        assertSame(setupError, thrown)
    }

    @Test
    fun `a failure without a setup answer stays false`() {
        assertFalse(connectionResult(connected = false, setupError = null))
    }

    @Test
    fun `a connected attempt ignores a stale error`() {
        assertTrue(connectionResult(connected = true, setupError = OpenIapError.BillingUnavailable()))
    }

    @Test
    fun `Play's setup answer reaches the attempt that owns the client`() {
        val module = module()
        val client = billingClient()
        val attempt = ownedAttempt(module, client)

        module.handleBillingSetupFinished(attempt, client, result(BillingResponseCode.BILLING_UNAVAILABLE))

        val connected = runBlocking { attempt.completion.await() }
        assertFalse(connected)
        assertThrows(OpenIapError.BillingUnavailable::class.java) {
            connectionResult(connected, attempt.setupError)
        }
        assertNull(field(module, "billingClient"))
    }

    @Test
    fun `a superseded attempt gets no setup error`() {
        val module = module()
        val client = billingClient()
        val attempt = ownedAttempt(module, client)
        // endConnection ran while setup was pending.
        setField(module, "connectionAttempt", null)

        module.handleBillingSetupFinished(attempt, client, result(BillingResponseCode.BILLING_UNAVAILABLE))

        assertFalse(runBlocking { attempt.completion.await() })
        assertNull(attempt.setupError)
    }

    private fun module(): OpenIapModule =
        OpenIapModule(ApplicationProvider.getApplicationContext<android.content.Context>())

    /** Never started, so nothing reaches Play. */
    private fun billingClient(): BillingClient =
        BillingClient.newBuilder(ApplicationProvider.getApplicationContext())
            .setListener { _, _ -> }
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
            )
            .build()

    /** The state initConnection leaves while it waits for Play's setup answer. */
    private fun ownedAttempt(module: OpenIapModule, client: BillingClient): OpenIapModule.ConnectionAttempt {
        val attempt = OpenIapModule.ConnectionAttempt(
            generation = field(module, "connectionGeneration") as Long,
            configuration = playConnectionConfiguration(emptySet(), null),
            pendingPrograms = emptySet(),
        )
        setField(module, "billingClient", client)
        setField(module, "connectionAttempt", attempt)
        return attempt
    }

    private fun field(module: OpenIapModule, name: String): Any? =
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.get(module)

    private fun setField(module: OpenIapModule, name: String, value: Any?) {
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.set(module, value)
    }
}
