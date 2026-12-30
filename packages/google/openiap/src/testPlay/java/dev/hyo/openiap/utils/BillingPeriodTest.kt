package dev.hyo.openiap.utils

import dev.hyo.openiap.SubscriptionPeriod
import dev.hyo.openiap.SubscriptionPeriodUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BillingPeriodTest {
    @Test
    fun `iso billing periods parse into subscription periods`() {
        fun period(unit: SubscriptionPeriodUnit, value: Int) = SubscriptionPeriod(unit = unit, value = value)
        assertEquals(period(SubscriptionPeriodUnit.Day, 7), "P7D".toSubscriptionPeriod())
        assertEquals(period(SubscriptionPeriodUnit.Week, 2), "P2W".toSubscriptionPeriod())
        assertEquals(period(SubscriptionPeriodUnit.Month, 6), "P6M".toSubscriptionPeriod())
        assertEquals(period(SubscriptionPeriodUnit.Year, 1), "P1Y".toSubscriptionPeriod())
        // Play's form of a 90-day and a 30-day trial.
        assertEquals(period(SubscriptionPeriodUnit.Day, 90), "P12W6D".toSubscriptionPeriod())
        assertEquals(period(SubscriptionPeriodUnit.Day, 30), "P4W2D".toSubscriptionPeriod())
        assertEquals(period(SubscriptionPeriodUnit.Month, 18), "P1Y6M".toSubscriptionPeriod())
    }

    @Test
    fun `a billing period without an exact unit is null`() {
        listOf("", "P", "P0D", "P1X", "Monthly", "P1M3D", "P1Y1W", "P99999999999D").forEach {
            assertNull(it, it.toSubscriptionPeriod())
        }
    }
}
