package expo.modules.iap

import dev.hyo.openiap.OpenIapError
import expo.modules.kotlin.Promise

object PromiseUtils {
    private val promises = java.util.concurrent.ConcurrentHashMap<String, java.util.concurrent.CopyOnWriteArrayList<Promise>>()

    const val TAG = "PromiseUtils"

    // React Native specific promise key used by JS bridge
    const val PROMISE_BUY_ITEM = "PROMISE_BUY_ITEM"

    fun addPromiseForKey(
        key: String,
        promise: Promise,
    ) {
        promises.computeIfAbsent(key) { java.util.concurrent.CopyOnWriteArrayList() }.add(promise)
    }

    /** Resolves one promise, unless another path already settled it. */
    fun resolvePromiseForKey(
        key: String,
        promise: Promise,
        value: Any?,
    ) {
        if (promises[key]?.remove(promise) == true) promise.safeResolve(value)
    }

    fun rejectAllPendingPromises() {
        promises.keys.forEach { key ->
            rejectPromisesForKey(key, OpenIapError.ServiceDisconnected.CODE, "Connection has been closed", null)
        }
    }

    /** Rejects one promise, unless another path already settled it. */
    fun rejectPromiseForKey(
        key: String,
        promise: Promise,
        code: String,
        message: String?,
    ) {
        if (promises[key]?.remove(promise) == true) promise.safeReject(code, message, null)
    }

    fun rejectPromisesForKey(
        key: String,
        code: String,
        message: String?,
        err: Exception?,
    ) {
        // Keep the list mapped so a promise added meanwhile stays with its own request.
        val pending = promises[key] ?: return
        pending.forEach { promise ->
            if (pending.remove(promise)) promise.safeReject(code, message, err)
        }
    }
}

fun Promise.safeResolve(value: Any?) {
    try {
        this.resolve(value)
    } catch (e: Exception) {
        ExpoIapLog.warning("Promise not settled: ${e.message}")
    }
}

fun Promise.safeReject(message: String) = this.safeReject(OpenIapError.UnknownError.CODE, message, null)

fun Promise.safeReject(
    code: String,
    message: String?,
) = this.safeReject(code, message, null)

fun Promise.safeReject(
    code: String,
    throwable: Throwable?,
) = this.safeReject(code, null, throwable)

fun Promise.safeReject(
    code: String,
    message: String?,
    throwable: Throwable?,
) {
    try {
        this.reject(code, message, throwable)
    } catch (e: Exception) {
        ExpoIapLog.warning("Promise not settled: ${e.message}")
    }
}
