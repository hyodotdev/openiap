package dev.hyo.openiap.utils

import com.google.gson.Gson
import com.google.gson.JsonSyntaxException
import com.google.gson.reflect.TypeToken
import dev.hyo.openiap.IapStore
import dev.hyo.openiap.IapkitClientPayloadFormat
import dev.hyo.openiap.IapkitPurchaseState
import dev.hyo.openiap.IapkitProductClientPayload
import dev.hyo.openiap.OpenIapError
import dev.hyo.openiap.OpenIapLog
import dev.hyo.openiap.RequestVerifyPurchaseWithIapkitProps
import dev.hyo.openiap.RequestVerifyPurchaseWithIapkitResult
import dev.hyo.openiap.VerifyPurchaseProps
import dev.hyo.openiap.VerifyPurchaseResultAndroid
import dev.hyo.openiap.VerifyPurchaseResultHorizon
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URISyntaxException
import java.net.URL
import java.net.URLEncoder
import java.util.Locale

private const val DEFAULT_IAPKIT_ENDPOINT = "https://kit.openiap.dev/v1/purchase/verify"
private const val IAPKIT_VERIFY_PATH = "/v1/purchase/verify"
private val gson = Gson()

private const val CONNECT_TIMEOUT_MS = 15_000
private const val READ_TIMEOUT_MS = 30_000

// Without timeouts a stalled network blocks verification forever.
private fun openConnection(url: String): HttpURLConnection {
    return (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
    }
}

// Play sends int64 timestamps as strings.
private fun playMillis(raw: Any?): Double? = when (raw) {
    is Number -> raw.toDouble()
    is String -> raw.toDoubleOrNull()
    else -> null
}

// Play answers 2xx for cancelled and pending products and for expired subscriptions.
private fun isActivePlayPurchase(
    record: Map<String, Any?>,
    isSubscription: Boolean,
    nowMillis: Long
): Boolean {
    // JSON may omit a zero state, which is "purchased".
    if (!isSubscription) return ((record["purchaseState"] as? Number)?.toInt() ?: 0) == 0
    // A subscription record without a readable expiry proves nothing.
    val expiryTimeMillis = playMillis(record["expiryTimeMillis"]) ?: return false
    return expiryTimeMillis > nowMillis
}

// Play names these fields differently from the result type; its own keys win.
private fun playResult(
    record: Map<String, Any?>,
    sku: String,
    isSubscription: Boolean,
    nowMillis: Long
): Map<String, Any?> {
    val mapped = mapOf(
        "productId" to sku,
        "productType" to if (isSubscription) "subs" else "inapp",
        "purchaseDate" to playMillis(record["purchaseTimeMillis"] ?: record["startTimeMillis"]),
        // Play omits a quantity of one.
        "quantity" to 1,
        "receiptId" to record["orderId"],
        "renewalDate" to playMillis(record["expiryTimeMillis"]),
        "cancelDate" to playMillis(record["userCancellationTimeMillis"]),
        "testTransaction" to ((record["purchaseType"] as? Number)?.toInt() == 0)
    ).filterValues { it != null }
    return mapped + record + mapOf(
        // Play's reason is a numeric code; the result carries it as text.
        "cancelReason" to
            ((record["cancelReason"] as? Number)?.toInt()?.toString() ?: record["cancelReason"]),
        "isValid" to isActivePlayPurchase(record, isSubscription, nowMillis)
    )
}

private fun encodePathSegment(value: String): String =
    URLEncoder.encode(value, Charsets.UTF_8.name()).replace("+", "%20")

suspend fun verifyPurchaseWithGooglePlay(
    props: VerifyPurchaseProps,
    tag: String,
    connectionFactory: (String) -> HttpURLConnection = ::openConnection
): VerifyPurchaseResultAndroid = withContext(Dispatchers.IO) {
    val googleOptions = props.google
        ?: throw IllegalArgumentException(
            "Google Play validation requires google options (packageName, purchaseToken, accessToken)"
        )

    val packageName = googleOptions.packageName
    val purchaseToken = googleOptions.purchaseToken
    val accessToken = googleOptions.accessToken
    val isSub = googleOptions.isSub

    if (packageName.isBlank() || purchaseToken.isBlank() || accessToken.isBlank()) {
        throw IllegalArgumentException(
            "Google Play validation requires packageName, purchaseToken, and accessToken"
        )
    }

    val sku = googleOptions.sku
    val typeSegment = if (isSub == true) "subscriptions" else "products"
    val baseUrl = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications"
    val url = "$baseUrl/${encodePathSegment(packageName)}/purchases/$typeSegment/" +
        "${encodePathSegment(sku)}/tokens/${encodePathSegment(purchaseToken)}"

    val connection = connectionFactory(url).apply {
        requestMethod = "GET"
        setRequestProperty("Content-Type", "application/json")
        setRequestProperty("Authorization", "Bearer $accessToken")
    }

    try {
        val statusCode = connection.responseCode
        val responseBody = (if (statusCode in 200..299) connection.inputStream else connection.errorStream)
            ?.bufferedReader()
            ?.use { it.readText() }
            .orElse("")

        if (statusCode !in 200..299) {
            OpenIapLog.warn("verifyPurchase failed (HTTP $statusCode): $responseBody", tag)
            throw OpenIapError.InvalidPurchaseVerification
        }

        try {
            // Play omits fields; the generated decoder fills defaults where Gson leaves nulls.
            val mapType = object : TypeToken<Map<String, Any?>>() {}.type
            val parsed = gson.fromJson<Map<String, Any?>>(responseBody, mapType)
                ?: throw OpenIapError.InvalidPurchaseVerification
            // Play's clock, when it sends one: the device clock can be set back.
            val nowMillis = connection.date.takeIf { it > 0 } ?: System.currentTimeMillis()
            VerifyPurchaseResultAndroid.fromJson(playResult(parsed, sku, isSub == true, nowMillis))
        } catch (jsonError: JsonSyntaxException) {
            OpenIapLog.warn("Failed to parse purchase verification response: ${jsonError.message}", tag)
            throw OpenIapError.InvalidPurchaseVerification
        }
    } catch (io: IOException) {
        OpenIapLog.warn("Network error during purchase verification: ${io.message}", tag)
        throw OpenIapError.NetworkError
    } finally {
        connection.disconnect()
    }
}

/**
 * Verify purchase with Meta Horizon S2S API.
 * POST https://graph.oculus.com/$APP_ID/verify_entitlement
 */
suspend fun verifyPurchaseWithHorizon(
    props: VerifyPurchaseProps,
    appId: String,
    tag: String,
    connectionFactory: (String) -> HttpURLConnection = ::openConnection
): VerifyPurchaseResultHorizon = withContext(Dispatchers.IO) {
    val horizonOptions = props.horizon
        ?: throw IllegalArgumentException(
            "Horizon validation requires horizon options (sku, userId, accessToken)"
        )

    if (horizonOptions.sku.isBlank() || horizonOptions.userId.isBlank() || horizonOptions.accessToken.isBlank()) {
        throw IllegalArgumentException(
            "Horizon validation requires sku, userId, and accessToken"
        )
    }

    val url = "https://graph.oculus.com/$appId/verify_entitlement"

    val connection = connectionFactory(url).apply {
        requestMethod = "POST"
        doOutput = true
        setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
    }

    try {
        // Build form data
        val formData = buildString {
            append("access_token=${java.net.URLEncoder.encode(horizonOptions.accessToken, "UTF-8")}")
            append("&user_id=${java.net.URLEncoder.encode(horizonOptions.userId, "UTF-8")}")
            append("&sku=${java.net.URLEncoder.encode(horizonOptions.sku, "UTF-8")}")
        }

        connection.outputStream.use { stream ->
            stream.write(formData.toByteArray(Charsets.UTF_8))
        }

        val statusCode = connection.responseCode
        val responseBody = (if (statusCode in 200..299) connection.inputStream else connection.errorStream)
            ?.bufferedReader()
            ?.use { it.readText() }
            .orElse("")

        if (statusCode !in 200..299) {
            OpenIapLog.warn("Horizon verifyPurchase failed (HTTP $statusCode)", tag)
            throw OpenIapError.InvalidPurchaseVerification
        }

        try {
            // Response: {"success":true,"grant_time":1744148687}
            val mapType = object : TypeToken<Map<String, Any?>>() {}.type
            val parsed = gson.fromJson<Map<String, Any?>>(responseBody, mapType)
                ?: throw OpenIapError.InvalidPurchaseVerification
            val success = parsed["success"] as? Boolean ?: false
            val grantTime = (parsed["grant_time"] as? Number)?.toDouble()

            VerifyPurchaseResultHorizon(
                grantTime = grantTime,
                isValid = success
            )
        } catch (jsonError: JsonSyntaxException) {
            OpenIapLog.warn("Failed to parse Horizon verification response: ${jsonError.message}", tag)
            throw OpenIapError.InvalidPurchaseVerification
        }
    } catch (io: IOException) {
        OpenIapLog.warn("Network error during Horizon verification: ${io.message}", tag)
        throw OpenIapError.NetworkError
    } finally {
        connection.disconnect()
    }
}

suspend fun verifyPurchaseWithIapkit(
    props: RequestVerifyPurchaseWithIapkitProps,
    tag: String,
    connectionFactory: (String) -> HttpURLConnection = ::openConnection
): RequestVerifyPurchaseWithIapkitResult = withContext(Dispatchers.IO) {
    fun malformedIapkitResponse(): OpenIapError.PurchaseVerificationFailed =
        OpenIapError.PurchaseVerificationFailed("IAPKit returned malformed response")

    fun unreadableIapkitClientPayload(): IapkitProductClientPayload? {
        OpenIapLog.warn("Ignoring an IAPKit client payload this build cannot read", tag)
        return null
    }

    fun readIapkitClientPayload(raw: Any?): IapkitProductClientPayload? {
        if (raw == null) return null
        val payload = raw as? Map<*, *> ?: return unreadableIapkitClientPayload()
        // Derived from the generated enum so a new format is readable on regen.
        val format = (payload["format"] as? String)
            ?.let { rawFormat -> IapkitClientPayloadFormat.entries.firstOrNull { it.rawValue == rawFormat } }
            ?: return unreadableIapkitClientPayload()
        val body = payload["body"] as? String
            ?: return unreadableIapkitClientPayload()
        val version = (payload["version"] as? Number)?.toDouble()
            ?: return unreadableIapkitClientPayload()
        val updatedAt = (payload["updatedAt"] as? Number)?.toDouble()
            ?: return unreadableIapkitClientPayload()
        if (!version.isFinite() || version <= 0.0 || version % 1.0 != 0.0 ||
            !updatedAt.isFinite() || updatedAt < 0.0
        ) {
            return unreadableIapkitClientPayload()
        }
        return IapkitProductClientPayload(
            body = body,
            format = format,
            updatedAt = updatedAt,
            version = version
        )
    }

    fun resolveIapkitEndpoint(): String {
        val requestedBaseUrl = props.baseUrl?.trim()
        if (requestedBaseUrl.isNullOrEmpty()) {
            return DEFAULT_IAPKIT_ENDPOINT
        }

        val normalizedBaseUrl = requestedBaseUrl.trimEnd('/')
        val origin = try {
            URI(normalizedBaseUrl)
        } catch (_: URISyntaxException) {
            throw OpenIapError.DeveloperError(
                "IAPKit baseUrl must be a valid HTTP(S) origin"
            )
        }
        val scheme = origin.scheme?.lowercase(Locale.ROOT)
        val hasValidPort = origin.port == -1 || origin.port in 1..65535
        val isValidOrigin =
            (scheme == "http" || scheme == "https") &&
                !origin.host.isNullOrBlank() &&
                origin.rawUserInfo == null &&
                origin.rawQuery == null &&
                origin.rawFragment == null &&
                origin.path.isNullOrEmpty() &&
                hasValidPort
        if (!isValidOrigin) {
            throw OpenIapError.DeveloperError(
                "IAPKit baseUrl must be a valid HTTP(S) origin"
            )
        }

        return "$normalizedBaseUrl$IAPKIT_VERIFY_PATH"
    }

    val hasApple = props.apple != null
    val hasGoogle = props.google != null
    val hasHorizon = props.horizon != null
    val hasAmazon = props.amazon != null
    // No Android store returns a web or Windows purchase, so those payloads are always refused.
    val hasForeign = hasApple || props.stripe != null || props.paddle != null || props.microsoft != null
    if (listOf(hasGoogle, hasHorizon, hasAmazon).count { it } != 1 || hasForeign) {
        throw IllegalArgumentException(
            "IAPKit verification on Android requires exactly one google, horizon, or amazon payload"
        )
    }

    fun buildGooglePayload(): Map<String, Any?> {
        val google = props.google
            ?: throw IllegalArgumentException("IAPKit Google verification requires google options")
        if (google.purchaseToken.isBlank()) {
            throw IllegalArgumentException("IAPKit Google verification requires purchaseToken")
        }
        return mutableMapOf<String, Any?>(
            "store" to IapStore.Google.rawValue,
            "purchaseToken" to google.purchaseToken
        )
    }

    fun buildAmazonPayload(): Map<String, Any?> {
        val amazon = props.amazon
            ?: throw IllegalArgumentException("IAPKit Amazon verification requires amazon options")
        val userId = amazon.userId?.trim().orEmpty()
        val receiptId = amazon.receiptId.trim()
        if (userId.isBlank() || receiptId.isBlank()) {
            throw IllegalArgumentException("IAPKit Amazon verification requires userId and receiptId")
        }
        return mutableMapOf<String, Any?>(
            "store" to IapStore.Amazon.rawValue,
            "userId" to userId,
            "receiptId" to receiptId
        ).apply {
            amazon.sandbox?.let { put("sandbox", it) }
            amazon.expectedProductId?.let { put("expectedProductId", it) }
        }
    }

    fun buildHorizonPayload(): Map<String, Any?> {
        val horizon = props.horizon
            ?: throw IllegalArgumentException("IAPKit Horizon verification requires horizon options")
        val sku = horizon.sku.trim()
        val userId = horizon.userId?.trim().orEmpty()
        if (sku.isBlank() || userId.isBlank()) {
            throw IllegalArgumentException("IAPKit Horizon verification requires sku and userId")
        }
        return mutableMapOf<String, Any?>(
            "store" to IapStore.Horizon.rawValue,
            "sku" to sku,
            "userId" to userId
        ).apply {
            horizon.sandbox?.let { put("sandbox", it) }
        }
    }

    @Suppress("UNCHECKED_CAST")
    fun extractIapkitErrorMessage(json: Map<String, Any?>): String? {
        fun extractStringMessage(value: String): String {
            return try {
                val nested = gson.fromJson(value, Map::class.java) as? Map<String, Any?>
                if (nested != null) {
                    extractIapkitErrorMessage(nested) ?: value
                } else {
                    value
                }
            } catch (e: Exception) {
                value
            }
        }

        val errorsRaw = json["errors"]
        if (errorsRaw is List<*>) {
            val firstError = errorsRaw.firstOrNull()
            if (firstError is Map<*, *>) {
                return extractIapkitErrorMessage(firstError as Map<String, Any?>)
            }
        }

        val detailsRaw = json["details"]
        if (detailsRaw is Map<*, *>) {
            val details = detailsRaw as Map<String, Any?>
            val originalError = details["originalError"]
            if (originalError is String) {
                return extractStringMessage(originalError)
            }
        }

        val message = json["message"] as? String
        if (message != null) {
            return extractStringMessage(message)
        }

        val error = json["error"] as? String
        if (error != null) {
            return extractStringMessage(error)
        }

        return null
    }

    val store = when {
        hasAmazon -> IapStore.Amazon
        hasHorizon -> IapStore.Horizon
        else -> IapStore.Google
    }
    val payload = when (store) {
        IapStore.Amazon -> buildAmazonPayload()
        IapStore.Google -> buildGooglePayload()
        IapStore.Horizon -> buildHorizonPayload()
        else -> throw IllegalArgumentException("IAPKit verification on Android does not support ${store.rawValue}")
    }.toMutableMap().apply {
        if (props.includeClientPayload == true) {
            put("includeClientPayload", true)
        }
    }

    val endpoint = resolveIapkitEndpoint()
    val connection = connectionFactory(endpoint).apply {
        requestMethod = "POST"
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
        props.apiKey?.takeIf { it.isNotBlank() }?.let { apiKey ->
            setRequestProperty("Authorization", "Bearer $apiKey")
        }
    }

    try {
        val body = gson.toJson(payload)
        val mapType = object : TypeToken<Map<String, Any?>>() {}.type

        fun parseIapkitObject(responseBody: String): Map<String, Any?> {
            return try {
                gson.fromJson<Map<String, Any?>>(responseBody, mapType)
                    ?: throw malformedIapkitResponse()
            } catch (error: JsonSyntaxException) {
                OpenIapLog.warn("Failed to parse IAPKit verification response: ${error.message}", tag)
                throw OpenIapError.PurchaseVerificationFailed("Failed to parse response")
            }
        }

        fun readIapkitResult(parsed: Map<String, Any?>): RequestVerifyPurchaseWithIapkitResult {
            val errorsRaw = parsed["errors"]
            if (errorsRaw is List<*> && errorsRaw.isNotEmpty()) {
                val errorMessage = extractIapkitErrorMessage(parsed) ?: "IAPKit verification failed"
                throw OpenIapError.PurchaseVerificationFailed(errorMessage)
            }

            val isValid = parsed["isValid"] as? Boolean
                ?: throw malformedIapkitResponse()
            val state = parsed["state"] as? String
                ?: throw malformedIapkitResponse()
            val responseStore = (parsed["store"] as? String)
                ?.let { runCatching { IapStore.fromJson(it) }.getOrNull() }
                ?: throw malformedIapkitResponse()
            if (responseStore != store) {
                throw malformedIapkitResponse()
            }

            val normalizedState = state.lowercase(Locale.ROOT).replace("_", "-")
            val parsedState = runCatching {
                IapkitPurchaseState.fromJson(normalizedState)
            }.getOrDefault(IapkitPurchaseState.Unknown)

            // Optional enrichment: dropped, never thrown.
            val clientPayload = readIapkitClientPayload(parsed["clientPayload"])
            val productId = when (val rawProductId = parsed["productId"]) {
                null -> null
                is String -> rawProductId
                else -> throw malformedIapkitResponse()
            }
            // Forwarded opaquely: `environment` is String in the spec.
            val environment = (parsed["environment"] as? String)?.takeIf { it.isNotEmpty() }
            if (environment == null && parsed["environment"] != null) {
                OpenIapLog.warn("Ignoring an IAPKit environment this build cannot read", tag)
            }

            // The constructor derives storeId from store; passing it here would
            // duplicate the generated mapping.
            return RequestVerifyPurchaseWithIapkitResult(
                clientPayload = clientPayload,
                environment = environment,
                isValid = isValid,
                productId = productId,
                state = parsedState,
                store = responseStore
            )
        }

        connection.outputStream.use { stream ->
            stream.write(body.toByteArray(Charsets.UTF_8))
        }

        val statusCode = connection.responseCode
        val responseBody = (if (statusCode in 200..299) connection.inputStream else connection.errorStream)
            ?.bufferedReader()
            ?.use { it.readText() }
            .orElse("")

        if (statusCode !in 200..299) {
            OpenIapLog.warn("verifyPurchaseWithProvider failed (HTTP $statusCode) [$store]", tag)
            // Extract concise error message from IAPKit response
            // IAPKit returns nested error format - extract the deepest originalError
            val errorMessage = try {
                val errorJson = gson.fromJson<Map<String, Any?>>(responseBody, mapType)
                extractIapkitErrorMessage(errorJson) ?: "HTTP $statusCode"
            } catch (e: Exception) {
                "HTTP $statusCode"
            }
            throw OpenIapError.PurchaseVerificationFailed(errorMessage)
        }

        readIapkitResult(parseIapkitObject(responseBody))
    } catch (io: IOException) {
        OpenIapLog.warn("Network error during IAPKit verification: ${io.message}", tag)
        throw OpenIapError.NetworkError
    } finally {
        connection.disconnect()
    }
}

private fun String?.orElse(fallback: String): String = this ?: fallback
