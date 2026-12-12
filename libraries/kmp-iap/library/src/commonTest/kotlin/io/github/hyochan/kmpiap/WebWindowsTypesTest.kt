package io.github.hyochan.kmpiap

import io.github.hyochan.kmpiap.openiap.*
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Wire-shape checks for the hosted-checkout and Microsoft Store members of the generated unions. */
class WebWindowsTypesTest {
    private fun purchase(typename: String, store: String, vararg extra: Pair<String, Any?>) =
        mapOf<String, Any?>(
            "__typename" to typename,
            "store" to store,
            "id" to "txn",
            "productId" to "sku",
            "quantity" to 1,
            "isAutoRenewing" to false,
            "purchaseState" to "purchased",
            "transactionDate" to 1.0,
        ) + extra

    private fun product(typename: String, platform: String, type: String, vararg extra: Pair<String, Any?>) =
        mapOf<String, Any?>(
            "__typename" to typename,
            "id" to "sku",
            "title" to "Title",
            "description" to "Description",
            "displayPrice" to "$1.00",
            "currency" to "USD",
            "platform" to platform,
            "type" to type,
        ) + extra

    private val monthly = mapOf("unit" to "month", "value" to 1)

    @Test
    fun eachNewStoreCasePairsWithItsOwnStoreId() {
        val stores = mapOf("microsoft" to IapStore.Microsoft, "stripe" to IapStore.Stripe, "paddle" to IapStore.Paddle)
        for ((id, store) in stores) {
            assertEquals(store, IapStore.fromJson(id))
            assertEquals(id, store.toJson())
            val typename = if (store == IapStore.Microsoft) "PurchaseWindows" else "PurchaseWeb"
            val decoded = Purchase.fromJson(purchase(typename, id))
            assertEquals(store, decoded.store)
            assertEquals(id, decoded.storeId)
            assertFailsWith<IllegalArgumentException> {
                Purchase.fromJson(purchase(typename, id, "storeId" to "other_store"))
            }
            assertFailsWith<IllegalArgumentException> {
                Purchase.fromJson(purchase(typename, "unknown", "storeId" to id))
            }
        }
    }

    @Test
    fun webPurchaseDecodesThroughTheUnionAndRoundTrips() {
        val wire = purchase("PurchaseWeb", "stripe", "transactionId" to "txn", "isFinishedWeb" to true, "currentPlanId" to "plan")
        val decoded = assertIs<PurchaseWeb>(Purchase.fromJson(wire))
        assertEquals("txn", decoded.transactionId)
        assertTrue(decoded.isFinishedWeb)
        assertEquals("plan", decoded.currentPlanId)
        assertEquals("PurchaseWeb", decoded.toJson()["__typename"])
        assertEquals<Purchase>(decoded, Purchase.fromJson(decoded.toJson()))

        val other = Purchase.fromJson(purchase("PurchaseWeb", "unknown", "storeId" to "my_provider"))
        assertEquals(IapStore.Unknown, other.store)
        assertEquals("my_provider", other.storeId)
    }

    @Test
    fun windowsPurchaseDecodesThroughTheUnionAndRoundTrips() {
        val wire = purchase("PurchaseWindows", "microsoft", "isFinishedWindows" to true, "expirationDateWindows" to 2.0)
        val decoded = assertIs<PurchaseWindows>(Purchase.fromJson(wire))
        assertNull(decoded.transactionId)
        assertNull(decoded.purchaseToken)
        assertTrue(decoded.isFinishedWindows)
        assertEquals(2.0, decoded.expirationDateWindows)
        assertEquals("PurchaseWindows", decoded.toJson()["__typename"])
        assertEquals<Purchase>(decoded, Purchase.fromJson(decoded.toJson()))
    }

    @Test
    fun webAndWindowsProductsSelectTheirUnionLeaf() {
        val web = assertIs<ProductWeb>(Product.fromJson(product("ProductWeb", "web", "in-app", "isConsumableWeb" to true)))
        assertTrue(web.isConsumableWeb)
        assertEquals(IapPlatform.Web, web.platform)

        val windows = assertIs<ProductWindows>(
            Product.fromJson(product("ProductWindows", "windows", "in-app", "storeProductIdWindows" to "9NBLGGH4R315", "isConsumableWindows" to false)),
        )
        assertEquals("9NBLGGH4R315", windows.storeProductIdWindows)
        assertEquals(IapPlatform.Windows, windows.platform)

        val webPlan = assertIs<ProductSubscriptionWeb>(
            ProductSubscription.fromJson(product("ProductSubscriptionWeb", "web", "subs", "subscriptionPeriodWeb" to monthly, "subscriptionTierWeb" to 2)),
        )
        assertEquals(SubscriptionPeriodUnit.Month, webPlan.subscriptionPeriodWeb.unit)
        assertEquals(2, webPlan.subscriptionTierWeb)

        val windowsPlan = assertIs<ProductSubscriptionWindows>(
            ProductSubscription.fromJson(product("ProductSubscriptionWindows", "windows", "subs", "storeProductIdWindows" to "9P7SGH34JT0R", "subscriptionPeriodWindows" to monthly)),
        )
        assertEquals(1, windowsPlan.subscriptionPeriodWindows.value)

        for (item in listOf<Product>(web, windows)) {
            assertEquals<ProductOrSubscription>(ProductOrSubscription.ProductItem(item), ProductOrSubscription.fromJson(item.toJson()))
        }
        for (item in listOf<ProductSubscription>(webPlan, windowsPlan)) {
            assertEquals<ProductOrSubscription>(ProductOrSubscription.ProductSubscriptionItem(item), ProductOrSubscription.fromJson(item.toJson()))
        }
        assertFailsWith<IllegalArgumentException> {
            ProductSubscription.fromJson(product("ProductSubscriptionWeb", "web", "subs"))
        }
    }

    @Test
    fun activeSubscriptionCarriesTheWebAndWindowsFields() {
        val wire =
            mapOf<String, Any?>(
                "productId" to "premium",
                "isActive" to true,
                "transactionId" to "txn",
                "transactionDate" to 1.0,
                "expirationDateWeb" to 2.0,
                "willRenewWeb" to false,
                "pendingProductIdWeb" to "premium_year",
                "environmentWeb" to "sandbox",
                "expirationDateWindows" to 3.0,
            )
        val decoded = ActiveSubscription.fromJson(wire)
        assertEquals(2.0, decoded.expirationDateWeb)
        assertEquals(false, decoded.willRenewWeb)
        assertEquals("premium_year", decoded.pendingProductIdWeb)
        assertEquals("sandbox", decoded.environmentWeb)
        assertEquals(3.0, decoded.expirationDateWindows)
        assertEquals(decoded, ActiveSubscription.fromJson(decoded.toJson()))
    }
}
