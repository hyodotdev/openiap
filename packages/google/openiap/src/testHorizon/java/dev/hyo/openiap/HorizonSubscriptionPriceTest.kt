package dev.hyo.openiap

import com.meta.horizon.billingclient.api.ProductDetails
import dev.hyo.openiap.utils.HorizonBillingConverters.toSubscriptionProduct
import org.junit.Assert.assertEquals
import org.junit.Test

class HorizonSubscriptionPriceTest {
    private val trial = ProductDetails.PricingPhase(1, "P1W", "$0.00", 0L, "USD", 2)
    private val recurring = ProductDetails.PricingPhase(0, "P1M", "$9.99", 9_990_000L, "USD", 1)

    @Test
    fun `a trial does not replace the recurring price`() {
        val product = subscription(trial, recurring).toSubscriptionProduct()

        assertEquals("$9.99", product.displayPrice)
        assertEquals(9.99, product.price!!, 0.0001)
        // The offer itself still describes the trial.
        assertEquals(PaymentMode.FreeTrial, product.subscriptionOffers?.single()?.paymentMode)
    }

    private fun subscription(vararg phases: ProductDetails.PricingPhase) = ProductDetails(
        "premium", "Premium", "Premium", "", "subs", null,
        listOf(
            ProductDetails.SubscriptionOfferDetails(
                "monthly", ProductDetails.InstallmentPlanDetails(0, 0), "trial", emptyList(), "token", ProductDetails.PricingPhases(phases.toList()),
            ),
        ),
    )
}
