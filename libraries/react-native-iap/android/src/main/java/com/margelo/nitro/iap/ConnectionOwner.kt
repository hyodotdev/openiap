package com.margelo.nitro.iap

/**
 * The runtime whose store connection is open. A JS reload builds a new module
 * and never tells the old one, so the next init closes what it left behind.
 */
internal class ConnectionOwner {
    private class Claim(val runtime: Any, val end: suspend () -> Unit)

    private var current: Claim? = null

    suspend fun claim(runtime: Any, end: suspend () -> Unit) {
        val previous = synchronized(this) {
            current.also { current = Claim(runtime, end) }
        }
        if (previous != null && previous.runtime !== runtime) previous.end()
    }

    fun owns(runtime: Any): Boolean = synchronized(this) { current?.runtime === runtime }

    fun release(runtime: Any) = synchronized(this) {
        if (current?.runtime === runtime) current = null
    }
}
