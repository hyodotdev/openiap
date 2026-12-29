package dev.hyo.openiap

import androidx.test.core.app.ApplicationProvider
import com.meta.horizon.billingclient.api.BillingClient.BillingResponseCode
import com.meta.horizon.billingclient.api.BillingClientStateListener
import com.meta.horizon.billingclient.api.BillingResult
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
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
    fun `a client starts even when another client left Meta's shared state connected`() {
        val calls = mutableListOf<String>()
        val client = object : RecordingBillingClient() {
            override fun endConnection() { calls += "end" }
            override fun startConnection(listener: BillingClientStateListener) { calls += "start" }
        }
        assertTrue(client.isReady())

        startBillingConnection(client, object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) = Unit
            override fun onBillingServiceDisconnected() = Unit
        })

        assertEquals(listOf("end", "start"), calls)
    }

    @Test
    fun `Horizon's setup answer rejects the attempt that owns the client`() {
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

        assertThrows(OpenIapError.BillingUnavailable::class.java) {
            runBlocking { attempt.completion.await() }
        }
    }

    @Test
    fun `a cancelled setup wait still connects the callers that joined it`() = runBlocking {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext<android.content.Context>())
        val client = RecordingBillingClient()
        val attempt = OpenIapModule.ConnectionAttempt(generation = field(module, "connectionGeneration") as Long)
        setField(module, "billingClient", client)
        setField(module, "connectionAttempt", attempt)

        val waiter = launch(start = CoroutineStart.UNDISPATCHED) { module.awaitBillingSetup(attempt, client) }
        waiter.cancelAndJoin()
        module.handleBillingSetupFinished(
            attempt,
            client,
            BillingResult.newBuilder().setResponseCode(BillingResponseCode.OK).build(),
        )

        assertEquals(true, attempt.completion.await())
        assertEquals(client, field(module, "billingClient"))
    }

    @Test
    fun `a cancelled setup wait frees an unanswered attempt at its timeout`() = runBlocking {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext<android.content.Context>())
        val client = RecordingBillingClient()
        val attempt = OpenIapModule.ConnectionAttempt(generation = field(module, "connectionGeneration") as Long)
        setField(module, "billingClient", client)
        setField(module, "connectionAttempt", attempt)

        val waiter = launch(start = CoroutineStart.UNDISPATCHED) { module.awaitBillingSetup(attempt, client, timeoutMs = 50) }
        waiter.cancelAndJoin()

        assertEquals(false, attempt.completion.await())
        assertNull(field(module, "connectionAttempt"))
    }

    private fun field(module: OpenIapModule, name: String): Any? =
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.get(module)

    private fun setField(module: OpenIapModule, name: String, value: Any?) {
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }.set(module, value)
    }
}
