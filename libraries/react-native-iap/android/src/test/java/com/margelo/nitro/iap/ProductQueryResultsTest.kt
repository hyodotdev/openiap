package com.margelo.nitro.iap

import dev.hyo.openiap.FetchProductsResultAll
import dev.hyo.openiap.FetchProductsResultProducts
import dev.hyo.openiap.FetchProductsResultSubscriptions
import dev.hyo.openiap.ProductAndroid
import dev.hyo.openiap.ProductOrSubscription
import dev.hyo.openiap.ProductSubscriptionAndroid
import org.junit.Assert.assertEquals
import org.junit.Test

class ProductQueryResultsTest {
    private val product = ProductAndroid(
        currency = "USD",
        description = "100 coins",
        displayPrice = "\$0.99",
        id = "coins_100",
        nameAndroid = "Coins",
        title = "Coins",
    )
    private val subscription = ProductSubscriptionAndroid(
        currency = "USD",
        description = "Monthly",
        displayPrice = "\$4.99",
        id = "premium_monthly",
        nameAndroid = "Premium",
        subscriptionOffers = emptyList(),
        title = "Premium",
    )

    @Test
    fun `an all query keeps products and subscriptions`() {
        val result = FetchProductsResultAll(
            listOf(
                ProductOrSubscription.ProductSubscriptionItem(subscription),
                ProductOrSubscription.ProductItem(product),
            ),
        )

        assertEquals(listOf(subscription, product), result.productsOrEmpty())
    }

    @Test
    fun `typed queries keep their items`() {
        assertEquals(
            listOf(product),
            FetchProductsResultProducts(listOf(product)).productsOrEmpty(),
        )
        assertEquals(
            listOf(subscription),
            FetchProductsResultSubscriptions(listOf(subscription)).productsOrEmpty(),
        )
    }
}
