package dev.hyo.openiap

import androidx.test.core.app.ApplicationProvider
import com.meta.horizon.billingclient.api.BillingClient.BillingResponseCode
import com.meta.horizon.billingclient.api.BillingResult
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** A failed Horizon setup rejects initConnection with the code Horizon answered (#665). */
@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [29])
class HorizonConnectionSetupErrorTest {
    @Test
    fun `BILLING_UNAVAILABLE maps to billing-unavailable`() {
        assertEquals(
            ErrorCode.BillingUnavailable.rawValue,
            horizonSetupError(BillingResponseCode.BILLING_UNAVAILABLE, "no account")?.code,
        )
    }

    @Test
    fun `a connected setup and DEVELOPER_ERROR have no error`() {
        assertNull(horizonSetupError(BillingResponseCode.OK, null))
        assertNull(horizonSetupError(BillingResponseCode.DEVELOPER_ERROR, "bad request"))
    }

    @Test
    fun `Horizon's setup answer reaches the attempt that owns the client`() {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext<android.content.Context>())
        val client = RecordingBillingClient()
        val attempt = OpenIapModule.ConnectionAttempt(generation = field(module, "connectionGeneration") as Long)
        setField(module, "billingClient", client)
        setField(module, "connectionAttempt", attempt)
        val unavailable = BillingResult.newBuilder()
            .setResponseCode(BillingResponseCode.BILLING_UNAVAILABLE)
            .setDebugMessage("no account")
            .build()

        module.handleBillingSetupFinished(attempt, client, unavailable)

        val connected = runBlocking { attempt.completion.await() }
        assertFalse(connected)
        assertThrows(OpenIapError.BillingUnavailable::class.java) {
            connectionResult(connected, attempt.setupError)
        }
    }

    private fun field(module: OpenIapModule, name: String): Any? =
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.get(module)

    private fun setField(module: OpenIapModule, name: String, value: Any?) {
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.set(module, value)
    }
}
