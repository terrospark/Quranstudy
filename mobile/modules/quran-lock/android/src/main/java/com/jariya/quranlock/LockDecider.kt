package com.jariya.quranlock

// Pure Kotlin on purpose: no android.* imports, so this file and its tests run
// on a plain JVM.

/** The native copy of the JS NativeLockConfig. All times are epoch milliseconds. */
data class LockConfig(
  val enabled: Boolean,
  val lockFromMs: Long,
  val lockUntilMs: Long,
  val unlockedUntilMs: Long?,
  val allowlist: Set<String>,
  val lastCheckinMs: Long,
  val failOpenAfterMs: Long,
  val openAppUri: String,
)

object LockDecider {
  /**
   * True iff the lock is on, [nowMs] is inside [lockFromMs, lockUntilMs), no
   * unlock is active, the last check-in is recent enough (otherwise fail open),
   * and [pkg] is not Jariya itself, an allowlisted app or a system app.
   */
  fun shouldBlock(
    pkg: String,
    cfg: LockConfig,
    nowMs: Long,
    ownPackage: String,
    systemAllow: Set<String>,
  ): Boolean {
    if (!cfg.enabled) return false
    if (nowMs < cfg.lockFromMs || nowMs >= cfg.lockUntilMs) return false
    val unlocked = cfg.unlockedUntilMs
    if (unlocked != null && unlocked > nowMs) return false
    if (nowMs - cfg.lastCheckinMs >= cfg.failOpenAfterMs) return false
    if (pkg == ownPackage || pkg in cfg.allowlist || pkg in systemAllow) return false
    return true
  }

  /** True iff the guard could block anything right now (used to idle the poll loop cheaply). */
  fun isActive(cfg: LockConfig, nowMs: Long): Boolean =
    shouldBlock("\u0000", cfg, nowMs, "", emptySet())
}

object CallState {
  /**
   * True when the audio mode means a call is ringing or active (cellular or
   * VoIP). The service passes AudioManager's MODE_* values in, keeping this
   * pure. While true the lock never shows: calls are never covered.
   */
  fun isCallAudioMode(mode: Int, callModes: Set<Int>): Boolean = mode in callModes
}
