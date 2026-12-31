package dev.hyo.openiap

import com.google.gson.Gson
import dev.hyo.openiap.utils.verifyPurchaseWithGooglePlay
import dev.hyo.openiap.utils.verifyPurchaseWithHorizon
import dev.hyo.openiap.utils.verifyPurchaseWithIapkit
import dev.hyo.openiap.IapStore
import dev.hyo.openiap.IapkitPurchaseState
import dev.hyo.openiap.RequestVerifyPurchaseWithIapkitAmazonProps
import dev.hyo.openiap.RequestVerifyPurchaseWithIapkitAppleProps
import dev.hyo.openiap.RequestVerifyPurchaseWithIapkitGoogleProps
import dev.hyo.openiap.RequestVerifyPurchaseWithIapkitHorizonProps
import dev.hyo.openiap.RequestVerifyPurchaseWithIapkitProps
import dev.hyo.openiap.VerifyPurchaseGoogleOptions
import dev.hyo.openiap.VerifyPurchaseHorizonOptions
import dev.hyo.openiap.VerifyPurchaseProps
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertFalse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PurchaseVerificationValidatorTest {

    @Test
    fun `verifyPurchaseWithGooglePlay throws without google options`() = runTest {
        val props = VerifyPurchaseProps()

        try {
            verifyPurchaseWithGooglePlay(props, "TEST_TAG") { _ ->
                throw AssertionError("Connection should not be created when options are missing")
            }
            throw AssertionError("Expected IllegalArgumentException for missing google options")
        } catch (expected: IllegalArgumentException) {
            // Expected path
        }
    }

    @Test
    fun `verifyPurchaseWithGooglePlay works with new google field`() = runTest {
        val googleOptions = VerifyPurchaseGoogleOptions(
            accessToken = "token",
            isSub = true,
            packageName = "dev.hyo.app",
            purchaseToken = "purchaseToken",
            sku = "premium_monthly"
        )
        val props = VerifyPurchaseProps(google = googleOptions)
        val body = """
            {
              "autoRenewing": true,
              "betaProduct": false,
              "cancelDate": null,
              "cancelReason": null,
              "deferredDate": null,
              "deferredSku": null,
              "freeTrialEndDate": 1.0,
              "gracePeriodEndDate": 2.0,
              "parentProductId": "parent",
              "productId": "premium_monthly",
              "productType": "subs",
              "purchaseDate": 3.0,
              "quantity": 1,
              "receiptId": "rid-123",
              "renewalDate": 4.0,
              "term": "P1M",
              "termSku": "plan_monthly",
              "testTransaction": false
            }
        """.trimIndent()

        val result = verifyPurchaseWithGooglePlay(
            props,
            "TEST_TAG"
        ) { _ -> FakeHttpURLConnection(200, body) }

        assertEquals("premium_monthly", result.productId)
        assertEquals("plan_monthly", result.termSku)
        assertEquals(true, result.autoRenewing)
    }

    @Test
    fun `verifyPurchaseWithGooglePlay parses successful response`() = runTest {
        val googleOptions = VerifyPurchaseGoogleOptions(
            accessToken = "token",
            isSub = true,
            packageName = "dev.hyo.app",
            purchaseToken = "purchaseToken",
            sku = "premium_monthly"
        )
        val props = VerifyPurchaseProps(google = googleOptions)
        val body = """
            {
              "autoRenewing": true,
              "betaProduct": false,
              "cancelDate": null,
              "cancelReason": null,
              "deferredDate": null,
              "deferredSku": null,
              "expiryTimeMillis": "4102444800000",
              "freeTrialEndDate": 1.0,
              "gracePeriodEndDate": 2.0,
              "parentProductId": "parent",
              "productId": "premium_monthly",
              "productType": "subs",
              "purchaseDate": 3.0,
              "quantity": 1,
              "receiptId": "rid-123",
              "renewalDate": 4.0,
              "term": "P1M",
              "termSku": "plan_monthly",
              "testTransaction": false
            }
        """.trimIndent()

        val result = verifyPurchaseWithGooglePlay(
            props,
            "TEST_TAG"
        ) { _ -> FakeHttpURLConnection(200, body) }

        assertEquals("premium_monthly", result.productId)
        assertEquals("plan_monthly", result.termSku)
        assertEquals(true, result.autoRenewing)
        assertEquals(false, result.betaProduct)
        assertEquals(1, result.quantity)
        // Play sends no validity field, and gson would otherwise leave this false.
        assertTrue(result.isValid)
    }

    @Test
    fun `verifyPurchaseWithGooglePlay reports cancelled, pending, and expired purchases as invalid`() = runTest {
        suspend fun isValid(isSub: Boolean, body: String, playDateMillis: Long = 0): Boolean =
            verifyPurchaseWithGooglePlay(
                VerifyPurchaseProps(
                    google = VerifyPurchaseGoogleOptions(
                        accessToken = "token",
                        isSub = isSub,
                        packageName = "dev.hyo.app",
                        purchaseToken = "purchaseToken",
                        sku = "premium"
                    )
                ),
                "TEST_TAG"
            ) { _ -> FakeHttpURLConnection(200, body, playDateMillis) }.isValid

        assertTrue(isValid(isSub = false, body = """{"orderId":"GPA.1"}"""))
        assertFalse(isValid(isSub = false, body = """{"purchaseState":1}"""))
        assertFalse(isValid(isSub = false, body = """{"purchaseState":2}"""))
        assertFalse(isValid(isSub = true, body = """{"expiryTimeMillis":"1000"}"""))
        assertFalse(isValid(isSub = true, body = """{"autoRenewing":true}"""))
        // Play's Date header decides, not the device clock.
        assertTrue(isValid(isSub = true, body = """{"expiryTimeMillis":"2000"}""", playDateMillis = 1000))
        val future = System.currentTimeMillis() + 60_000
        assertFalse(
            isValid(isSub = true, body = """{"expiryTimeMillis":"$future"}""", playDateMillis = future + 1)
        )
        assertTrue(
            isValid(
                isSub = true,
                body = """{"expiryTimeMillis":"${System.currentTimeMillis() + 60_000}"}"""
            )
        )
    }

    @Test
    fun `verifyPurchaseWithGooglePlay maps Play purchase fields onto the result`() = runTest {
        suspend fun verify(isSub: Boolean, body: String) =
            verifyPurchaseWithGooglePlay(
                VerifyPurchaseProps(
                    google = VerifyPurchaseGoogleOptions(
                        accessToken = "token",
                        isSub = isSub,
                        packageName = "dev.hyo.app",
                        purchaseToken = "purchaseToken",
                        sku = "premium"
                    )
                ),
                "TEST_TAG"
            ) { _ -> FakeHttpURLConnection(200, body) }

        val product = verify(
            isSub = false,
            body = """{"purchaseState":0,"purchaseTimeMillis":"1700000000000","orderId":"GPA.1","purchaseType":0,"quantity":2}"""
        )
        assertEquals("premium", product.productId)
        assertEquals("inapp", product.productType)
        assertEquals(1700000000000.0, product.purchaseDate, 0.0)
        assertEquals("GPA.1", product.receiptId)
        assertEquals(2, product.quantity)
        assertTrue(product.testTransaction)

        val expiry = System.currentTimeMillis() + 60_000
        val subscription = verify(
            isSub = true,
            body = """{"startTimeMillis":"1700000000000","expiryTimeMillis":"$expiry","userCancellationTimeMillis":"1700000001000","cancelReason":0,"autoRenewing":false,"orderId":"GPA.2"}"""
        )
        assertEquals("subs", subscription.productType)
        assertEquals(1700000000000.0, subscription.purchaseDate, 0.0)
        assertEquals(expiry.toDouble(), subscription.renewalDate, 0.0)
        assertEquals(1700000001000.0, subscription.cancelDate)
        assertEquals("0", subscription.cancelReason)
        assertEquals(1, subscription.quantity)
        assertFalse(subscription.testTransaction)
    }

    @Test
    fun `verifyPurchaseWithGooglePlay defaults fields omitted by Play`() = runTest {
        val props = VerifyPurchaseProps(
            google = VerifyPurchaseGoogleOptions(
                accessToken = "token",
                isSub = false,
                packageName = "dev.hyo.app",
                purchaseToken = "purchaseToken",
                sku = "premium"
            )
        )

        val result = verifyPurchaseWithGooglePlay(
            props,
            "TEST_TAG"
        ) { _ -> FakeHttpURLConnection(200, """{"purchaseState":0}""") }

        assertTrue(result.isValid)
        assertEquals("", result.parentProductId)
        assertEquals("", result.receiptId)
        assertEquals(0.0, result.purchaseDate, 0.0)
    }

    @Test
    fun `verifyPurchaseWithGooglePlay wraps non-2xx as InvalidPurchaseVerification`() = runTest {
        val googleOptions = VerifyPurchaseGoogleOptions(
            accessToken = "token",
            isSub = false,
            packageName = "dev.hyo.app",
            purchaseToken = "purchaseToken",
            sku = "premium_monthly"
        )
        val props = VerifyPurchaseProps(google = googleOptions)

        try {
            verifyPurchaseWithGooglePlay(
                props,
                "TEST_TAG"
            ) { _ -> FakeHttpURLConnection(401, """{"error":"unauthorized"}""") }
            throw AssertionError("Expected InvalidPurchaseVerification for non-2xx response")
        } catch (error: OpenIapError.InvalidPurchaseVerification) {
            // InvalidPurchaseVerification is the expected exception
            assertTrue(true)
        }
    }

    @Test
    fun `verifyPurchaseWithHorizon maps success onto isValid`() = runTest {
        val props = VerifyPurchaseProps(
            horizon = VerifyPurchaseHorizonOptions(
                accessToken = "token",
                sku = "premium_monthly",
                userId = "user-1"
            )
        )

        val result = verifyPurchaseWithHorizon(
            props,
            "app-id",
            "TEST_TAG"
        ) { _ -> FakeHttpURLConnection(200, """{"success":true,"grant_time":1744148687}""") }

        assertTrue(result.isValid)
        // The schema documents grantTime in seconds; IAPKit's millisecond
        // conversion is internal to its own storage, not this field.
        assertEquals(1744148687.0, result.grantTime!!, 0.0)
    }

    @Test
    fun `verifyPurchaseWithHorizon reports an unsuccessful entitlement as invalid`() = runTest {
        val props = VerifyPurchaseProps(
            horizon = VerifyPurchaseHorizonOptions(
                accessToken = "token",
                sku = "premium_monthly",
                userId = "user-1"
            )
        )

        val result = verifyPurchaseWithHorizon(
            props,
            "app-id",
            "TEST_TAG"
        ) { _ -> FakeHttpURLConnection(200, """{"success":false}""") }

        assertEquals(false, result.isValid)
    }

    @Test
    fun `verifyPurchaseWithHorizon rejects an empty success body`() = runTest {
        val props = VerifyPurchaseProps(
            horizon = VerifyPurchaseHorizonOptions(accessToken = "token", sku = "premium_monthly", userId = "user-1")
        )

        val failure = runCatching {
            verifyPurchaseWithHorizon(props, "app-id", "TEST_TAG") { _ -> FakeHttpURLConnection(200, "") }
        }.exceptionOrNull()

        assertEquals(OpenIapError.InvalidPurchaseVerification, failure)
    }

    @Test
    fun `verifyPurchaseWithIapkit throws without android store props`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = null,
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(props, "TEST") { _ ->
                throw AssertionError("Connection should not be created when google props are missing")
            }
            throw AssertionError("Expected IllegalArgumentException for missing android store props")
        } catch (expected: IllegalArgumentException) {
            // Expected path
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit uses default endpoint`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-abc"
            ),
            amazon = null
        )

        var requestedEndpoint: String? = null
        verifyPurchaseWithIapkit(props, "TEST") { endpoint ->
            requestedEndpoint = endpoint
            FakeHttpURLConnection(200, """{"store":"google","isValid":true,"state":"ENTITLED"}""")
        }

        assertEquals("https://kit.openiap.dev/v1/purchase/verify", requestedEndpoint)
    }

    @Test
    fun `verifyPurchaseWithIapkit uses default endpoint for blank base url`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-abc"
            ),
            amazon = null,
            baseUrl = "  \n  "
        )

        var requestedEndpoint: String? = null
        verifyPurchaseWithIapkit(props, "TEST") { endpoint ->
            requestedEndpoint = endpoint
            FakeHttpURLConnection(200, """{"store":"google","isValid":true,"state":"ENTITLED"}""")
        }

        assertEquals("https://kit.openiap.dev/v1/purchase/verify", requestedEndpoint)
    }

    @Test
    fun `verifyPurchaseWithIapkit normalizes custom base url`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-abc"
            ),
            amazon = null,
            baseUrl = "  http://10.0.2.2:4174///  "
        )

        var requestedEndpoint: String? = null
        verifyPurchaseWithIapkit(props, "TEST") { endpoint ->
            requestedEndpoint = endpoint
            FakeHttpURLConnection(200, """{"store":"google","isValid":true,"state":"ENTITLED"}""")
        }

        assertEquals("http://10.0.2.2:4174/v1/purchase/verify", requestedEndpoint)
    }

    @Test
    fun `verifyPurchaseWithIapkit rejects malformed base url`() = runTest {
        val baseProps = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-abc"
            ),
            amazon = null
        )
        val invalidBaseUrls = listOf(
            "kit.openiap.dev/not-an-origin",
            "ftp://kit.openiap.dev",
            "https://user:password@kit.openiap.dev",
            "https://kit.openiap.dev/prefix",
            "https://kit.openiap.dev?environment=local",
            "https://kit.openiap.dev#fragment",
            "http://127.0.0.1:0",
            "http://127.0.0.1:65536",
            "http://127.0.0.1:not-a-port"
        )

        for (invalidBaseUrl in invalidBaseUrls) {
            try {
                verifyPurchaseWithIapkit(
                    baseProps.copy(baseUrl = invalidBaseUrl),
                    "TEST"
                ) { _ ->
                    throw AssertionError("Connection should not be created for a malformed base URL")
                }
                throw AssertionError("Expected DeveloperError for malformed base URL: $invalidBaseUrl")
            } catch (error: OpenIapError.DeveloperError) {
                assertTrue(error.debugMessage?.contains("valid HTTP(S) origin") == true)
            }
        }
    }

    @Test
    fun `copying an IAPKit request keeps its store payload and options`() {
        val stripe = RequestVerifyPurchaseWithIapkitStripeProps(checkoutSessionId = "cs_test_example")
        val paddle = RequestVerifyPurchaseWithIapkitPaddleProps(transactionId = "txn_example")
        val microsoft = RequestVerifyPurchaseWithIapkitMicrosoftProps(
            collectionsKey = "collections-key",
            productId = "premium_monthly",
            storeProductId = "9NBLGGH4R315"
        )
        val horizon = RequestVerifyPurchaseWithIapkitHorizonProps(sku = "premium_monthly", userId = "123")
        val requests = listOf(
            RequestVerifyPurchaseWithIapkitProps(stripe = stripe, microsoft = null),
            RequestVerifyPurchaseWithIapkitProps(paddle = paddle, microsoft = null),
            RequestVerifyPurchaseWithIapkitProps(microsoft = microsoft),
            RequestVerifyPurchaseWithIapkitProps(includeClientPayload = true, horizon = horizon)
        )

        for (request in requests) {
            val copy = request.copy(apiKey = "secret")

            assertEquals(request.toJson() + ("apiKey" to "secret"), copy.toJson())
            assertEquals(request, request.copy())
            assertFalse(request == RequestVerifyPurchaseWithIapkitProps())
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit throws when google payload missing purchaseToken`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = ""
            ),
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(props, "TEST") { _ ->
                throw AssertionError("Connection should not be created when google payload is invalid")
            }
            throw AssertionError("Expected IllegalArgumentException for invalid google payload")
        } catch (expected: IllegalArgumentException) {
            // Expected path
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit posts google receipt with api key`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = "secret",
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null
        )

        val connection = FakeHttpURLConnection(200, """{"store":"google","isValid":true,"state":"ENTITLED"}""")
        val result = verifyPurchaseWithIapkit(props, "TEST") { _ -> connection }

        assertEquals(IapStore.Google, result.store)
        assertTrue(result.isValid)
        assertEquals("Bearer secret", connection.headers["Authorization"])

        val bodyMap = Gson().fromJson(requireNotNull(connection.writtenBody), Map::class.java) as Map<*, *>
        assertEquals("google", bodyMap["store"])
        assertEquals("token-123", bodyMap["purchaseToken"])
        assertEquals(null, bodyMap["includeClientPayload"])
    }

    @Test
    fun `verifyPurchaseWithIapkit opts into and parses client payload`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = "secret",
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null,
            includeClientPayload = true
        )
        val response = """
            {
              "store": "google",
              "isValid": true,
              "state": "ENTITLED",
              "productId": "premium.monthly",
              "clientPayload": {
                "format": "toml",
                "body": "tier = \"gold\"",
                "version": 2,
                "updatedAt": 1720000000000
              }
            }
        """.trimIndent()
        val connection = FakeHttpURLConnection(200, response)

        val result = verifyPurchaseWithIapkit(props, "TEST") { _ -> connection }

        val bodyMap = Gson().fromJson(requireNotNull(connection.writtenBody), Map::class.java) as Map<*, *>
        assertEquals(true, bodyMap["includeClientPayload"])
        assertEquals("premium.monthly", result.productId)
        assertEquals(IapkitClientPayloadFormat.Toml, result.clientPayload?.format)
        assertEquals("tier = \"gold\"", result.clientPayload?.body)
        assertEquals(2.0, result.clientPayload?.version)
    }

    @Test
    fun `verifyPurchaseWithIapkit drops client payloads it cannot read`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            includeClientPayload = true
        )
        // `yaml` stands in for a later format; the rest are structural defects.
        val unreadablePayloads = listOf(
            """{"format":"toml","body":"missing timestamps"}""",
            """{"format":"yaml","body":"tier: gold","version":1,"updatedAt":1}""",
            """{"format":"TOML","body":"x=1","version":1,"updatedAt":1}""",
            """{"format":"toml","body":"x=1","version":0,"updatedAt":1}""",
            """{"format":"toml","body":"x=1","version":1.5,"updatedAt":1}""",
            """{"format":"toml","body":"x=1","version":1,"updatedAt":-1}"""
        )

        for (payload in unreadablePayloads) {
            val result = verifyPurchaseWithIapkit(props, "TEST") { _ ->
                FakeHttpURLConnection(
                    200,
                    """{"store":"google","isValid":true,"state":"ENTITLED","clientPayload":$payload}"""
                )
            }

            assertTrue(result.isValid)
            assertEquals(IapkitPurchaseState.Entitled, result.state)
            assertNull(result.clientPayload)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit rejects a non-string productId`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            )
        )

        try {
            verifyPurchaseWithIapkit(props, "TEST") { _ ->
                FakeHttpURLConnection(
                    200,
                    """{"store":"google","isValid":true,"state":"ENTITLED","productId":42}"""
                )
            }
            throw AssertionError("Expected a non-string productId to fail")
        } catch (error: OpenIapError.PurchaseVerificationFailed) {
            assertTrue(error.message.contains("malformed"))
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit posts google purchase details`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null
        )

        val connection = FakeHttpURLConnection(200, """{"store":"google","isValid":false,"state":"INAUTHENTIC"}""")
        val result = verifyPurchaseWithIapkit(props, "TEST") { _ -> connection }

        assertEquals(IapStore.Google, result.store)
        assertEquals(false, result.isValid)

        val bodyMap = Gson().fromJson(requireNotNull(connection.writtenBody), Map::class.java) as Map<*, *>
        assertEquals("google", bodyMap["store"])
        assertEquals("token-123", bodyMap["purchaseToken"])
    }

    @Test
    fun `verifyPurchaseWithIapkit posts amazon receipt details`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = "secret",
            apple = null,
            google = null,
            amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                userId = "amzn1.account.ABC123",
                receiptId = "amzn1.receipt.ABC123456789",
                sandbox = true,
                expectedProductId = "premium.monthly"
            )
        )

        val connection = FakeHttpURLConnection(
            200,
            """{"store":"amazon","isValid":true,"state":"ENTITLED","environment":"Sandbox"}"""
        )
        val result = verifyPurchaseWithIapkit(props, "TEST") { _ -> connection }

        assertEquals(IapStore.Amazon, result.store)
        assertTrue(result.isValid)
        assertEquals(IapkitPurchaseState.Entitled, result.state)
        assertEquals("Sandbox", result.environment)
        assertEquals("Bearer secret", connection.headers["Authorization"])

        val bodyMap = Gson().fromJson(requireNotNull(connection.writtenBody), Map::class.java) as Map<*, *>
        assertEquals("amazon", bodyMap["store"])
        assertEquals("amzn1.account.ABC123", bodyMap["userId"])
        assertEquals("amzn1.receipt.ABC123456789", bodyMap["receiptId"])
        assertEquals(true, bodyMap["sandbox"])
        assertEquals("premium.monthly", bodyMap["expectedProductId"])
    }

    @Test
    fun `verifyPurchaseWithIapkit posts horizon entitlement details`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = "secret",
            horizon = RequestVerifyPurchaseWithIapkitHorizonProps(
                sku = "premium.monthly",
                userId = "123456789"
            ),
            includeClientPayload = true
        )
        val connection = FakeHttpURLConnection(
            200,
            """{"store":"horizon","isValid":true,"state":"ENTITLED","productId":"premium.monthly"}"""
        )

        val result = verifyPurchaseWithIapkit(props, "TEST") { _ -> connection }

        assertEquals(IapStore.Horizon, result.store)
        assertTrue(result.isValid)
        assertEquals("premium.monthly", result.productId)
        val bodyMap = Gson().fromJson(requireNotNull(connection.writtenBody), Map::class.java) as Map<*, *>
        assertEquals("horizon", bodyMap["store"])
        assertEquals("premium.monthly", bodyMap["sku"])
        assertEquals("123456789", bodyMap["userId"])
        assertEquals(true, bodyMap["includeClientPayload"])
        assertFalse(bodyMap.containsKey("sandbox"))
    }

    @Test
    fun `verifyPurchaseWithIapkit posts the horizon sandbox flag as set`() = runTest {
        for (sandbox in listOf(true, false)) {
            val props = RequestVerifyPurchaseWithIapkitProps(
                horizon = RequestVerifyPurchaseWithIapkitHorizonProps(
                    sku = "premium.monthly",
                    userId = "123456789",
                    sandbox = sandbox
                )
            )
            val environment = if (sandbox) ""","environment":"Sandbox"""" else ""
            val connection = FakeHttpURLConnection(
                200,
                """{"store":"horizon","isValid":true,"state":"ENTITLED"$environment}"""
            )

            val result = verifyPurchaseWithIapkit(props, "TEST") { _ -> connection }

            val bodyMap = Gson().fromJson(requireNotNull(connection.writtenBody), Map::class.java) as Map<*, *>
            assertEquals(sandbox, bodyMap["sandbox"])
            assertEquals(if (sandbox) "Sandbox" else null, result.environment)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit derives the store id from the verified store`() = runTest {
        val cases = listOf(
            Triple(
                RequestVerifyPurchaseWithIapkitProps(
                    google = RequestVerifyPurchaseWithIapkitGoogleProps(purchaseToken = "token-123")
                ),
                """{"store":"google","isValid":true,"state":"ENTITLED"}""",
                "play"
            ),
            Triple(
                RequestVerifyPurchaseWithIapkitProps(
                    horizon = RequestVerifyPurchaseWithIapkitHorizonProps(sku = "premium.monthly", userId = "123456789")
                ),
                """{"store":"horizon","isValid":true,"state":"ENTITLED"}""",
                "horizon"
            ),
            Triple(
                RequestVerifyPurchaseWithIapkitProps(
                    amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                        userId = "amzn1.account.ABC123",
                        receiptId = "amzn1.receipt.ABC123456789"
                    )
                ),
                """{"store":"amazon","isValid":true,"state":"ENTITLED"}""",
                "amazon"
            )
        )

        for ((props, response, expectedStoreId) in cases) {
            val result = verifyPurchaseWithIapkit(props, "TEST") { _ ->
                FakeHttpURLConnection(200, response)
            }
            assertEquals(expectedStoreId, result.storeId)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit throws when horizon payload is incomplete`() = runTest {
        for (horizon in listOf(
            RequestVerifyPurchaseWithIapkitHorizonProps(sku = "", userId = "123456789"),
            RequestVerifyPurchaseWithIapkitHorizonProps(sku = "premium.monthly", userId = " ")
        )) {
            try {
                verifyPurchaseWithIapkit(
                    RequestVerifyPurchaseWithIapkitProps(
                        horizon = horizon
                    ),
                    "TEST"
                ) { _ ->
                    throw AssertionError("Connection should not be created when Horizon payload is invalid")
                }
                throw AssertionError("Expected IllegalArgumentException for invalid Horizon payload")
            } catch (expected: IllegalArgumentException) {
                assertTrue(expected.message?.contains("sku and userId") == true)
            }
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit accepts absent null and production environments`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                userId = "amzn1.account.ABC123",
                receiptId = "amzn1.receipt.ABC123456789"
            )
        )
        val responses = listOf(
            """{"store":"amazon","isValid":true,"state":"ENTITLED"}""" to null,
            """{"store":"amazon","isValid":true,"state":"ENTITLED","environment":null}""" to null,
            """{"store":"amazon","isValid":true,"state":"ENTITLED","environment":"Production"}""" to "Production"
        )

        for ((response, expectedEnvironment) in responses) {
            val result = verifyPurchaseWithIapkit(props, "TEST") { _ ->
                FakeHttpURLConnection(200, response)
            }
            assertEquals(expectedEnvironment, result.environment)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit sends no protocol version header`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = "iapkit_pk_test",
            google = RequestVerifyPurchaseWithIapkitGoogleProps(purchaseToken = "token-123")
        )
        lateinit var connection: FakeHttpURLConnection

        verifyPurchaseWithIapkit(props, "TEST") { _ ->
            FakeHttpURLConnection(
                200,
                """{"store":"google","isValid":true,"state":"ENTITLED"}"""
            ).also { connection = it }
        }

        assertNull(connection.headers["X-OpenIAP-Spec"])
        assertEquals(
            "the verify request sends only the headers it needs",
            listOf("Authorization", "Content-Type"),
            connection.headers.keys.sorted()
        )
        assertEquals("Bearer iapkit_pk_test", connection.headers["Authorization"])
    }

    @Test
    fun `verifyPurchaseWithIapkit never fails a receipt over the environment`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                userId = "amzn1.account.ABC123",
                receiptId = "amzn1.receipt.ABC123456789"
            )
        )
        // "Xcode" and "LocalTesting" are real App Store Server environments.
        val cases = listOf(
            "\"Sandbox\"" to "Sandbox",
            "\"Xcode\"" to "Xcode",
            "\"LocalTesting\"" to "LocalTesting",
            "\"sandbox\"" to "sandbox",
            "42" to null,
            "true" to null,
            "{}" to null,
            "[]" to null,
            "\"\"" to null
        )

        for ((environment, expected) in cases) {
            val result = verifyPurchaseWithIapkit(props, "TEST") { _ ->
                FakeHttpURLConnection(
                    200,
                    """{"store":"amazon","isValid":true,"state":"ENTITLED","environment":$environment}"""
                )
            }

            assertTrue(result.isValid)
            assertEquals(expected, result.environment)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit throws when amazon payload is incomplete`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = null,
            amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                userId = "",
                receiptId = "amzn1.receipt.ABC123456789",
                sandbox = false
            )
        )

        try {
            verifyPurchaseWithIapkit(props, "TEST") { _ ->
                throw AssertionError("Connection should not be created when amazon payload is invalid")
            }
            throw AssertionError("Expected IllegalArgumentException for invalid amazon payload")
        } catch (expected: IllegalArgumentException) {
            // Expected path
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit throws when multiple android payloads are provided`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                userId = "amzn1.account.ABC123",
                receiptId = "amzn1.receipt.ABC123456789",
                sandbox = false
            )
        )

        try {
            verifyPurchaseWithIapkit(props, "TEST") { _ ->
                throw AssertionError("Connection should not be created when multiple payloads are provided")
            }
            throw AssertionError("Expected IllegalArgumentException for multiple payloads")
        } catch (expected: IllegalArgumentException) {
            // Expected path
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit throws when apple payload is provided on Android`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = RequestVerifyPurchaseWithIapkitAppleProps(
                jws = "header.payload.signature"
            ),
            google = null,
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(props, "TEST") { _ ->
                throw AssertionError("Connection should not be created when apple payload is provided")
            }
            throw AssertionError("Expected IllegalArgumentException for apple payload on Android")
        } catch (expected: IllegalArgumentException) {
            assertTrue(expected.message?.contains("exactly one google, horizon, or amazon") == true)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit throws when apple is mixed with android payloads`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = RequestVerifyPurchaseWithIapkitAppleProps(
                jws = "header.payload.signature"
            ),
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(props, "TEST") { _ ->
                throw AssertionError("Connection should not be created when apple payload is mixed")
            }
            throw AssertionError("Expected IllegalArgumentException for mixed apple payload")
        } catch (expected: IllegalArgumentException) {
            assertTrue(expected.message?.contains("exactly one google, horizon, or amazon") == true)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit throws when a web or Windows payload is mixed in`() = runTest {
        val google = RequestVerifyPurchaseWithIapkitGoogleProps(purchaseToken = "token-123")
        val mixed = listOf(
            RequestVerifyPurchaseWithIapkitProps(
                google = google,
                stripe = RequestVerifyPurchaseWithIapkitStripeProps(checkoutSessionId = "cs_test_example"),
                microsoft = null
            ),
            RequestVerifyPurchaseWithIapkitProps(
                google = google,
                paddle = RequestVerifyPurchaseWithIapkitPaddleProps(transactionId = "txn_example"),
                microsoft = null
            ),
            RequestVerifyPurchaseWithIapkitProps(
                google = google,
                microsoft = RequestVerifyPurchaseWithIapkitMicrosoftProps(
                    collectionsKey = "collections-key",
                    productId = "premium_monthly",
                    storeProductId = "9NBLGGH4R315"
                )
            )
        )

        for (props in mixed) {
            try {
                verifyPurchaseWithIapkit(props, "TEST") { _ ->
                    throw AssertionError("Connection should not be created for a mixed payload")
                }
                throw AssertionError("Expected IllegalArgumentException for a mixed payload")
            } catch (expected: IllegalArgumentException) {
                assertTrue(expected.message?.contains("exactly one google, horizon, or amazon") == true)
            }
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit wraps non-2xx as PurchaseVerificationFailed`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(
                props,
                "TEST"
            ) { _ -> FakeHttpURLConnection(500, """{"error":"server"}""") }
            throw AssertionError("Expected PurchaseVerificationFailed for non-2xx response")
        } catch (error: OpenIapError.PurchaseVerificationFailed) {
            // PurchaseVerificationFailed is the expected exception
            assertTrue(true)
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit extracts nested JSON error messages`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(
                props,
                "TEST"
            ) {
                FakeHttpURLConnection(
                    400,
                    """{"message":"{\"error\":\"receipt no longer valid\"}"}"""
                )
            }
            throw AssertionError("Expected PurchaseVerificationFailed for non-2xx response")
        } catch (error: OpenIapError.PurchaseVerificationFailed) {
            assertTrue(error.message.contains("receipt no longer valid"))
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit rejects successful error payloads`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(
                props,
                "TEST"
            ) { _ -> FakeHttpURLConnection(200, """{"errors":[{"message":"bad receipt"}]}""") }
            throw AssertionError("Expected PurchaseVerificationFailed for IAPKit error payload")
        } catch (error: OpenIapError.PurchaseVerificationFailed) {
            assertTrue(error.message.contains("bad receipt"))
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit rejects missing result fields`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = null,
            amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                userId = "amzn1.account.ABC123",
                receiptId = "amzn1.receipt.ABC123456789",
                sandbox = true
            )
        )

        try {
            verifyPurchaseWithIapkit(
                props,
                "TEST"
            ) { _ -> FakeHttpURLConnection(200, """{"store":"amazon","state":"ENTITLED"}""") }
            throw AssertionError("Expected PurchaseVerificationFailed for missing fields")
        } catch (error: OpenIapError.PurchaseVerificationFailed) {
            assertTrue(error.message.contains("malformed"))
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit rejects mismatched result store`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = null,
            amazon = RequestVerifyPurchaseWithIapkitAmazonProps(
                userId = "amzn1.account.ABC123",
                receiptId = "amzn1.receipt.ABC123456789",
                sandbox = true
            )
        )

        try {
            verifyPurchaseWithIapkit(
                props,
                "TEST"
            ) { _ -> FakeHttpURLConnection(200, """{"store":"google","isValid":true,"state":"ENTITLED"}""") }
            throw AssertionError("Expected PurchaseVerificationFailed for mismatched store")
        } catch (error: OpenIapError.PurchaseVerificationFailed) {
            assertTrue(error.message.contains("malformed"))
        }
    }

    @Test
    fun `verifyPurchaseWithIapkit wraps IO failures as NetworkError`() = runTest {
        val props = RequestVerifyPurchaseWithIapkitProps(
            apiKey = null,
            apple = null,
            google = RequestVerifyPurchaseWithIapkitGoogleProps(
                purchaseToken = "token-123"
            ),
            amazon = null
        )

        try {
            verifyPurchaseWithIapkit(
                props,
                "TEST"
            ) { _ -> FailingHttpURLConnection() }
            throw AssertionError("Expected NetworkError for IO failure")
        } catch (error: OpenIapError.NetworkError) {
            assertTrue(true)
        }
    }

    // ===== Horizon verification tests =====

    @Test
    fun `verifyPurchaseWithHorizon throws without horizon options`() = runTest {
        val props = VerifyPurchaseProps()

        try {
            verifyPurchaseWithHorizon(props, "test-app-id", "TEST") { _ ->
                throw AssertionError("Connection should not be created when horizon options are missing")
            }
            throw AssertionError("Expected IllegalArgumentException for missing horizon options")
        } catch (expected: IllegalArgumentException) {
            // Expected path
        }
    }

    @Test
    fun `verifyPurchaseWithHorizon parses successful response`() = runTest {
        val horizonOptions = VerifyPurchaseHorizonOptions(
            sku = "50_gems",
            userId = "123456789",
            accessToken = "OC|app_id|app_secret"
        )
        val props = VerifyPurchaseProps(horizon = horizonOptions)

        val result = verifyPurchaseWithHorizon(
            props,
            "test-app-id",
            "TEST"
        ) { _ -> FakeHttpURLConnection(200, """{"success":true,"grant_time":1744148687}""") }

        assertEquals(true, result.isValid)
        assertFalse(result.toJson().containsKey("success"))
        assertEquals(1744148687.0, result.grantTime)
    }

    @Test
    fun `verifyPurchaseWithHorizon throws on failure response`() = runTest {
        val horizonOptions = VerifyPurchaseHorizonOptions(
            sku = "50_gems",
            userId = "123456789",
            accessToken = "OC|app_id|app_secret"
        )
        val props = VerifyPurchaseProps(horizon = horizonOptions)

        try {
            verifyPurchaseWithHorizon(
                props,
                "test-app-id",
                "TEST"
            ) { _ -> FakeHttpURLConnection(400, """{"error":"invalid_user"}""") }
            throw AssertionError("Expected InvalidPurchaseVerification for non-2xx response")
        } catch (error: OpenIapError.InvalidPurchaseVerification) {
            assertTrue(true)
        }
    }

}

private class FakeHttpURLConnection(
    private val statusCode: Int,
    private val body: String,
    private val dateMillis: Long = 0
) : HttpURLConnection(URL("https://example.com")) {
    val headers: MutableMap<String, String> = mutableMapOf()
    var writtenBody: String? = null

    override fun getResponseCode(): Int = statusCode

    override fun getDate(): Long = dateMillis

    override fun getInputStream(): InputStream = ByteArrayInputStream(body.toByteArray())

    override fun getErrorStream(): InputStream = ByteArrayInputStream(body.toByteArray())

    override fun setRequestProperty(key: String?, value: String?) {
        if (key != null && value != null) {
            headers[key] = value
        }
    }

    override fun getOutputStream(): OutputStream {
        return object : ByteArrayOutputStream() {
            override fun close() {
                super.close()
                writtenBody = toString()
            }
        }
    }

    override fun disconnect() { /* no-op */ }

    override fun usingProxy(): Boolean = false

    override fun connect() { /* no-op */ }
}

private class FailingHttpURLConnection : HttpURLConnection(URL("https://example.com")) {
    override fun getOutputStream(): OutputStream {
        throw IOException("network offline")
    }

    override fun disconnect() { /* no-op */ }

    override fun usingProxy(): Boolean = false

    override fun connect() { /* no-op */ }
}
