package dev.hyo.openiap.conformance

import android.app.Activity
import dev.hyo.openiap.ErrorCode
import dev.hyo.openiap.IapStore
import dev.hyo.openiap.OpenIapProtocol
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.PurchaseAndroid
import dev.hyo.openiap.PurchaseState
import dev.hyo.openiap.utils.redeemOfferCode
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.Rule

// Selection words, the unknown discriminator, Play's Commerce key, and the stores of other platforms.
private val reservedStoreIds = setOf("auto", "none", "unknown", "google", "apple", "microsoft", "stripe", "paddle", "ios", "android", "windows", "web")

/**
 * Behavioral conformance expectations for every Android store, declared once
 * and compiled into each store's test source set.
 *
 * Adding a store means adding a [StoreConformanceAdapter], not another copy of
 * these tests.
 */
abstract class StoreConformanceSuite {

    protected abstract val adapter: StoreConformanceAdapter
    /** Provider under test; suites that omit a capability supply theirs to verify the no-op. */
    protected open val provider: OpenIapProtocol? = null
    protected open val redemptionActivity: Activity? = null
    internal val reportAdapter get() = adapter
    open val reportScope: String get() = "android-mapping"
    open val requiredReportBehaviors: Set<String> get() = ConformanceBehaviors.ANDROID_MAPPING_BEHAVIORS
    @get:Rule val conformanceReport = ConformanceReports.watcher(this)

    // --- Spec binding ------------------------------------------------------

    /**
     * Behavior ids from packages/conformance this suite demonstrates. Asserted
     * against the generated [ConformanceBehaviors] so a renamed or retired id
     * fails here instead of silently losing coverage.
     */
    private val coveredBehaviors = listOf(
        ConformanceBehaviors.SUBSCRIPTIONS_ACTIVE_SUBSCRIPTION_IS_REPORTED_ACTIVE,
        ConformanceBehaviors.SUBSCRIPTIONS_PENDING_SUBSCRIPTION_IS_NOT_ACTIVE,
        ConformanceBehaviors.SUBSCRIPTIONS_UNKNOWN_STATE_SUBSCRIPTION_IS_NOT_ACTIVE,
        ConformanceBehaviors.SUBSCRIPTIONS_GROUPS_KEEP_INDEPENDENT_IDENTIFIERS,
        ConformanceBehaviors.ERRORS_STORE_CODES_NORMALIZE_TO_SPEC_ERROR_CODES,
        ConformanceBehaviors.ERRORS_UNRECOGNIZED_STORE_CODE_NORMALIZES_TO_UNKNOWN,
        ConformanceBehaviors.IDENTIFIERS_PURCHASE_CARRIES_A_CONCRETE_STORE,
        ConformanceBehaviors.CAPABILITIES_DECLARED_CAPABILITIES_MATCH_THE_MATRIX,
    )

    private val unsupportedStoreBehaviors = listOf(
        ConformanceBehaviors.CAPABILITIES_UNSUPPORTED_OPERATIONS_DEGRADE_PREDICTABLY,
    )

    @Test
    fun `suite declares the spec behaviors it covers`() {
        val declarations = coveredBehaviors + unsupportedStoreBehaviors
        assertEquals(9, declarations.size)
        assertEquals(declarations.size, declarations.toSet().size)
        for (id in declarations) {
            assertTrue("behavior id must be non-blank", id.isNotBlank())
            assertTrue("behavior id must be namespaced: $id", id.contains('.'))
        }
    }

    // --- Entitlement integrity (assertions with financial consequence) ----

    @Test
    @ConformanceBehavior(ConformanceBehaviors.SUBSCRIPTIONS_ACTIVE_SUBSCRIPTION_IS_REPORTED_ACTIVE)
    fun `purchased subscription is an active entitlement`() {
        val active = adapter.toActiveSubscription(
            purchase("dev.hyo.martie.premium.monthly", "token-premium", PurchaseState.Purchased),
        )

        assertTrue(
            "${adapter.store}: a Purchased subscription must be an active entitlement",
            active.isActive,
        )
    }

    // Unconditional: producing a Pending state is a capability, but what
    // Pending means is not negotiable.
    @Test
    @ConformanceBehavior(ConformanceBehaviors.SUBSCRIPTIONS_PENDING_SUBSCRIPTION_IS_NOT_ACTIVE)
    fun `pending subscription is not an active entitlement`() {
        val pending = adapter.toActiveSubscription(
            purchase("dev.hyo.martie.premium.monthly", "token-pending", PurchaseState.Pending),
        )

        assertFalse(
            "${adapter.store}: a Pending purchase is unpaid and must not be an active entitlement",
            pending.isActive,
        )
    }

    @Test
    @ConformanceBehavior(ConformanceBehaviors.SUBSCRIPTIONS_UNKNOWN_STATE_SUBSCRIPTION_IS_NOT_ACTIVE)
    fun `unknown-state subscription is not an active entitlement`() {
        val unknown = adapter.toActiveSubscription(
            purchase("dev.hyo.martie.premium.monthly", "token-unknown", PurchaseState.Unknown),
        )

        assertFalse(
            "${adapter.store}: an Unknown-state purchase must not be an active entitlement",
            unknown.isActive,
        )
    }

    // --- Identifier normalization ----------------------------------------

    @Test
    @ConformanceBehavior(ConformanceBehaviors.SUBSCRIPTIONS_GROUPS_KEEP_INDEPENDENT_IDENTIFIERS)
    fun `active subscriptions keep independent product ids for multiple groups`() {
        val premium = adapter.toActiveSubscription(
            purchase("dev.hyo.martie.premium.monthly", "token-premium"),
        )
        val pro = adapter.toActiveSubscription(
            purchase("dev.hyo.martie.pro.monthly", "token-pro"),
        )

        assertEquals("dev.hyo.martie.premium.monthly", premium.productId)
        assertEquals("dev.hyo.martie.premium.monthly", premium.currentPlanId)
        assertEquals("token-premium", premium.purchaseToken)
        assertEquals("dev.hyo.martie.pro.monthly", pro.productId)
        assertEquals("dev.hyo.martie.pro.monthly", pro.currentPlanId)
        assertEquals("token-pro", pro.purchaseToken)
    }

    @Test
    @ConformanceBehavior(ConformanceBehaviors.SUBSCRIPTIONS_GROUPS_KEEP_INDEPENDENT_IDENTIFIERS)
    fun `active subscription carries the purchase token on both token fields`() {
        val active = adapter.toActiveSubscription(
            purchase("dev.hyo.martie.premium.monthly", "token-premium"),
        )

        assertEquals("token-premium", active.purchaseToken)
        assertEquals("token-premium", active.purchaseTokenAndroid)
    }

    // --- Normalized error codes -------------------------------------------
    // Adapters bind these assertions to their store-native production mapper.

    @Test
    @ConformanceBehavior(ConformanceBehaviors.ERRORS_STORE_CODES_NORMALIZE_TO_SPEC_ERROR_CODES)
    fun `store response codes normalize to the specified error codes`() {
        assertTrue("adapter must exercise its native error mapper", adapter.normativeErrorCases.isNotEmpty())
        for (errorCase in adapter.normativeErrorCases) {
            assertEquals(
                "${adapter.store}: ${errorCase.nativeCode} must normalize to ${errorCase.expected.rawValue}",
                errorCase.expected.rawValue,
                errorCase.actual.code,
            )
        }
    }

    @Test
    @ConformanceBehavior(ConformanceBehaviors.ERRORS_UNRECOGNIZED_STORE_CODE_NORMALIZES_TO_UNKNOWN)
    fun `unrecognized store response codes normalize to Unknown`() {
        assertEquals(
            "${adapter.store}: an unrecognized response code must normalize to Unknown",
            ErrorCode.Unknown.rawValue,
            adapter.unrecognizedError.code,
        )
    }

    @Test
    @ConformanceBehavior(ConformanceBehaviors.CAPABILITIES_UNSUPPORTED_OPERATIONS_DEGRADE_PREDICTABLY)
    fun `unsupported offer code redemption returns its documented no-op`() = runBlocking {
        // A store that declares redemption drives the real flow elsewhere.
        if (StoreCapability.OfferCodeRedemption in adapter.capabilities) return@runBlocking
        val provider = requireNotNull(provider) {
            "${adapter.storeId} omits offerCodeRedemption but supplies no provider to verify the no-op"
        }
        val activity = requireNotNull(redemptionActivity) {
            "${adapter.storeId} omits offerCodeRedemption but supplies no activity to verify the no-op"
        }
        try {
            assertFalse(
                "${adapter.storeId} must not open native redemption when undeclared",
                provider.openRedeemOfferCode(activity),
            )
        } catch (_: OpenIapError.FeatureNotSupported) {
            // Unsupported providers may reject instead of returning false.
        }
        try {
            assertNull(
                "${adapter.storeId} must return null when redemption is undeclared",
                redeemOfferCode(provider, activity),
            )
        } catch (_: OpenIapError.FeatureNotSupported) {
            // Unsupported providers may reject instead of returning null.
        }
    }

    // --- Capabilities ------------------------------------------------------

    /**
     * An adapter that declares capabilities its store does not have would let
     * capability-gated checks silently pass. The matrix is the authority.
     */
    @Test
    @ConformanceBehavior(ConformanceBehaviors.CAPABILITIES_DECLARED_CAPABILITIES_MATCH_THE_MATRIX)
    fun `declared capabilities match the specification matrix`() {
        val expectations = mapOf(
            StoreCapability.PendingPurchases to "pendingPurchases",
            StoreCapability.SubscriptionBillingIssue to "subscriptionBillingIssue",
            StoreCapability.OfferCodeRedemption to "offerCodeRedemption",
        )

        for ((capability, behavior) in expectations) {
            if (adapter.store == IapStore.Unknown) continue
            val level = ConformanceBehaviors.CAPABILITY_MATRIX[behavior]
                ?.get(adapter.store.name)
                ?: error("capability matrix has no $behavior entry for ${adapter.store}")

            val declared = capability in adapter.capabilities
            assertEquals(
                "${adapter.store}: $behavior is \"$level\" in the matrix but declared=$declared",
                level != "unsupported",
                declared,
            )
        }
    }

    // --- Store discriminator ---------------------------------------------

    @Test
    @ConformanceBehavior(ConformanceBehaviors.IDENTIFIERS_PURCHASE_CARRIES_A_CONCRETE_STORE)
    fun `adapter declares a concrete store discriminator`() {
        val official = mapOf(IapStore.Google to "play", IapStore.Horizon to "horizon", IapStore.Amazon to "amazon")
        assertTrue("storeId must be a stable Android provider id", adapter.storeId.matches(Regex("[a-z][a-z0-9_]*")))
        if (adapter.store == IapStore.Unknown) {
            assertTrue("community providers cannot reuse official ids", adapter.storeId !in official.values && adapter.storeId !in reservedStoreIds)
        } else {
            assertEquals(official[adapter.store], adapter.storeId)
        }
    }

    // --- Fixtures ---------------------------------------------------------

    private fun purchase(
        productId: String,
        token: String,
        state: PurchaseState = PurchaseState.Purchased,
    ): PurchaseAndroid = PurchaseAndroid(
        autoRenewingAndroid = true,
        currentPlanId = productId,
        dataAndroid = "{}",
        id = token,
        ids = listOf(productId),
        isAcknowledgedAndroid = true,
        isAutoRenewing = true,
        packageNameAndroid = "dev.hyo.martie",
        productId = productId,
        purchaseState = state,
        purchaseToken = token,
        quantity = 1,
        signatureAndroid = null,
        store = adapter.store,
        storeId = adapter.storeId,
        transactionDate = 1_700_000_000_000.0,
        transactionId = token,
    )

}
