package expo.modules.iap

import expo.modules.kotlin.Promise
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class PromiseUtilsTest {
    private class RecordingPromise : Promise {
        val outcomes = mutableListOf<String>()

        override fun resolve(value: Any?) {
            outcomes += "resolved"
        }

        override fun reject(
            code: String?,
            message: String?,
            cause: Throwable?,
        ) {
            outcomes += "rejected:$code"
        }
    }

    @Test
    fun `each request settles only its own promise, in either order`() {
        for (inFlightFirst in listOf(true, false)) {
            val inFlight = RecordingPromise()
            val refused = RecordingPromise()
            ExpoIapHelper.addPurchasePromise(inFlight)
            ExpoIapHelper.addPurchasePromise(refused)

            val settle = listOf(
                { ExpoIapHelper.resolvePurchasePromise(inFlight, emptyList()) },
                { ExpoIapHelper.rejectPurchasePromise(refused, "purchase-in-progress", "Another purchase is already in progress") },
            )
            (if (inFlightFirst) settle else settle.reversed()).forEach { it() }

            assertEquals(listOf("resolved"), inFlight.outcomes)
            assertEquals(listOf("rejected:purchase-in-progress"), refused.outcomes)
        }
    }

    @Test
    fun `only a refused double tap leaves pending purchases alone`() {
        val inFlight = RecordingPromise()
        ExpoIapHelper.addPurchasePromise(inFlight)

        ExpoIapHelper.rejectPendingPurchases(mapOf("code" to "purchase-in-progress", "message" to "Another purchase is already in progress"))
        assertEquals(emptyList<String>(), inFlight.outcomes)

        ExpoIapHelper.rejectPendingPurchases(mapOf("code" to "user-cancelled", "message" to "Cancelled"))
        assertEquals(listOf("rejected:user-cancelled"), inFlight.outcomes)
    }

    @Test
    fun `a failed purchase settles its promise once after the error listener rejected it`() {
        val cancelled = RecordingPromise()
        ExpoIapHelper.addPurchasePromise(cancelled)
        ExpoIapHelper.rejectPendingPurchases(mapOf("code" to "user-cancelled", "message" to "Cancelled"))
        ExpoIapHelper.rejectPurchasePromise(cancelled, "user-cancelled", "Cancelled")

        val disconnected = RecordingPromise()
        ExpoIapHelper.addPurchasePromise(disconnected)
        PromiseUtils.rejectAllPendingPromises()
        ExpoIapHelper.rejectPurchasePromise(disconnected, "service-disconnected", "Disconnected")
        ExpoIapHelper.resolvePurchasePromise(disconnected, emptyList())

        assertEquals(listOf("rejected:user-cancelled"), cancelled.outcomes)
        assertEquals(listOf("rejected:service-disconnected"), disconnected.outcomes)
    }

    @Test
    fun `a purchase added while pending purchases are rejected still settles by its own request`() {
        val late = RecordingPromise()
        val pending =
            object : Promise {
                override fun resolve(value: Any?) = Unit

                override fun reject(
                    code: String?,
                    message: String?,
                    cause: Throwable?,
                ) = ExpoIapHelper.addPurchasePromise(late)
            }
        ExpoIapHelper.addPurchasePromise(pending)

        ExpoIapHelper.rejectPendingPurchases(mapOf("code" to "user-cancelled", "message" to "Cancelled"))
        ExpoIapHelper.resolvePurchasePromise(late, emptyList())

        assertEquals(listOf("resolved"), late.outcomes)
    }

    @Test
    fun `settling an already settled promise never throws`() {
        // Release builds before expo-modules-core 57.0.10 throw this; it extends Exception, not RuntimeException.
        class PromiseAlreadySettled : Exception()
        val settled =
            object : Promise {
                override fun resolve(value: Any?): Unit = throw PromiseAlreadySettled()

                override fun reject(
                    code: String?,
                    message: String?,
                    cause: Throwable?,
                ): Unit = throw PromiseAlreadySettled()
            }

        settled.safeResolve(null)
        settled.safeReject("user-cancelled", "Cancelled", null)
    }
}
