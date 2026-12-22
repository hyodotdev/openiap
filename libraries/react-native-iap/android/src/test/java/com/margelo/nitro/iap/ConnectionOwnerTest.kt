package com.margelo.nitro.iap

import kotlinx.coroutines.runBlocking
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

        owner.claim(old) { ended += "old" }
        owner.claim(old) { ended += "old" }
        assertEquals(emptyList<String>(), ended)

        owner.claim(new) { ended += "new" }
        owner.claim(new) { ended += "new" }
        assertEquals(listOf("old"), ended)
    }

    @Test
    fun `only the newest runtime owns the connection`() = runBlocking {
        val owner = ConnectionOwner()
        val old = Any()
        val new = Any()

        owner.claim(old) {}
        assertTrue(owner.owns(old))
        owner.claim(new) {}
        assertFalse(owner.owns(old))
        assertTrue(owner.owns(new))
    }

    @Test
    fun `an ended connection is not closed again`() = runBlocking {
        val ended = mutableListOf<String>()
        val owner = ConnectionOwner()
        val old = Any()

        owner.claim(old) { ended += "old" }
        owner.release(old)
        owner.claim(Any()) { ended += "new" }

        assertEquals(emptyList<String>(), ended)
    }
}
