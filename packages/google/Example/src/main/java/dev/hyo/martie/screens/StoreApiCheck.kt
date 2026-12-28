package dev.hyo.martie.screens

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import dev.hyo.martie.IapConstants
import dev.hyo.martie.models.AppColors
import dev.hyo.openiap.BillingProgramAndroid
import dev.hyo.openiap.FetchProductsResultAll
import dev.hyo.openiap.FetchProductsResultProducts
import dev.hyo.openiap.FetchProductsResultSubscriptions
import dev.hyo.openiap.ProductCommon
import dev.hyo.openiap.ProductOrSubscription
import dev.hyo.openiap.ProductQueryType
import dev.hyo.openiap.ProductRequest
import dev.hyo.openiap.ProductType
import dev.hyo.openiap.store.OpenIapStore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** [run] returns whether the store's answer makes sense, not only that it answered. */
private class StoreApiCheck(val name: String, val run: suspend () -> Boolean)

private data class StoreApiResult(val name: String, val error: String?)

/** Types of the priced items. Google Play answers an unknown SKU with a placeholder that has no price. */
private suspend fun OpenIapStore.pricedTypes(skus: List<String>, type: ProductQueryType): Set<ProductType> {
    val items: List<ProductCommon> = when (val result = fetchProducts(ProductRequest(skus, type))) {
        is FetchProductsResultProducts -> result.value.orEmpty()
        is FetchProductsResultSubscriptions -> result.value.orEmpty()
        is FetchProductsResultAll -> result.value.orEmpty().map { item ->
            when (item) {
                is ProductOrSubscription.ProductItem -> item.value
                is ProductOrSubscription.ProductSubscriptionItem -> item.value
            }
        }
    }
    return items.filter { it.displayPrice.isNotEmpty() }.map { it.type }.toSet()
}

private fun storeApiChecks(store: OpenIapStore) = listOf(
    StoreApiCheck("fetchProducts all") {
        store.pricedTypes(IapConstants.INAPP_SKUS + IapConstants.SUBS_SKUS, ProductQueryType.All) ==
            setOf(ProductType.InApp, ProductType.Subs)
    },
    StoreApiCheck("fetchProducts in-app") {
        store.pricedTypes(IapConstants.INAPP_SKUS, ProductQueryType.InApp) == setOf(ProductType.InApp)
    },
    StoreApiCheck("fetchProducts subs") {
        store.pricedTypes(IapConstants.SUBS_SKUS, ProductQueryType.Subs) == setOf(ProductType.Subs)
    },
    StoreApiCheck("getAvailablePurchases") {
        store.getAvailablePurchases(null).all { it.productId.isNotEmpty() }
    },
    StoreApiCheck("getActiveSubscriptions") {
        store.getActiveSubscriptions().all { it.productId.isNotEmpty() }
    },
    StoreApiCheck("hasActiveSubscriptions") {
        store.hasActiveSubscriptions() == store.getActiveSubscriptions().isNotEmpty()
    },
    StoreApiCheck("isExternalPurchaseLinkAvailable") {
        store.isExternalPurchaseLinkAvailable()
        true
    },
    StoreApiCheck("isBillingProgramAvailable") {
        val program = BillingProgramAndroid.ExternalOffer
        store.isBillingProgramAvailable(program).billingProgram == program
    },
)

/** Calls every store API that needs no purchase, sign-in, or store screen. */
@Composable
fun StoreApiCheckSection(store: OpenIapStore, modifier: Modifier = Modifier) {
    val scope = rememberCoroutineScope()
    var running by remember { mutableStateOf(false) }
    var results by remember { mutableStateOf<List<StoreApiResult>>(emptyList()) }

    fun runChecks() = scope.launch {
        running = true
        results = storeApiChecks(store).map { check ->
            StoreApiResult(
                check.name,
                try {
                    if (check.run()) null else "unexpected result"
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    e.message ?: e.toString()
                }
            )
        }
        running = false
    }

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Button(onClick = { runChecks() }, enabled = !running, modifier = Modifier.fillMaxWidth()) {
            Text(if (running) "Checking..." else "Check Store APIs")
        }
        if (results.isNotEmpty() && !running) {
            val failed = results.count { it.error != null }
            Text(
                "API check: ${results.size - failed} passed, $failed failed",
                fontWeight = FontWeight.SemiBold,
                color = AppColors.textPrimary
            )
        }
        results.forEach { (name, error) ->
            Text(
                if (error == null) "✅ $name" else "❌ $name: $error",
                style = MaterialTheme.typography.bodySmall,
                color = AppColors.textSecondary
            )
        }
    }
}
