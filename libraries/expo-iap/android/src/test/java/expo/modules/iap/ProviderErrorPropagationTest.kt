package expo.modules.iap

import android.os.Looper
import dev.hyo.openiap.MutationInitConnectionHandler
import dev.hyo.openiap.MutationVerifyPurchaseHandler
import dev.hyo.openiap.MutationVerifyPurchaseWithProviderHandler
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.OpenIapProtocol
import expo.modules.kotlin.Promise
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.lang.reflect.Proxy

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ProviderErrorPropagationTest {
    private fun envelope(message: String?): JSONObject = JSONObject(message.orEmpty().removePrefix(ExpoIapHelper.ERROR_ENVELOPE_PREFIX))

    private fun invoke(
        module: ExpoIapModule,
        method: String,
        args: Array<out Any?>,
        promise: Promise,
    ) {
        val function = module.definition().asyncFunctions.getValue(method)

        @Suppress("UNCHECKED_CAST")
        val body =
            function.javaClass
                .getDeclaredField("body")
                .apply { isAccessible = true }
                .get(function) as (Array<out Any?>, Promise) -> Unit
        body(args, promise)
        shadowOf(Looper.getMainLooper()).idle()
    }

    @Test
    fun `malformed ownership options reject before accessing a provider`() {
        val module = ExpoIapModule()
        for (params in listOf(mapOf("google" to "bad"), mapOf("google" to emptyMap<String, Any?>()))) {
            var responses = 0
            val promise =
                object : Promise {
                    override fun resolve(value: Any?) {
                        fail("Malformed ownership input must reject")
                    }

                    override fun reject(
                        code: String?,
                        message: String?,
                        cause: Throwable?,
                    ) {
                        assertEquals(OpenIapError.DeveloperError.CODE, code)
                        responses++
                    }
                }
            invoke(module, "verifyAppOwnership", arrayOf(params), promise)
            assertEquals(1, responses)
        }
    }

    @Test
    fun `verification preserves provider errors instead of declaring the receipt invalid`() {
        for (error in listOf(OpenIapError.FeatureNotSupported("Use the vendor backend"), OpenIapError.NotPrepared)) {
            val verify: MutationVerifyPurchaseHandler = { throw error }
            val managed: MutationVerifyPurchaseWithProviderHandler = { throw error }
            val provider =
                Proxy.newProxyInstance(OpenIapProtocol::class.java.classLoader, arrayOf(OpenIapProtocol::class.java)) { _, method, _ ->
                    when (method.name) {
                        "getVerifyPurchase" -> verify
                        "getVerifyPurchaseWithProvider" -> managed
                        else -> null
                    }
                } as OpenIapProtocol
            val module = ExpoIapModule()
            module.javaClass
                .getDeclaredField("openIapLazy")
                .apply { isAccessible = true }
                .set(module, lazy { provider })
            for (method in listOf("verifyPurchase", "verifyPurchaseWithProvider")) {
                val params =
                    if (method ==
                        "verifyPurchase"
                    ) {
                        mapOf(
                            "google" to
                                mapOf("sku" to "sku", "accessToken" to "fixture", "packageName" to "test.app", "purchaseToken" to "opaque"),
                        )
                    } else {
                        mapOf("provider" to "iapkit")
                    }
                var responses = 0
                val promise =
                    object : Promise {
                        override fun resolve(value: Any?) {
                            fail("Unsupported verification must reject")
                        }

                        override fun reject(
                            code: String?,
                            message: String?,
                            cause: Throwable?,
                        ) {
                            assertEquals(error.code, code)
                            val payload = envelope(message)
                            assertEquals(error.message, payload.getString("message"))
                            assertEquals(error.debugMessage, payload.opt("debugMessage").takeUnless { it == JSONObject.NULL })
                            responses++
                        }
                    }
                invoke(module, method, arrayOf(params), promise)
                assertEquals(1, responses)
            }
        }
    }

    private data class Rejection(val code: String?, val message: String?, val ready: Boolean)

    /**
     * Runs initConnection against [init] on a module that was connected and returns its one
     * rejection, with whether the module still counts itself connected afterwards.
     */
    private fun rejectedInit(init: MutationInitConnectionHandler): Rejection {
        val provider =
            Proxy.newProxyInstance(OpenIapProtocol::class.java.classLoader, arrayOf(OpenIapProtocol::class.java)) { _, method, _ ->
                when (method.name) {
                    "getInitConnection" -> init
                    else -> null
                }
            } as OpenIapProtocol
        val module = ExpoIapModule()
        module.javaClass
            .getDeclaredField("openIapLazy")
            .apply { isAccessible = true }
            .set(module, lazy { provider })
        val ready = module.javaClass
            .getDeclaredField("connectionReady")
            .apply { isAccessible = true }
            .get(module) as java.util.concurrent.atomic.AtomicBoolean
        ready.set(true)
        val rejections = mutableListOf<Pair<String?, String?>>()
        val promise =
            object : Promise {
                override fun resolve(value: Any?) {
                    fail("A failed init must reject")
                }

                override fun reject(
                    code: String?,
                    message: String?,
                    cause: Throwable?,
                ) {
                    rejections += code to message
                }
            }
        invoke(module, "initConnection", arrayOf(null), promise)
        val (code, message) = rejections.single()
        return Rejection(code, message, ready.get())
    }

    @Test
    fun `initConnection preserves provider errors instead of reporting init failure`() {
        val error = OpenIapError.ProviderConfiguration("No Android store provider registered.")
        val (code, message) = rejectedInit { throw error }
        assertEquals(error.code, code)
        assertEquals(error.message, envelope(message).getString("message"))
    }

    @Test
    fun `initConnection rejects a Play setup failure with its own code`() {
        val error = OpenIapError.BillingUnavailable("Billing service unavailable on device.")
        val (code, message, ready) = rejectedInit { throw error }
        assertEquals(OpenIapError.BillingUnavailable.CODE, code)
        assertEquals(OpenIapError.BillingUnavailable.CODE, envelope(message).getString("code"))
        assertEquals(error.debugMessage, envelope(message).getString("debugMessage"))
        // The gate stays open, so a purchase error from another hook's call still reaches JS.
        assertEquals(true, ready)
    }

    @Test
    fun `initConnection keeps the live connection when a rebuild is refused`() {
        val (code, _, ready) = rejectedInit {
            throw OpenIapError.DeveloperError("initConnection cannot change the billing program")
        }
        assertEquals(OpenIapError.DeveloperError.CODE, code)
        assertEquals(true, ready)
    }

    @Test
    fun `initConnection rejects a refused connection with the init code`() {
        val (code, message) = rejectedInit { false }
        assertEquals(OpenIapError.InitConnection.CODE, code)
        assertEquals(OpenIapError.InitConnection.CODE, envelope(message).getString("code"))
    }
}
