@file:Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")

package dev.hyo.openiap

import android.app.Activity
import androidx.test.core.app.ApplicationProvider
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.AcknowledgePurchaseResponseListener
import com.android.billingclient.api.AlternativeBillingOnlyAvailabilityListener
import com.android.billingclient.api.AlternativeBillingOnlyInformationDialogListener
import com.android.billingclient.api.AlternativeBillingOnlyReportingDetailsListener
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingConfigResponseListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingProgramAvailabilityListener
import com.android.billingclient.api.BillingProgramInformationDialogListener
import com.android.billingclient.api.BillingProgramInformationDialogParams
import com.android.billingclient.api.BillingProgramReportingDetailsListener
import com.android.billingclient.api.BillingProgramReportingDetailsParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ConsumeParams
import com.android.billingclient.api.ConsumeResponseListener
import com.android.billingclient.api.ExternalOfferAvailabilityListener
import com.android.billingclient.api.ExternalOfferInformationDialogListener
import com.android.billingclient.api.ExternalOfferReportingDetailsListener
import com.android.billingclient.api.GetBillingChoiceInfoParams
import com.android.billingclient.api.GetBillingConfigParams
import com.android.billingclient.api.BillingChoiceInfoResponseListener
import com.android.billingclient.api.InAppMessageParams
import com.android.billingclient.api.InAppMessageResponseListener
import com.android.billingclient.api.LaunchExternalLinkParams
import com.android.billingclient.api.LaunchExternalLinkResponseListener
import com.android.billingclient.api.ProductDetailsResponseListener
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesResponseListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryProductDetailsResult
import com.android.billingclient.api.QueryPurchasesParams
import dev.hyo.openiap.helpers.ProductManager
import dev.hyo.openiap.helpers.ActiveStoreConnection
import dev.hyo.openiap.helpers.ActiveStoreOperationRegistry
import dev.hyo.openiap.helpers.SubscriptionBasePlanOffer
import dev.hyo.openiap.helpers.queryAlreadyOwnedPurchases
import dev.hyo.openiap.helpers.queryPurchases
import dev.hyo.openiap.helpers.restorePurchases
import dev.hyo.openiap.helpers.resolveBasePlanIdForOfferToken
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class QueryPurchasesRaceTest {

    @Test
    fun `queryPurchases tolerates duplicate concurrent callbacks`() = runTest {
        val client = DuplicateBillingClient()

        queryPurchases(client, operations(client), BillingClient.ProductType.INAPP)

        assertTrue(
            "queryPurchases must ignore duplicate concurrent callbacks without double-resuming: " +
                client.callbackFailures.joinToString { it::class.java.simpleName },
            client.callbackFailures.isEmpty()
        )
    }

    @Test
    fun `getAvailableItems reads both product types only for All`() = runBlocking {
        val module = OpenIapModule(ApplicationProvider.getApplicationContext<android.content.Context>())
        for ((type, queried) in listOf(
            ProductQueryType.All to setOf(BillingClient.ProductType.INAPP, BillingClient.ProductType.SUBS),
            ProductQueryType.Subs to setOf(BillingClient.ProductType.SUBS),
            ProductQueryType.InApp to setOf(BillingClient.ProductType.INAPP),
        )) {
            val client = DuplicateBillingClient(purchases = listOf(billingPurchase("coins", "token")))
            OpenIapModule::class.java.getDeclaredField("billingClient").apply { isAccessible = true }
                .set(module, client)

            assertEquals(queried.size, module.getAvailableItems(type).size)
            assertEquals(queried, client.queriedTypes.toSet())
        }
    }

    @Test
    fun `queryAlreadyOwnedPurchases tolerates duplicate concurrent callbacks`() {
        val client = DuplicateBillingClient()
        val completions = AtomicInteger(0)

        queryAlreadyOwnedPurchases(
            client,
            BillingClient.ProductType.INAPP,
            listOf("product-id")
        ) {
            completions.incrementAndGet()
        }

        assertEquals(1, completions.get())
        assertTrue(
            "queryAlreadyOwnedPurchases must ignore duplicate concurrent callbacks: " +
                client.callbackFailures.joinToString { it::class.java.simpleName },
            client.callbackFailures.isEmpty()
        )
    }

    @Test
    fun `queryAlreadyOwnedPurchases filters purchases by requested sku`() {
        val requested = billingPurchase("requested-product", "requested-token")
        assertEquals(listOf("requested-product"), requested.products)

        val client = DuplicateBillingClient(
            purchases = listOf(
                requested,
                billingPurchase("other-product", "other-token")
            )
        )
        val recoveredProductIds = mutableListOf<String>()

        queryAlreadyOwnedPurchases(
            client,
            BillingClient.ProductType.SUBS,
            listOf("requested-product")
        ) { purchases ->
            recoveredProductIds += purchases.map { it.productId }
        }

        assertEquals(listOf("requested-product"), recoveredProductIds)
    }

    @Test
    fun `queryAlreadyOwnedPurchases keeps only tokens new since the launch`() {
        val client = DuplicateBillingClient(
            purchases = listOf(
                billingPurchase("requested-product", "old-token", purchaseTime = 1_001),
                billingPurchase("requested-product", "new-pending-token", pending = true),
                billingPurchase("requested-product", "new-token", purchaseTime = 999),
            )
        )
        val recoveredTokens = mutableListOf<String>()

        queryAlreadyOwnedPurchases(
            client,
            BillingClient.ProductType.SUBS,
            listOf("requested-product"),
            tokensBeforeLaunch = setOf("old-token"),
        ) { purchases ->
            recoveredTokens += purchases.mapNotNull { it.purchaseToken }
        }

        assertEquals(listOf("new-pending-token", "new-token"), recoveredTokens)
    }

    @Test
    fun `queryAlreadyOwnedPurchases preserves requested subscription base plan`() {
        val client = DuplicateBillingClient(
            purchases = listOf(billingPurchase("subscription-product", "subscription-token"))
        )
        val recoveredPlanIds = mutableListOf<String?>()

        queryAlreadyOwnedPurchases(
            client,
            BillingClient.ProductType.SUBS,
            listOf("subscription-product"),
            mapOf("subscription-product" to "premium-yearly")
        ) { purchases ->
            recoveredPlanIds += purchases.map { it.currentPlanId }
        }

        assertEquals(listOf("premium-yearly"), recoveredPlanIds)
    }

    @Test
    fun `resolveBasePlanIdForOfferToken prefers requested offer token`() {
        val offers = listOf(
            SubscriptionBasePlanOffer(
                offerToken = "monthly-offer-token",
                basePlanId = "monthly"
            ),
            SubscriptionBasePlanOffer(
                offerToken = "yearly-offer-token",
                basePlanId = "yearly"
            )
        )

        assertEquals(
            "yearly",
            resolveBasePlanIdForOfferToken(offers, "yearly-offer-token")
        )
    }

    @Test
    fun `resolveBasePlanIdForOfferToken only infers an unambiguous plan`() {
        val monthly = SubscriptionBasePlanOffer("monthly-offer", "monthly")

        assertEquals("monthly", resolveBasePlanIdForOfferToken(listOf(monthly), null))
        assertNull(
            resolveBasePlanIdForOfferToken(
                listOf(monthly, SubscriptionBasePlanOffer("yearly-offer", "yearly")),
                null,
            )
        )
    }

    @Test
    fun `queryAlreadyOwnedPurchases completes when query throws`() {
        val client = DuplicateBillingClient(throwsOnQueryPurchases = true)
        val completions = AtomicInteger(0)
        val recoveredSizes = mutableListOf<Int>()

        queryAlreadyOwnedPurchases(
            client,
            BillingClient.ProductType.INAPP,
            listOf("product-id")
        ) { purchases ->
            completions.incrementAndGet()
            recoveredSizes += purchases.size
        }

        assertEquals(1, completions.get())
        assertEquals(listOf(0), recoveredSizes)
    }

    @Test
    fun `ProductManager getOrQuery tolerates duplicate concurrent callbacks`() = runTest {
        val client = DuplicateBillingClient()
        val productManager = ProductManager()

        productManager.getOrQuery(
            client,
            listOf("product-id"),
            BillingClient.ProductType.INAPP,
            operations(client),
        )

        assertTrue(
            "getOrQuery must ignore duplicate concurrent callbacks without double-resuming: " +
                client.callbackFailures.joinToString { it::class.java.simpleName },
            client.callbackFailures.isEmpty()
        )
    }

    @Test
    fun `queryPurchases throws the typed Play error on non OK response`() = runTest {
        val client = DuplicateBillingClient(
            purchaseResponseCodes = listOf(
                BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE,
            ),
        )

        val error = try {
            queryPurchases(client, operations(client), BillingClient.ProductType.INAPP)
            null
        } catch (thrown: OpenIapError) {
            thrown
        }

        assertTrue(error is OpenIapError.ServiceUnavailable)
        assertEquals("owned purchase query failed", error?.debugMessage)
    }

    @Test
    fun `queryPurchases includes suspended subscriptions when requested`() = runTest {
        val client = DuplicateBillingClient()

        queryPurchases(
            client,
            operations(client),
            BillingClient.ProductType.SUBS,
            includeSuspended = true,
        )

        assertTrue(client.lastQueryPurchasesParams!!.getIncludeSuspendedSubscriptions())
    }

    @Test
    fun `queryPurchases falls back when suspended subscriptions are unsupported`() = runTest {
        val client = DuplicateBillingClient(
            suspendedSubscriptionsFeatureResponseCode =
                BillingClient.BillingResponseCode.FEATURE_NOT_SUPPORTED,
        )

        queryPurchases(
            client,
            operations(client),
            BillingClient.ProductType.SUBS,
            includeSuspended = true,
        )

        assertFalse(client.lastQueryPurchasesParams!!.getIncludeSuspendedSubscriptions())
    }

    @Test
    fun `restorePurchases rejects partial success`() = runTest {
        val client = DuplicateBillingClient(
            purchaseResponseCodes = listOf(
                BillingClient.BillingResponseCode.OK,
                BillingClient.BillingResponseCode.SERVICE_DISCONNECTED,
            ),
        )

        val error = try {
            restorePurchases(client, operations(client))
            null
        } catch (thrown: OpenIapError) {
            thrown
        }

        assertTrue(error is OpenIapError.ServiceDisconnected)
    }

    @Test
    fun `ProductManager refreshes complete cache hits on every fetch`() = runTest {
        val client = DuplicateBillingClient()
        val productManager = ProductManager()
        val operations = operations(client)

        repeat(2) {
            productManager.getOrQuery(
                client,
                listOf("product-id"),
                BillingClient.ProductType.INAPP,
                operations,
            )
        }

        assertEquals(2, client.productDetailsQueryCount.get())
    }

    private fun operations(client: BillingClient): ActiveStoreOperationRegistry<BillingClient> {
        val lock = Any()
        return ActiveStoreOperationRegistry(lock) {
            ActiveStoreConnection(client, 0L)
        }
    }

    private fun billingPurchase(
        productId: String,
        token: String,
        purchaseTime: Long = 1,
        pending: Boolean = false,
    ): Purchase = Purchase(
        """
        {
          "orderId": "order-$productId",
          "packageName": "dev.hyo.openiap.test",
          "productId": "$productId",
          "productIds": ["$productId"],
          "purchaseTime": $purchaseTime,
          "purchaseState": ${if (pending) 4 else 0},
          "purchaseToken": "$token",
          "quantity": 1,
          "acknowledged": false
        }
        """.trimIndent(),
        "signature"
    )

    private class DuplicateBillingClient(
        private val purchases: List<Purchase> = emptyList(),
        private val throwsOnQueryPurchases: Boolean = false,
        purchaseResponseCodes: List<Int> = emptyList(),
        private val suspendedSubscriptionsFeatureResponseCode: Int =
            BillingClient.BillingResponseCode.OK,
    ) : BillingClient() {
        val callbackFailures = Collections.synchronizedList(mutableListOf<Throwable>())
        val productDetailsQueryCount = AtomicInteger(0)
        val queriedTypes = java.util.concurrent.CopyOnWriteArrayList<String>()
        var lastQueryPurchasesParams: QueryPurchasesParams? = null
            private set
        private val purchaseResponseCodes =
            java.util.concurrent.ConcurrentLinkedQueue(purchaseResponseCodes)

        override fun queryPurchasesAsync(
            params: QueryPurchasesParams,
            listener: PurchasesResponseListener
        ) {
            lastQueryPurchasesParams = params
            queriedTypes += params.zza()
            if (throwsOnQueryPurchases) {
                throw IllegalStateException("query failed")
            }
            val result = BillingResult.newBuilder()
                .setResponseCode(
                    purchaseResponseCodes.poll() ?: BillingResponseCode.OK
                )
                .setDebugMessage("owned purchase query failed")
                .build()
            val purchaseList = purchases.ifEmpty {
                CallbackBarrierList(callbackCount = 2)
            }
            runDuplicateCallbacks {
                listener.onQueryPurchasesResponse(result, purchaseList)
            }
        }

        override fun queryProductDetailsAsync(
            params: QueryProductDetailsParams,
            listener: ProductDetailsResponseListener
        ) {
            productDetailsQueryCount.incrementAndGet()
            val billingResult = BillingResult.newBuilder()
                .setResponseCode(BillingResponseCode.OK)
                .build()
            val productDetails = CallbackBarrierList<com.android.billingclient.api.ProductDetails>(
                callbackCount = 2
            )
            val result = QueryProductDetailsResult.create(productDetails, emptyList())
            runDuplicateCallbacks {
                listener.onProductDetailsResponse(billingResult, result)
            }
        }

        /**
         * Blocks callback threads inside purchase mapping, then releases them
         * together. The old implementation entered this block after checking
         * isActive, making both callbacks race into continuation.resume().
         */
        private class CallbackBarrierList<T>(
            private val callbackCount: Int
        ) : AbstractList<T>() {
            private val ready = CountDownLatch(callbackCount)

            override val size: Int = 0

            override fun get(index: Int): T {
                throw IndexOutOfBoundsException(index)
            }

            override fun iterator(): Iterator<T> = object : Iterator<T> {
                override fun hasNext(): Boolean {
                    ready.countDown()
                    ready.await(250, TimeUnit.MILLISECONDS)
                    return false
                }

                override fun next(): T {
                    throw NoSuchElementException()
                }
            }
        }

        private fun runDuplicateCallbacks(callback: () -> Unit) {
            val callbacksReady = CountDownLatch(2)
            val startCallbacks = CountDownLatch(1)
            val callbacks = List(2) {
                thread(start = false) {
                    runCatching {
                        callbacksReady.countDown()
                        check(startCallbacks.await(5, TimeUnit.SECONDS)) {
                            "timed out waiting to start duplicate callbacks"
                        }
                        callback()
                    }.onFailure { callbackFailures += it }
                }
            }

            callbacks.forEach { it.start() }
            check(callbacksReady.await(5, TimeUnit.SECONDS)) {
                "timed out waiting for duplicate callback threads"
            }
            startCallbacks.countDown()
            callbacks.forEach { it.join() }
        }

        override fun isReady(): Boolean = true

        override fun getConnectionState(): Int = ConnectionState.CONNECTED

        override fun isFeatureSupported(feature: String): BillingResult =
            if (feature == FeatureType.INCLUDE_SUSPENDED_SUBSCRIPTIONS) {
                BillingResult.newBuilder()
                    .setResponseCode(suspendedSubscriptionsFeatureResponseCode)
                    .build()
            } else {
                unsupported()
            }

        override fun launchBillingFlow(
            activity: Activity,
            params: BillingFlowParams
        ): BillingResult = unsupported()

        override fun showAlternativeBillingOnlyInformationDialog(
            activity: Activity,
            listener: AlternativeBillingOnlyInformationDialogListener
        ): BillingResult = unsupported()

        override fun showExternalOfferInformationDialog(
            activity: Activity,
            listener: ExternalOfferInformationDialogListener
        ): BillingResult = unsupported()

        override fun showInAppMessages(
            activity: Activity,
            params: InAppMessageParams,
            listener: InAppMessageResponseListener
        ): BillingResult = unsupported()

        override fun showBillingProgramInformationDialog(
            activity: Activity,
            params: BillingProgramInformationDialogParams,
            listener: BillingProgramInformationDialogListener
        ) = unsupportedUnit()

        override fun acknowledgePurchase(
            params: AcknowledgePurchaseParams,
            listener: AcknowledgePurchaseResponseListener
        ) = unsupportedUnit()

        override fun consumeAsync(
            params: ConsumeParams,
            listener: ConsumeResponseListener
        ) = unsupportedUnit()

        override fun createAlternativeBillingOnlyReportingDetailsAsync(
            listener: AlternativeBillingOnlyReportingDetailsListener
        ) = unsupportedUnit()

        override fun createBillingProgramReportingDetailsAsync(
            params: BillingProgramReportingDetailsParams,
            listener: BillingProgramReportingDetailsListener
        ) = unsupportedUnit()

        override fun createExternalOfferReportingDetailsAsync(
            listener: ExternalOfferReportingDetailsListener
        ) = unsupportedUnit()

        override fun endConnection() = Unit

        override fun getBillingConfigAsync(
            params: GetBillingConfigParams,
            listener: BillingConfigResponseListener
        ) = unsupportedUnit()

        override fun getBillingChoiceInfoAsync(
            params: GetBillingChoiceInfoParams,
            listener: BillingChoiceInfoResponseListener
        ) = unsupportedUnit()

        override fun isAlternativeBillingOnlyAvailableAsync(
            listener: AlternativeBillingOnlyAvailabilityListener
        ) = unsupportedUnit()

        override fun isBillingProgramAvailableAsync(
            billingProgram: Int,
            listener: BillingProgramAvailabilityListener
        ) = unsupportedUnit()

        override fun isExternalOfferAvailableAsync(
            listener: ExternalOfferAvailabilityListener
        ) = unsupportedUnit()

        override fun launchExternalLink(
            activity: Activity,
            params: LaunchExternalLinkParams,
            listener: LaunchExternalLinkResponseListener
        ) = unsupportedUnit()

        override fun startConnection(listener: BillingClientStateListener) =
            unsupportedUnit()

        private fun unsupported(): BillingResult = BillingResult.newBuilder()
            .setResponseCode(BillingResponseCode.FEATURE_NOT_SUPPORTED)
            .build()

        private fun unsupportedUnit() = Unit
    }
}
