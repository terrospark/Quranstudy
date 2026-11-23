package com.jariya.quranlock

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LockDeciderTest {
  private val own = "com.jariya.app"
  private val system = setOf("com.android.settings", "com.android.dialer")
  private val from = 1_000_000L
  private val until = 2_000_000L
  private val failOpen = 86_400_000L
  private val now = 1_500_000L

  private fun cfg(
    enabled: Boolean = true,
    unlockedUntilMs: Long? = null,
    allowlist: Set<String> = setOf("org.quran.allowed"),
    lastCheckinMs: Long = now - 1_000L,
  ) = LockConfig(
    enabled = enabled,
    lockFromMs = from,
    lockUntilMs = until,
    unlockedUntilMs = unlockedUntilMs,
    allowlist = allowlist,
    lastCheckinMs = lastCheckinMs,
    failOpenAfterMs = failOpen,
    openAppUri = "jariya://today",
  )

  private fun block(pkg: String, c: LockConfig = cfg(), at: Long = now) =
    LockDecider.shouldBlock(pkg, c, at, own, system)

  @Test fun `blocks other app inside window`() {
    assertTrue(block("com.example.game"))
  }

  @Test fun `allows own package`() {
    assertFalse(block(own))
  }

  @Test fun `allows allowlisted package`() {
    assertFalse(block("org.quran.allowed"))
  }

  @Test fun `allows system allow set`() {
    assertFalse(block("com.android.settings"))
    assertFalse(block("com.android.dialer"))
  }

  @Test fun `allows before lockFromMs`() {
    assertFalse(block("com.example.game", at = from - 1))
    assertTrue(block("com.example.game", at = from))
  }

  @Test fun `allows at lockUntilMs`() {
    assertFalse(block("com.example.game", at = until))
    assertTrue(block("com.example.game", at = until - 1))
  }

  @Test fun `allows when unlockedUntilMs in the future`() {
    assertFalse(block("com.example.game", cfg(unlockedUntilMs = now + 1)))
  }

  @Test fun `blocks when unlockedUntilMs equals now`() {
    assertTrue(block("com.example.game", cfg(unlockedUntilMs = now)))
  }

  @Test fun `fails open at exactly failOpenAfterMs since last check-in`() {
    assertFalse(block("com.example.game", cfg(lastCheckinMs = now - failOpen)))
  }

  @Test fun `blocks 1 ms before fail-open`() {
    assertTrue(block("com.example.game", cfg(lastCheckinMs = now - failOpen + 1)))
  }

  @Test fun `disabled never blocks`() {
    assertFalse(block("com.example.game", cfg(enabled = false)))
  }
}
