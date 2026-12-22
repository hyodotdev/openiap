package com.margelo.nitro.iap

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext

/**
 * The runtime whose store connection is open. A JS reload builds a new module
 * and never tells the old one, so the next init closes what it left behind.
 */
internal class ConnectionOwner {
    private class Claim(val runtime: Any, val end: suspend () -> Unit)

    private var current: Claim? = null
    private var issuedOrder = 0L
    private var claimedOrder = 0L

    /** Call when JS asks for a connection; the operation itself may run much later. */
    fun nextOrder(): Long = synchronized(this) { ++issuedOrder }

    /** False, changing nothing, when a later request already claimed the connection. */
    suspend fun claim(runtime: Any, order: Long, end: suspend () -> Unit): Boolean {
        val previous = synchronized(this) {
            if (order < claimedOrder) return false
            claimedOrder = order
            current.also { current = Claim(runtime, end) }
        }
        // The record is already replaced, so nobody else would close it if this were cancelled.
        if (previous != null && previous.runtime !== runtime) withContext(NonCancellable) { previous.end() }
        return true
    }

    fun owns(runtime: Any): Boolean = synchronized(this) { current?.runtime === runtime }

    fun release(runtime: Any) = synchronized(this) {
        if (current?.runtime === runtime) current = null
    }
}
