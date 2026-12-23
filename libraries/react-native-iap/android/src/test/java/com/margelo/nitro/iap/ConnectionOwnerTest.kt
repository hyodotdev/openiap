package com.margelo.nitro.iap

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ConnectionOwnerTest {
    @Test
    fun `a reloaded runtime closes the connection it replaces once`() = runBlocking {
        val ended = mutableListOf<String>()
        val owner = ConnectionOwner()
        val old = Any()
        val new = Any()

        owner.claim(old, owner.nextOrder()) { ended += "old" }
        owner.claim(old, owner.nextOrder()) { ended += "old" }
        assertEquals(emptyList<String>(), ended)

        owner.claim(new, owner.nextOrder()) { ended += "new" }
        owner.claim(new, owner.nextOrder()) { ended += "new" }
        assertEquals(listOf("old"), ended)
    }

    @Test
    fun `only the newest runtime owns the connection`() = runBlocking {
        val owner = ConnectionOwner()
        val old = Any()
        val new = Any()

        owner.claim(old, owner.nextOrder()) {}
        assertTrue(owner.owns(old))
        owner.claim(new, owner.nextOrder()) {}
        assertFalse(owner.owns(old))
        assertTrue(owner.owns(new))
    }

    @Test
    fun `a cancelled takeover still closes the connection it replaced`() = runBlocking {
        val ended = mutableListOf<String>()
        val owner = ConnectionOwner()

        owner.claim(Any(), owner.nextOrder()) {
            yield()
            ended += "old"
        }
        val takeover = launch(start = CoroutineStart.UNDISPATCHED) { owner.claim(Any(), owner.nextOrder()) {} }
        takeover.cancel()
        takeover.join()

        assertEquals(listOf("old"), ended)
    }

    @Test
    fun `a third runtime waits until the first one has closed`() = runBlocking {
        val events = mutableListOf<String>()
        val firstClosing = CompletableDeferred<Unit>()
        val owner = ConnectionOwner()

        owner.claim(Any(), owner.nextOrder()) {
            firstClosing.await()
            events += "first closed"
        }
        val second = launch(start = CoroutineStart.UNDISPATCHED) {
            owner.claim(Any(), owner.nextOrder()) { events += "second closed" }
        }
        val third = launch(start = CoroutineStart.UNDISPATCHED) {
            owner.claim(Any(), owner.nextOrder()) {}
            events += "third connects"
        }
        yield()
        firstClosing.complete(Unit)
        second.join()
        third.join()
        assertEquals(listOf("first closed", "second closed", "third connects"), events)
    }

    @Test
    fun `a takeover waits for a close that JS already started`() = runBlocking {
        val events = mutableListOf<String>()
        val closing = CompletableDeferred<Unit>()
        var detached = false
        val closer = ConnectionCloser {
            if (!detached) {
                detached = true
                closing.await()
                events += "old closed"
            }
            true
        }
        val owner = ConnectionOwner()

        owner.claim(Any(), owner.nextOrder()) { closer.close() }
        launch(start = CoroutineStart.UNDISPATCHED) { closer.close() }
        val takeover = launch(start = CoroutineStart.UNDISPATCHED) {
            owner.claim(Any(), owner.nextOrder()) {}
            events += "new connects"
        }
        yield()
        closing.complete(Unit)
        takeover.join()

        assertEquals(listOf("old closed", "new connects"), events)
    }

    @Test
    fun `an ended connection is not closed again`() = runBlocking {
        val ended = mutableListOf<String>()
        val owner = ConnectionOwner()
        val old = Any()

        owner.claim(old, owner.nextOrder()) { ended += "old" }
        owner.release(old)
        owner.claim(Any(), owner.nextOrder()) { ended += "new" }

        assertEquals(emptyList<String>(), ended)
    }

    @Test
    fun `a request the old runtime queued before the reload cannot take the connection back`() = runBlocking {
        val ended = mutableListOf<String>()
        val owner = ConnectionOwner()
        val old = Any()
        val new = Any()

        owner.claim(old, owner.nextOrder()) { ended += "old" }
        val queued = owner.nextOrder()
        assertTrue(owner.claim(new, owner.nextOrder()) { ended += "new" })

        assertFalse(owner.claim(old, queued) { ended += "old again" })
        assertTrue(owner.owns(new))
        assertEquals(listOf("old"), ended)

        owner.release(new)
        assertFalse(owner.claim(old, queued) { ended += "old again" })
        assertFalse(owner.owns(old))
    }
}
