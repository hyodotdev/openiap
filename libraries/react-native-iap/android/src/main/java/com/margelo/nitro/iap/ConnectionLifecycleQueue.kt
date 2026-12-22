package com.margelo.nitro.iap

import kotlinx.coroutines.CompletableDeferred

/**
 * Preserves invocation order for connection lifecycle calls before their
 * coroutine bodies are scheduled. Consecutive init calls share one flight
 * unless a later one asks for another configuration, which runs next. An end
 * call invalidates every pending flight and closes the join window.
 */
internal class ConnectionLifecycleQueue {
    internal class Invocation<T> internal constructor(
        private val awaitResult: suspend () -> T,
    ) {
        suspend fun await(): T = awaitResult()
    }

    private class InitFlight(
        val config: Any?,
        val predecessor: CompletableDeferred<Unit>,
        val completion: CompletableDeferred<Unit>,
        val result: CompletableDeferred<Boolean>,
        var invalidation: Throwable? = null,
    )

    private val lock = Any()
    private var tail = CompletableDeferred(Unit)
    private val pendingInits = mutableListOf<InitFlight>()

    fun enqueueInit(
        operation: suspend () -> Boolean,
        onCommitted: (Boolean) -> Unit,
        onFailed: (Throwable) -> Unit,
        config: Any? = null,
    ): Invocation<Boolean> {
        synchronized(lock) {
            pendingInits
                .lastOrNull()
                ?.takeIf { config == null || it.config == config }
                ?.let { flight ->
                    return Invocation { flight.result.await() }
                }

            val completion = CompletableDeferred<Unit>()
            val flight =
                InitFlight(
                    config = config,
                    predecessor = tail,
                    completion = completion,
                    result = CompletableDeferred(),
                )
            tail = completion
            pendingInits += flight

            return Invocation {
                try {
                    flight.predecessor.await()
                    synchronized(lock) { flight.invalidation }?.let { throw it }

                    val value = operation()
                    val committed =
                        synchronized(lock) {
                            if (flight.invalidation == null) {
                                onCommitted(value)
                                flight.result.complete(value)
                                true
                            } else {
                                false
                            }
                        }
                    if (!committed) {
                        throw synchronized(lock) {
                            checkNotNull(flight.invalidation)
                        }
                    }
                } catch (error: Throwable) {
                    val effectiveError =
                        synchronized(lock) {
                            flight.invalidation ?: error
                        }
                    runCatching { onFailed(effectiveError) }
                    flight.result.completeExceptionally(effectiveError)
                } finally {
                    synchronized(lock) {
                        pendingInits -= flight
                    }
                    flight.completion.complete(Unit)
                }

                flight.result.await()
            }
        }
    }

    fun enqueueEnd(
        pendingInitError: Throwable,
        operation: suspend () -> Boolean,
    ): Invocation<Boolean> {
        val predecessor: CompletableDeferred<Unit>
        val completion = CompletableDeferred<Unit>()
        synchronized(lock) {
            for (flight in pendingInits) {
                flight.invalidation = pendingInitError
                flight.result.completeExceptionally(pendingInitError)
            }
            pendingInits.clear()
            predecessor = tail
            tail = completion
        }

        return Invocation {
            try {
                predecessor.await()
                operation()
            } finally {
                completion.complete(Unit)
            }
        }
    }
}
