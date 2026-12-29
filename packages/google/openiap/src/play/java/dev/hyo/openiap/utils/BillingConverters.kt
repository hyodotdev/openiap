package dev.hyo.openiap.utils

import dev.hyo.openiap.ActiveSubscription
import dev.hyo.openiap.DiscountOffer
import dev.hyo.openiap.DiscountOfferType
import dev.hyo.openiap.IapPlatform
import dev.hyo.openiap.IapStore
import dev.hyo.openiap.InstallmentPlanDetailsAndroid
import dev.hyo.openiap.LimitedQuantityInfoAndroid
import dev.hyo.openiap.PaymentMode
import dev.hyo.openiap.PendingPurchaseUpdateAndroid
import dev.hyo.openiap.PricingPhaseAndroid
import dev.hyo.openiap.PricingPhasesAndroid
import dev.hyo.openiap.Product
import dev.hyo.openiap.ProductAndroid
import dev.hyo.openiap.PreorderDetailsAndroid
import dev.hyo.openiap.ProductStatusAndroid
import dev.hyo.openiap.ProductSubscriptionAndroid
import dev.hyo.openiap.ProductType
import dev.hyo.openiap.Purchase
import dev.hyo.openiap.PurchaseAndroid
import dev.hyo.openiap.PurchaseInput
import dev.hyo.openiap.PurchaseState
import dev.hyo.openiap.RentalDetailsAndroid
import dev.hyo.openiap.SubscriptionOffer
import dev.hyo.openiap.SubscriptionPeriod
import dev.hyo.openiap.SubscriptionPeriodUnit
import dev.hyo.openiap.ValidTimeWindowAndroid
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.UnfetchedProduct
import com.android.billingclient.api.Purchase as BillingPurchase

private val isoBillingPeriod = Regex("""^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$""")

/**
 * Reads an ISO 8601 duration such as `P1M`. Play writes a 90-day trial as `P12W6D`, which becomes 90 days;
 * a mix without an exact unit, such as `P1M3D`, is null.
 */
internal fun String.toSubscriptionPeriod(): SubscriptionPeriod? {
    val groups = isoBillingPeriod.matchEntire(this)?.groupValues ?: return null
    val (years, months, weeks, days) = groups.drop(1).map { if (it.isEmpty()) 0 else it.toIntOrNull() ?: return null }
    val (unit, value) = when {
        months + weeks + days == 0 -> SubscriptionPeriodUnit.Year to years
        weeks + days == 0 -> SubscriptionPeriodUnit.Month to years * 12 + months
        years + months > 0 -> return null
        days == 0 -> SubscriptionPeriodUnit.Week to weeks
        else -> SubscriptionPeriodUnit.Day to weeks * 7 + days
    }
    return if (value > 0) SubscriptionPeriod(unit, value) else null
}

internal object BillingConverters {
    internal fun productStatusFromUnfetchedStatus(statusCode: Int): ProductStatusAndroid =
        when (statusCode) {
            UnfetchedProduct.StatusCode.PRODUCT_NOT_FOUND -> ProductStatusAndroid.NotFound
            UnfetchedProduct.StatusCode.NO_ELIGIBLE_OFFER -> ProductStatusAndroid.NoOffersAvailable
            else -> ProductStatusAndroid.Unknown
        }

    internal fun unavailableInAppProduct(
        productId: String,
        status: ProductStatusAndroid,
    ): ProductAndroid = ProductAndroid(
        currency = "",
        description = "",
        displayName = null,
        displayPrice = "",
        id = productId,
        nameAndroid = "",
        platform = IapPlatform.Android,
        price = null,
        productStatusAndroid = status,
        title = "",
        type = ProductType.InApp,
    )

    internal fun unavailableSubscriptionProduct(
        productId: String,
        status: ProductStatusAndroid,
    ): ProductSubscriptionAndroid = ProductSubscriptionAndroid(
        currency = "",
        description = "",
        displayName = null,
        displayPrice = "",
        id = productId,
        nameAndroid = "",
        platform = IapPlatform.Android,
        price = null,
        productStatusAndroid = status,
        subscriptionOffers = emptyList(),
        title = "",
        type = ProductType.Subs,
    )

    /**
     * Converts a ProductDetails.OneTimePurchaseOfferDetails to standardized DiscountOffer.
     * This is the new cross-platform type for one-time product discounts.
     */
    private fun ProductDetails.OneTimePurchaseOfferDetails.toDiscountOffer(): DiscountOffer {
        val discountInfo = discountDisplayInfo

        return DiscountOffer(
            id = runCatching { offerId }.getOrNull(),
            displayPrice = formattedPrice,
            price = priceAmountMicros.toDouble() / 1_000_000.0,
            currency = priceCurrencyCode,
            type = DiscountOfferType.OneTime,
            offerTokenAndroid = offerToken,
            offerTagsAndroid = runCatching { offerTags.orEmpty() }.getOrElse { emptyList() },
            fullPriceMicrosAndroid = runCatching { fullPriceMicros?.toString() }.getOrNull(),
            percentageDiscountAndroid = runCatching { discountInfo?.percentageDiscount }.getOrNull(),
            discountAmountMicrosAndroid = runCatching { discountInfo?.discountAmount?.discountAmountMicros?.toString() }.getOrNull(),
            formattedDiscountAmountAndroid = runCatching { discountInfo?.discountAmount?.formattedDiscountAmount }.getOrNull(),
            validTimeWindowAndroid = validTimeWindow?.let { window ->
                ValidTimeWindowAndroid(
                    startTimeMillis = window.startTimeMillis.toString(),
                    endTimeMillis = window.endTimeMillis.toString()
                )
            },
            limitedQuantityInfoAndroid = limitedQuantityInfo?.let { info ->
                LimitedQuantityInfoAndroid(
                    maximumQuantity = info.maximumQuantity,
                    remainingQuantity = info.remainingQuantity
                )
            },
            preorderDetailsAndroid = runCatching { preorderDetails }.getOrNull()?.let { details ->
                PreorderDetailsAndroid(
                    preorderPresaleEndTimeMillis = details.preorderPresaleEndTimeMillis.toString(),
                    preorderReleaseTimeMillis = details.preorderReleaseTimeMillis.toString()
                )
            },
            rentalDetailsAndroid = runCatching { rentalDetails }.getOrNull()?.let { details ->
                RentalDetailsAndroid(
                    rentalPeriod = details.rentalPeriod,
                    rentalExpirationPeriod = runCatching { details.rentalExpirationPeriod }.getOrNull()
                )
            },
            purchaseOptionIdAndroid = runCatching { purchaseOptionId }.getOrNull()
        )
    }

    /**
     * Finds the base/recurring pricing phase from subscription offers.
     * recurrenceMode: 1 = INFINITE_RECURRING (base price), 2 = FINITE_RECURRING, 3 = NON_RECURRING (trial/intro)
     *
     * For subscriptions with free trials, the first phase is often the trial (recurrenceMode=3, price=0).
     * This function finds the actual recurring price phase (recurrenceMode=1).
     */
    private fun findBasePricingPhase(offers: List<ProductDetails.SubscriptionOfferDetails>): ProductDetails.PricingPhase? {
        for (offer in offers) {
            val phases = offer.pricingPhases.pricingPhaseList
            // Find the INFINITE_RECURRING phase (base price)
            val basePhase = phases.find { it.recurrenceMode == 1 }
            if (basePhase != null) return basePhase
        }
        // Fallback: return the last phase of the first offer (usually the recurring phase)
        return offers.firstOrNull()?.pricingPhases?.pricingPhaseList?.lastOrNull()
    }

    /**
     * Determines PaymentMode from recurrenceMode and price.
     * recurrenceMode: 1 = INFINITE_RECURRING, 2 = FINITE_RECURRING, 3 = NON_RECURRING
     */
    private fun determinePaymentMode(recurrenceMode: Int, priceAmountMicros: Long): PaymentMode {
        return when {
            priceAmountMicros == 0L -> PaymentMode.FreeTrial
            recurrenceMode == 3 -> PaymentMode.PayUpFront
            recurrenceMode == 2 -> PaymentMode.PayAsYouGo
            recurrenceMode == 1 -> PaymentMode.PayAsYouGo
            else -> PaymentMode.Unknown
        }
    }

    /**
     * Converts a ProductDetails.SubscriptionOfferDetails to standardized SubscriptionOffer.
     * This is the new cross-platform type for subscription offers.
     */
    private fun ProductDetails.SubscriptionOfferDetails.toSubscriptionOffer(): SubscriptionOffer {
        val firstPhase = pricingPhases.pricingPhaseList.firstOrNull()
        val displayPrice = firstPhase?.formattedPrice.orEmpty()
        val currency = firstPhase?.priceCurrencyCode.orEmpty()
        val price = firstPhase?.priceAmountMicros?.toDouble()?.div(1_000_000.0) ?: 0.0

        val period = firstPhase?.billingPeriod?.toSubscriptionPeriod()
        val paymentMode = firstPhase?.let {
            determinePaymentMode(it.recurrenceMode, it.priceAmountMicros)
        }

        val offerType = when {
            offerId == null && firstPhase?.priceAmountMicros == 0L -> DiscountOfferType.Introductory
            offerId != null -> DiscountOfferType.Promotional
            else -> DiscountOfferType.Introductory
        }

        // Extract installment plan details if available (Billing Library 7.0+)
        val installmentDetails = runCatching { installmentPlanDetails }.getOrNull()?.let { details ->
            InstallmentPlanDetailsAndroid(
                commitmentPaymentsCount = details.installmentPlanCommitmentPaymentsCount,
                subsequentCommitmentPaymentsCount = details.subsequentInstallmentPlanCommitmentPaymentsCount
            )
        }

        return SubscriptionOffer(
            id = offerId ?: basePlanId,
            displayPrice = displayPrice,
            price = price,
            currency = currency,
            type = offerType,
            period = period,
            periodCount = firstPhase?.billingCycleCount,
            paymentMode = paymentMode,
            basePlanIdAndroid = basePlanId,
            offerTokenAndroid = offerToken,
            offerTagsAndroid = offerTags,
            pricingPhasesAndroid = PricingPhasesAndroid(
                pricingPhaseList = pricingPhases.pricingPhaseList.map { phase ->
                    PricingPhaseAndroid(
                        billingCycleCount = phase.billingCycleCount,
                        billingPeriod = phase.billingPeriod,
                        formattedPrice = phase.formattedPrice,
                        priceAmountMicros = phase.priceAmountMicros.toString(),
                        priceCurrencyCode = phase.priceCurrencyCode,
                        recurrenceMode = phase.recurrenceMode
                    )
                }
            ),
            installmentPlanDetailsAndroid = installmentDetails
        )
    }

    fun ProductDetails.toInAppProduct(): ProductAndroid {
        // Get all offers using getOneTimePurchaseOfferDetailsList() for discount support
        val allOffers = runCatching { oneTimePurchaseOfferDetailsList }.getOrNull().orEmpty()

        // Fall back to legacy oneTimePurchaseOfferDetails if list is empty
        val offer = oneTimePurchaseOfferDetails
        val displayPrice = offer?.formattedPrice.orEmpty()
        val currency = offer?.priceCurrencyCode.orEmpty()
        val priceAmountMicros = offer?.priceAmountMicros ?: 0L

        // Convert to standardized DiscountOffer (new cross-platform type)
        val discountOffers = if (allOffers.isNotEmpty()) {
            allOffers.map { it.toDiscountOffer() }
        } else {
            offer?.let { listOf(it.toDiscountOffer()) }
        }

        return ProductAndroid(
            currency = currency,
            debugDescription = description,
            description = description,
            discountOffers = discountOffers,
            displayName = name,
            displayPrice = displayPrice,
            id = productId,
            nameAndroid = name,
            platform = IapPlatform.Android,
            price = priceAmountMicros.toDouble() / 1_000_000.0,
            productStatusAndroid = ProductStatusAndroid.Ok,
            subscriptionOffers = null,
            title = title,
            type = ProductType.InApp
        )
    }

    fun ProductDetails.toSubscriptionProduct(): ProductSubscriptionAndroid {
        val offers = subscriptionOfferDetails.orEmpty()
        // Use base/recurring price phase instead of first phase (which may be free trial)
        val basePhase = findBasePricingPhase(offers)
        val displayPrice = basePhase?.formattedPrice.orEmpty()
        val currency = basePhase?.priceCurrencyCode.orEmpty()

        // Convert to standardized SubscriptionOffer (new cross-platform type)
        val subscriptionOffers = offers.map { it.toSubscriptionOffer() }

        return ProductSubscriptionAndroid(
            currency = currency,
            debugDescription = description,
            description = description,
            displayName = name,
            displayPrice = displayPrice,
            id = productId,
            nameAndroid = name,
            platform = IapPlatform.Android,
            price = basePhase?.priceAmountMicros?.toDouble()?.div(1_000_000.0),
            productStatusAndroid = ProductStatusAndroid.Ok,
            subscriptionOffers = subscriptionOffers,
            title = title,
            type = ProductType.Subs
        )
    }

    fun BillingPurchase.toPurchase(productType: String, basePlanId: String? = null): PurchaseAndroid {
        val state = PurchaseState.fromBillingState(purchaseState)

        // Check if subscription is suspended (available in Billing Library 8.1.0+)
        // Suspended subscriptions should NOT grant entitlements - direct users to subscription center
        val isSuspended = if (productType == BillingClient.ProductType.SUBS) {
            runCatching {
                // Use reflection to maintain backward compatibility
                val method = this::class.java.getMethod("isSuspended")
                method.invoke(this) as? Boolean
            }.getOrNull()
        } else {
            null
        }

        // Extract pending purchase update for subscription upgrades/downgrades (Billing Library 7.0+)
        val pendingUpdate = runCatching { pendingPurchaseUpdate }.getOrNull()?.let { update ->
            PendingPurchaseUpdateAndroid(
                products = update.products,
                purchaseToken = update.purchaseToken
            )
        }

        return PurchaseAndroid(
            autoRenewingAndroid = isAutoRenewing,
            currentPlanId = basePlanId,
            dataAndroid = originalJson,
            developerPayloadAndroid = developerPayload,
            id = orderId ?: purchaseToken,
            ids = products,
            isAcknowledgedAndroid = isAcknowledged,
            isAutoRenewing = isAutoRenewing,
            isSuspendedAndroid = isSuspended,
            pendingPurchaseUpdateAndroid = pendingUpdate,
            obfuscatedAccountIdAndroid = accountIdentifiers?.obfuscatedAccountId,
            obfuscatedProfileIdAndroid = accountIdentifiers?.obfuscatedProfileId,
            packageNameAndroid = packageName,
            productId = products.firstOrNull().orEmpty(),
            purchaseState = state,
            purchaseToken = purchaseToken,
            quantity = quantity,
            signatureAndroid = signature,
            store = IapStore.Google,
            storeId = "play",
            transactionDate = purchaseTime.toDouble(),
            transactionId = orderId,
            // Amazon-flavor-only fields; Google Play purchases never carry them.
            userIdAmazon = null,
            userMarketplaceAmazon = null
        )
    }

}

fun PurchaseState.Companion.fromBillingState(state: Int): PurchaseState = when (state) {
    BillingPurchase.PurchaseState.PURCHASED -> PurchaseState.Purchased
    BillingPurchase.PurchaseState.PENDING -> PurchaseState.Pending
    BillingPurchase.PurchaseState.UNSPECIFIED_STATE -> PurchaseState.Unknown
    else -> PurchaseState.Unknown
}

fun PurchaseAndroid.toActiveSubscription(): ActiveSubscription = ActiveSubscription(
    autoRenewingAndroid = autoRenewingAndroid,
    basePlanIdAndroid = currentPlanId,
    currentPlanId = currentPlanId,
    isActive = purchaseState == PurchaseState.Purchased,
    productId = productId,
    purchaseToken = purchaseToken,
    purchaseTokenAndroid = purchaseToken,
    transactionDate = transactionDate,
    transactionId = id
)

// toProduct() and toPurchaseInput() moved to main/utils/ProductExtensions.kt to be shared across flavors
