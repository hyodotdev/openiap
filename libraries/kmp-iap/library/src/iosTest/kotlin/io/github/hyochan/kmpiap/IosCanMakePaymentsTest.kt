package io.github.hyochan.kmpiap

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

// Screen Time restrictions cannot be set on the simulator, so it always allows purchases.
@OptIn(ExperimentalCoroutinesApi::class)
class IosCanMakePaymentsTest {
    @Test
    fun `canMakePaymentsIOS answers before the store connects`() = runTest {
        assertTrue(InAppPurchaseIOS().canMakePaymentsIOS())
    }

    @Test
    @Suppress("DEPRECATION") // Pins the deprecated canMakePayments until kmp-iap 5.0.0 removes it.
    fun `the deprecated canMakePayments stays false before the store connects`() = runTest {
        Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
        try {
            assertFalse(InAppPurchaseIOS().canMakePayments())
        } finally {
            Dispatchers.resetMain()
        }
    }
}
