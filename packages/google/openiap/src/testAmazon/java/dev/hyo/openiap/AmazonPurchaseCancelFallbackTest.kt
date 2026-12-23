package dev.hyo.openiap

import android.app.Activity
import androidx.test.core.app.ApplicationProvider
import com.amazon.device.iap.PurchasingService
import com.amazon.device.iap.internal.model.PurchaseResponseBuilder
import com.amazon.device.iap.internal.model.ReceiptBuilder
import com.amazon.device.iap.internal.model.UserDataBuilder
import com.amazon.device.iap.model.ProductType as AmazonProductType
import com.amazon.device.iap.model.PurchaseResponse
import com.amazon.device.iap.model.RequestId
import com.amazon.device.iap.model.UserData
import dev.hyo.openiap.listener.OpenIapPurchaseUpdateListener
import java.util.Date
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowLooper

/** The 2-second cancel fallback for an Appstore purchase UI that closes without a response. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [29], instrumentedPackages = ["com.amazon"])
@OptIn(ExperimentalCoroutinesApi::class)
class AmazonPurchaseCancelFallbackTest {

    @Test
    fun `a success after the cancel fallback still reaches purchase listeners`() {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext())
        val updates = CopyOnWriteArrayList<Purchase>()
        module.addPurchaseUpdateListener(OpenIapPurchaseUpdateListener { updates += it })
        val pending = trackPurchase(module)

        Robolectric.buildActivity(Activity::class.java).setup()
        ShadowLooper.idleMainLooper(2, TimeUnit.SECONDS)
        assertTrue(
            "the fallback reports the purchase as cancelled",
            pending.getCompletionExceptionOrNull() is OpenIapError.UserCancelled,
        )

        module.onPurchaseResponse(successfulResponse())

        assertEquals(listOf(SKU), updates.map { it.productId })
        assertEquals(listOf(RECEIPT_ID), updates.map { it.purchaseToken })
    }

    @Test
    @Config(sdk = [29], instrumentedPackages = ["com.amazon"], shadows = [IssuingPurchasingService::class])
    fun `a success after the caller is cancelled still reaches purchase listeners`() {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext())
        OpenIapModule::class.java.getDeclaredField("isRegistered").apply { isAccessible = true }.set(module, true)
        val updates = CopyOnWriteArrayList<Purchase>()
        module.addPurchaseUpdateListener(OpenIapPurchaseUpdateListener { updates += it })
        val waiting = privateMap<CompletableDeferred<PurchaseResponse>>(module, "purchaseRequests")
        val caller = CoroutineScope(Dispatchers.IO).launch { module.requestPurchase(purchaseProps()) }
        pumpMainLooperUntil { waiting.containsKey(REQUEST_ID) }
        caller.cancel()
        pumpMainLooperUntil { caller.isCompleted }
        assertTrue("the Appstore dialog outlives its caller", caller.isCancelled && waiting.isEmpty())

        module.onPurchaseResponse(successfulResponse())

        assertEquals(listOf(RECEIPT_ID), updates.map { it.purchaseToken })
    }

    @Test
    @Config(sdk = [29], instrumentedPackages = ["com.amazon"], shadows = [IssuingPurchasingService::class])
    fun `a success still reaches listeners when the caller is cancelled as Amazon accepts it`() {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext())
        OpenIapModule::class.java.getDeclaredField("isRegistered").apply { isAccessible = true }.set(module, true)
        val updates = CopyOnWriteArrayList<Purchase>()
        module.addPurchaseUpdateListener(OpenIapPurchaseUpdateListener { updates += it })

        val caller = CoroutineScope(Dispatchers.IO).launch(start = CoroutineStart.LAZY) {
            module.requestPurchase(purchaseProps())
        }
        IssuingPurchasingService.onPurchase = { caller.cancel() }
        try {
            caller.start()
            pumpMainLooperUntil { caller.isCompleted }
        } finally {
            IssuingPurchasingService.onPurchase = {}
        }
        module.onPurchaseResponse(successfulResponse())

        assertEquals(listOf(RECEIPT_ID), updates.map { it.purchaseToken })
    }

    @Test
    fun `the cancel fallback leaves a purchase that already ended as it was`() {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext())
        val updates = CopyOnWriteArrayList<Purchase>()
        module.addPurchaseUpdateListener(OpenIapPurchaseUpdateListener { updates += it })
        val skus = privateMap<String>(module, "unansweredPurchaseSkus")

        trackPurchase(module).complete(successfulResponse())
        Robolectric.buildActivity(Activity::class.java).setup()
        ShadowLooper.idleMainLooper(2, TimeUnit.SECONDS)
        assertTrue("an answered purchase is not marked unanswered", skus.isEmpty())

        // What a timed-out or cancelled caller leaves when the fallback runs at the same moment.
        val pending = trackPurchase(module)
        skus[REQUEST_ID] = SKU
        pending.completeExceptionally(CancellationException("caller gone"))
        Robolectric.buildActivity(Activity::class.java).setup()
        ShadowLooper.idleMainLooper(2, TimeUnit.SECONDS)
        module.onPurchaseResponse(successfulResponse())

        assertEquals(listOf(RECEIPT_ID), updates.map { it.purchaseToken })
    }

    @Test
    fun `a late success is delivered however many purchases ended unanswered after it`() {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext())
        val updates = CopyOnWriteArrayList<Purchase>()
        module.addPurchaseUpdateListener(OpenIapPurchaseUpdateListener { updates += it })
        val skus = privateMap<String>(module, "unansweredPurchaseSkus")
        skus[REQUEST_ID] = SKU
        repeat(100) { skus["later-$it"] = SKU }

        module.onPurchaseResponse(successfulResponse())

        assertEquals(listOf(RECEIPT_ID), updates.map { it.purchaseToken })
    }

    @Test
    fun `a late success leaves no user behind once its connection ends`() {
        assertEquals("amazon-user", cachedUserIdAfterLateSuccess(endWhileDelivering = false))
        assertEquals(null, cachedUserIdAfterLateSuccess(endWhileDelivering = true))
    }

    private fun cachedUserIdAfterLateSuccess(endWhileDelivering: Boolean): String? {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext())
        val lifecycle = privateField(module, "requestLifecycle").get(module) as AmazonRequestLifecycle
        val skus = object : LinkedHashMap<String, String>(mapOf(REQUEST_ID to SKU)) {
            override fun remove(key: String): String? =
                super.remove(key).also { if (endWhileDelivering) lifecycle.endGeneration() }
        }
        privateField(module, "unansweredPurchaseSkus").set(module, skus)

        module.onPurchaseResponse(successfulResponse())

        return (privateField(module, "cachedAmazonUserData").get(module) as UserData?)?.userId
    }

    private fun privateField(module: OpenIapModule, name: String) =
        module.javaClass.getDeclaredField(name).apply { isAccessible = true }

    private fun purchaseProps() = RequestPurchaseProps(
        request = RequestPurchaseProps.Request.Purchase(
            RequestPurchasePropsByPlatforms(google = RequestPurchaseAndroidProps(skus = listOf(SKU))),
        ),
        type = ProductQueryType.InApp,
    )

    @Test
    fun `setting the activity does not arm the cancel fallback`() {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext())
        val pending = trackPurchase(module)

        module.setActivity(Robolectric.buildActivity(Activity::class.java).create().get())
        ShadowLooper.idleMainLooper(2, TimeUnit.SECONDS)

        assertFalse("only a resume after the Appstore UI arms the fallback", pending.isCompleted)
    }

    private fun pumpMainLooperUntil(condition: () -> Boolean) {
        repeat(500) {
            if (condition()) return
            ShadowLooper.idleMainLooper()
            Thread.sleep(10)
        }
        throw AssertionError("condition not met in time")
    }

    /** Puts the module in the state requestAmazonPurchase leaves while the Appstore UI is open. */
    private fun trackPurchase(module: OpenIapModule): CompletableDeferred<PurchaseResponse> {
        val pending = CompletableDeferred<PurchaseResponse>()
        privateMap<CompletableDeferred<PurchaseResponse>>(module, "purchaseRequests")[REQUEST_ID] = pending
        privateMap<String>(module, "purchaseSkuByRequestId")[REQUEST_ID] = SKU
        OpenIapModule::class.java.getDeclaredMethod("trackPurchaseRequest", String::class.java).apply {
            isAccessible = true
            invoke(module, REQUEST_ID)
        }
        return pending
    }

    @Suppress("UNCHECKED_CAST")
    private fun <V> privateMap(module: OpenIapModule, name: String): ConcurrentHashMap<String, V> =
        OpenIapModule::class.java.getDeclaredField(name).apply { isAccessible = true }
            .get(module) as ConcurrentHashMap<String, V>

    private fun successfulResponse(): PurchaseResponse = PurchaseResponseBuilder()
        .setRequestId(RequestId.fromString(REQUEST_ID))
        .setRequestStatus(PurchaseResponse.RequestStatus.SUCCESSFUL)
        .setUserData(UserDataBuilder().setUserId("amazon-user").setMarketplace("US").build())
        .setReceipt(
            ReceiptBuilder()
                .setReceiptId(RECEIPT_ID)
                .setSku(SKU)
                .setProductType(AmazonProductType.CONSUMABLE)
                .setPurchaseDate(Date(1_700_000_000_000L))
                .build()
        )
        .build()

    private companion object {
        const val REQUEST_ID = "purchase-request-1"
        const val SKU = "coins"
        const val RECEIPT_ID = "receipt-1"
    }
}

/** Accepts a purchase without the Appstore and issues a fixed request id. */
@Implements(PurchasingService::class)
class IssuingPurchasingService {
    companion object {
        var onPurchase: () -> Unit = {}

        @JvmStatic
        @Implementation
        @Suppress("UNUSED_PARAMETER")
        fun purchase(sku: String): RequestId {
            onPurchase()
            return RequestId.fromString("purchase-request-1")
        }
    }
}
