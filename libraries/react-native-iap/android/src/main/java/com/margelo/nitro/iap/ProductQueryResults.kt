package com.margelo.nitro.iap

import dev.hyo.openiap.FetchProductsResult
import dev.hyo.openiap.FetchProductsResultAll
import dev.hyo.openiap.FetchProductsResultProducts
import dev.hyo.openiap.FetchProductsResultSubscriptions
import dev.hyo.openiap.ProductCommon
import dev.hyo.openiap.ProductOrSubscription

internal fun FetchProductsResult.productsOrEmpty(): List<ProductCommon> = when (this) {
    is FetchProductsResultProducts -> value.orEmpty()
    is FetchProductsResultSubscriptions -> value.orEmpty()
    is FetchProductsResultAll -> value.orEmpty().map { item ->
        when (item) {
            is ProductOrSubscription.ProductItem -> item.value
            is ProductOrSubscription.ProductSubscriptionItem -> item.value
        }
    }
}
