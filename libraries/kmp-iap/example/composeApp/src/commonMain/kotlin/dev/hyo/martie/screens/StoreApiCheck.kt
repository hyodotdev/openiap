package dev.hyo.martie.screens

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.hyo.martie.theme.AppColors
import io.github.hyochan.kmpiap.fetchProducts
import io.github.hyochan.kmpiap.getCurrentPlatform
import io.github.hyochan.kmpiap.kmpIapInstance
import io.github.hyochan.kmpiap.openiap.BillingProgramAndroid
import io.github.hyochan.kmpiap.openiap.FetchProductsResultAll
import io.github.hyochan.kmpiap.openiap.FetchProductsResultProducts
import io.github.hyochan.kmpiap.openiap.FetchProductsResultSubscriptions
import io.github.hyochan.kmpiap.openiap.IapPlatform
import io.github.hyochan.kmpiap.openiap.ProductCommon
import io.github.hyochan.kmpiap.openiap.ProductOrSubscription
import io.github.hyochan.kmpiap.openiap.ProductQueryType
import io.github.hyochan.kmpiap.openiap.ProductRequest
import io.github.hyochan.kmpiap.openiap.ProductSubscriptionIOS
import io.github.hyochan.kmpiap.openiap.ProductType
import io.github.hyochan.kmpiap.openiap.Purchase
import io.github.hyochan.kmpiap.openiap.PurchaseOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** [run] returns whether the store's answer makes sense, not only that it answered. */
private class StoreApiCheck(val name: String, val run: suspend () -> Boolean)

private data class StoreApiResult(val name: String, val error: String?)

private val certifiedId = NonConsumableProductIds.first()
private val subscriptionId = SubscriptionProductIds.first()

/** Types of the priced items. Google Play answers an unknown SKU with a placeholder that has no price. */
private suspend fun pricedTypes(skus: List<String>, type: ProductQueryType): Set<ProductType> {
    val items: List<ProductCommon> = when (val result = kmpIapInstance.fetchProducts(ProductRequest(skus, type))) {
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

/** The certified product's id when the purchases list it, else null. */
private fun certifiedIn(purchases: List<Purchase>) = certifiedId.takeIf { id -> purchases.any { it.productId == id } }

private val sharedChecks = listOf(
    StoreApiCheck("fetchProducts all") {
        pricedTypes(AllProductIds, ProductQueryType.All) == setOf(ProductType.InApp, ProductType.Subs)
    },
    StoreApiCheck("fetchProducts in-app") {
        pricedTypes(InAppProductIds, ProductQueryType.InApp) == setOf(ProductType.InApp)
    },
    StoreApiCheck("fetchProducts subs") {
        pricedTypes(SubscriptionProductIds, ProductQueryType.Subs) == setOf(ProductType.Subs)
    },
    StoreApiCheck("getStorefront") { kmpIapInstance.getStorefront().isNotEmpty() },
    StoreApiCheck("getAvailablePurchases") {
        kmpIapInstance.getAvailablePurchases().all { it.productId.isNotEmpty() }
    },
    StoreApiCheck("getActiveSubscriptions") {
        kmpIapInstance.getActiveSubscriptions().all { it.productId.isNotEmpty() }
    },
    StoreApiCheck("hasActiveSubscriptions") {
        kmpIapInstance.hasActiveSubscriptions() == kmpIapInstance.getActiveSubscriptions().isNotEmpty()
    },
    StoreApiCheck("isExternalPurchaseLinkAvailable") {
        kmpIapInstance.isExternalPurchaseLinkAvailable()
        true
    },
)

private val androidChecks = listOf(
    StoreApiCheck("isBillingProgramAvailableAndroid") {
        val program = BillingProgramAndroid.ExternalOffer
        kmpIapInstance.isBillingProgramAvailableAndroid(program).billingProgram == program
    },
)

private val iosChecks = listOf(
    StoreApiCheck("canMakePaymentsIOS") { kmpIapInstance.canMakePaymentsIOS() },
    StoreApiCheck("currentEntitlementIOS") {
        val active = kmpIapInstance.getAvailablePurchases(PurchaseOptions(onlyIncludeActiveItemsIOS = true))
        kmpIapInstance.currentEntitlementIOS(certifiedId)?.productId == certifiedIn(active)
    },
    StoreApiCheck("latestTransactionIOS") {
        kmpIapInstance.latestTransactionIOS(certifiedId)?.productId == certifiedIn(kmpIapInstance.getAllTransactionsIOS())
    },
    StoreApiCheck("isTransactionVerifiedIOS") {
        kmpIapInstance.isTransactionVerifiedIOS(certifiedId) ==
            (kmpIapInstance.latestTransactionIOS(certifiedId) != null)
    },
    StoreApiCheck("getTransactionJwsIOS") {
        kmpIapInstance.getTransactionJwsIOS(certifiedId).isNullOrEmpty() ==
            (kmpIapInstance.latestTransactionIOS(certifiedId) == null)
    },
    StoreApiCheck("getAllTransactionsIOS") {
        kmpIapInstance.getAllTransactionsIOS().all { it.productId.isNotEmpty() }
    },
    StoreApiCheck("getPendingTransactionsIOS") {
        kmpIapInstance.getPendingTransactionsIOS().all { it.productId.isNotEmpty() }
    },
    StoreApiCheck("subscriptionStatusIOS") {
        kmpIapInstance.subscriptionStatusIOS(subscriptionId).all { it.state.isNotEmpty() }
    },
    StoreApiCheck("isEligibleForIntroOfferIOS") {
        val request = ProductRequest(SubscriptionProductIds, ProductQueryType.Subs)
        val items = (kmpIapInstance.fetchProducts(request) as? FetchProductsResultSubscriptions)?.value.orEmpty()
        val groupId = items.filterIsInstance<ProductSubscriptionIOS>()
            .firstNotNullOfOrNull { it.subscriptionGroupIdIOS }
        groupId?.let { kmpIapInstance.isEligibleForIntroOfferIOS(it) } != null
    },
    StoreApiCheck("getReceiptDataIOS") { kmpIapInstance.getReceiptDataIOS() != "" },
    // Null unless the app was opened from a promoted product.
    StoreApiCheck("getPromotedProductIOS") { kmpIapInstance.getPromotedProductIOS()?.id != "" },
    StoreApiCheck("canPresentExternalPurchaseNoticeIOS") {
        kmpIapInstance.canPresentExternalPurchaseNoticeIOS()
        true
    },
    StoreApiCheck("isEligibleForExternalPurchaseCustomLinkIOS") {
        kmpIapInstance.isEligibleForExternalPurchaseCustomLinkIOS()
        true
    },
)

private suspend fun StoreApiCheck.result() = StoreApiResult(
    name,
    try {
        if (run()) null else "unexpected result"
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        e.message ?: e.toString()
    }
)

/** Calls every store API that needs no purchase, sign-in, or store screen. */
@Composable
internal fun StoreApiCheckSection() {
    val scope = rememberCoroutineScope()
    var running by remember { mutableStateOf(false) }
    var results by remember { mutableStateOf<List<StoreApiResult>>(emptyList()) }

    fun runChecks() = scope.launch {
        running = true
        val platformChecks = if (getCurrentPlatform() == IapPlatform.Ios) iosChecks else androidChecks
        results = (sharedChecks + platformChecks).map { it.result() }
        running = false
    }

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Button(onClick = { runChecks() }, enabled = !running, modifier = Modifier.fillMaxWidth()) {
            Text(if (running) "Checking..." else "Check Store APIs")
        }
        if (results.isNotEmpty() && !running) {
            val failed = results.count { it.error != null }
            Text(
                "API check: ${results.size - failed} passed, $failed failed",
                fontWeight = FontWeight.SemiBold,
                color = AppColors.OnSurface
            )
        }
        results.forEach { (name, error) ->
            Text(
                if (error == null) "✅ $name" else "❌ $name: $error",
                fontSize = 12.sp,
                color = AppColors.Secondary
            )
        }
    }
}
