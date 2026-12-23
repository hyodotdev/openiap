package com.margelo.nitro.iap

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Closes one at a time, so a takeover waits for a close JS already started. */
internal class ConnectionCloser(private val end: suspend () -> Boolean) {
    private val mutex = Mutex()

    suspend fun close(): Boolean = mutex.withLock { end() }
}

/**
 * The runtime whose store connection is open. A JS reload builds a new module
 * and never tells the old one, so the next init closes what it left behind.
 */
internal class ConnectionOwner {
    private class Claim(val runtime: Any, val end: suspend () -> Unit) {
        /** Completes once every connection before this one has closed. */
        val predecessorsClosed = CompletableDeferred<Unit>()
    }

    private var current: Claim? = null
    private var issuedOrder = 0L
    private var claimedOrder = 0L

    /** Call when JS asks for a connection; the operation itself may run much later. */
    fun nextOrder(): Long = synchronized(this) { ++issuedOrder }

    /** False, changing nothing, when a later request already claimed the connection. */
    suspend fun claim(runtime: Any, order: Long, end: suspend () -> Unit): Boolean {
        val claim = Claim(runtime, end)
        val previous = synchronized(this) {
            if (order < claimedOrder) return false
            claimedOrder = order
            current.also { current = claim }
        }
        // The record is already replaced, so nobody else would close it if this were cancelled.
        try {
            if (previous != null) withContext(NonCancellable) {
                previous.predecessorsClosed.await()
                if (previous.runtime !== runtime) previous.end()
            }
        } finally {
            claim.predecessorsClosed.complete(Unit)
        }
        return true
    }

    fun owns(runtime: Any): Boolean = synchronized(this) { current?.runtime === runtime }

    fun release(runtime: Any) = synchronized(this) {
        if (current?.runtime === runtime) current = null
    }
}
