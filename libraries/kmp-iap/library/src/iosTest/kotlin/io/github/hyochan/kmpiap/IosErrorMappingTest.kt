package io.github.hyochan.kmpiap

import io.github.hyochan.kmpiap.openiap.ErrorCode
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import platform.Foundation.NSError
import platform.Foundation.NSNull

class IosErrorMappingTest {
    @Test
    fun testPurchaseErrorEventKeepsEveryField() {
        val error = purchaseErrorFromNative(
            mapOf(
                "code" to "query-product",
                "message" to "Query failed",
                "productId" to "premium_monthly",
                "productIds" to listOf("premium_monthly", "premium_yearly"),
                "productType" to "subs",
                "isEmptyProductList" to true,
                "responseCode" to 7,
                "debugMessage" to "StoreKit said no",
            )
        )

        assertEquals(ErrorCode.QueryProduct, error.code)
        assertEquals("Query failed", error.message)
        assertEquals("premium_monthly", error.productId)
        assertEquals(listOf("premium_monthly", "premium_yearly"), error.productIds)
        assertEquals("subs", error.productType)
        assertEquals(true, error.isEmptyProductList)
        assertEquals(7, error.responseCode)
        assertEquals("StoreKit said no", error.debugMessage)
    }

    @Test
    fun testPurchaseErrorEventWithUnknownCode() {
        assertEquals(ErrorCode.Unknown, purchaseErrorFromNative(mapOf("code" to "not-a-code")).code)
    }

    @Test
    fun testNSErrorUserInfoMapsToPurchaseException() {
        val error = NSError.errorWithDomain(
            domain = "OpenIAP",
            code = -1,
            userInfo = mapOf(
                "code" to "user-cancelled",
                "message" to "Request Canceled",
                "productId" to "premium_monthly",
                "debugMessage" to "StoreKit cancellation"
            )
        )

        val exception = error.toPurchaseException()

        assertEquals(ErrorCode.UserCancelled, exception.error.code)
        assertEquals("Request Canceled", exception.error.message)
        assertEquals("premium_monthly", exception.error.productId)
        assertEquals("StoreKit cancellation", exception.error.debugMessage)
    }

    @Test
    fun testNSErrorCodeFallback() {
        val error = NSError.errorWithDomain(
            domain = "OpenIAP",
            code = -1,
            userInfo = mapOf("message" to "Native failure")
        )

        val exception = error.toPurchaseException(ErrorCode.ServiceError)

        assertEquals(ErrorCode.ServiceError, exception.error.code)
        assertEquals("Native failure", exception.error.message)
    }

    @Test
    fun testNSErrorUserInfoIgnoresNSNullValues() {
        val error = NSError.errorWithDomain(
            domain = "OpenIAP",
            code = -1,
            userInfo = mapOf(
                "code" to "user-cancelled",
                "message" to "Request Canceled",
                "debugMessage" to NSNull()
            )
        )

        val exception = error.toPurchaseException()

        assertEquals(ErrorCode.UserCancelled, exception.error.code)
        assertEquals("Request Canceled", exception.error.message)
        assertNull(exception.error.debugMessage)
    }

    @Test
    fun testVerificationRetainsUnsupportedProviderCode() {
        val error = NSError.errorWithDomain(
            domain = "OpenIAP",
            code = -1,
            userInfo = mapOf(
                "code" to "feature-not-supported",
                "message" to "Use the vendor backend",
                "debugMessage" to "Provider does not offer managed verification"
            )
        )
        val exception = error.toPurchaseException(ErrorCode.PurchaseVerificationFailed)
        assertEquals(ErrorCode.FeatureNotSupported, exception.error.code)
        assertEquals("Use the vendor backend", exception.error.message)
        assertEquals("Provider does not offer managed verification", exception.error.debugMessage)
    }

    @Test
    fun testMissingStorefrontDoesNotInventCountry() {
        val exception = assertFailsWith<PurchaseException> {
            requireStorefront(null)
        }

        assertEquals(ErrorCode.Unknown, exception.error.code)
        assertEquals("App Store storefront is unavailable", exception.error.message)
    }
}
