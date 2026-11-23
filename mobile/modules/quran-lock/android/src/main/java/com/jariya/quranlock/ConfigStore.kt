package com.jariya.quranlock

import android.content.Context
import android.content.SharedPreferences

/**
 * Native persistence for Quran Lock (SharedPreferences, app-private).
 *
 * Holds only: the lock config pushed from JS (window, unlock time, allowlist,
 * last check-in, fail-open threshold, open-app URI), pending tamper types, the
 * service `running` flag and the last seen permission state. It never stores
 * which apps were opened or for how long.
 */
class ConfigStore(context: Context) {
  private val prefs: SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun load(): LockConfig? = synchronized(LOCK) {
    if (!prefs.getBoolean(K_PRESENT, false)) null else LockConfig(
      enabled = prefs.getBoolean(K_ENABLED, false),
      lockFromMs = prefs.getLong(K_FROM, 0L),
      lockUntilMs = prefs.getLong(K_UNTIL, 0L),
      unlockedUntilMs = if (prefs.contains(K_UNLOCKED)) prefs.getLong(K_UNLOCKED, 0L) else null,
      allowlist = prefs.getStringSet(K_ALLOW, emptySet())?.toSet() ?: emptySet(),
      lastCheckinMs = prefs.getLong(K_CHECKIN, 0L),
      failOpenAfterMs = prefs.getLong(K_FAIL_OPEN, DEFAULT_FAIL_OPEN_MS),
      openAppUri = prefs.getString(K_URI, DEFAULT_URI) ?: DEFAULT_URI,
    )
  }

  fun save(cfg: LockConfig): Unit = synchronized(LOCK) {
    prefs.edit().apply {
      putBoolean(K_PRESENT, true)
      putBoolean(K_ENABLED, cfg.enabled)
      putLong(K_FROM, cfg.lockFromMs)
      putLong(K_UNTIL, cfg.lockUntilMs)
      if (cfg.unlockedUntilMs != null) putLong(K_UNLOCKED, cfg.unlockedUntilMs) else remove(K_UNLOCKED)
      putStringSet(K_ALLOW, HashSet(cfg.allowlist))
      putLong(K_CHECKIN, cfg.lastCheckinMs)
      putLong(K_FAIL_OPEN, cfg.failOpenAfterMs)
      putString(K_URI, cfg.openAppUri)
    }.commit()
    Unit
  }

  /** Local unlock until [ms]; ignored when no config is stored. Never shortens a longer unlock. */
  fun unlockUntil(ms: Long) {
    synchronized(LOCK) {
      if (!prefs.getBoolean(K_PRESENT, false)) return
      val current = if (prefs.contains(K_UNLOCKED)) prefs.getLong(K_UNLOCKED, 0L) else Long.MIN_VALUE
      if (ms > current) prefs.edit().putLong(K_UNLOCKED, ms).commit()
    }
  }

  /** Forgets the config and the permission baseline. Pending tamper is kept until JS drains it. */
  fun clear(): Unit = synchronized(LOCK) {
    prefs.edit().apply {
      listOf(K_PRESENT, K_ENABLED, K_FROM, K_UNTIL, K_UNLOCKED, K_ALLOW, K_CHECKIN, K_FAIL_OPEN, K_URI,
        K_USAGE_OK, K_OVERLAY_OK, K_RUNNING, K_HEARTBEAT).forEach { remove(it) }
    }.commit()
    Unit
  }

  fun isEnabled(): Boolean = load()?.enabled == true

  // ---- tamper ----

  fun addTamper(type: String) {
    if (type !in TAMPER_TYPES) return
    synchronized(LOCK) {
      val list = readTamper()
      if (type in list) return // already pending; one report per type is enough
      prefs.edit().putString(K_TAMPER, (list + type).joinToString(",")).commit()
    }
  }

  /** Returns pending tamper types once, then forgets them. */
  fun drainTamper(): List<String> = synchronized(LOCK) {
    val list = readTamper()
    prefs.edit().remove(K_TAMPER).commit()
    list
  }

  private fun readTamper(): List<String> =
    (prefs.getString(K_TAMPER, "") ?: "").split(",").filter { it in TAMPER_TYPES }

  // ---- service liveness ----

  var running: Boolean
    get() = synchronized(LOCK) { prefs.getBoolean(K_RUNNING, false) }
    set(value) = synchronized(LOCK) { prefs.edit().putBoolean(K_RUNNING, value).commit(); Unit }

  /** Liveness timestamp written every few seconds while the guard runs (apply(), async). */
  fun heartbeat(ms: Long) {
    prefs.edit().putLong(K_HEARTBEAT, ms).apply()
  }

  fun lastHeartbeat(): Long = prefs.getLong(K_HEARTBEAT, 0L)

  // ---- permission baseline (null = never observed) ----

  fun lastUsageOk(): Boolean? = synchronized(LOCK) {
    if (prefs.contains(K_USAGE_OK)) prefs.getBoolean(K_USAGE_OK, false) else null
  }

  fun lastOverlayOk(): Boolean? = synchronized(LOCK) {
    if (prefs.contains(K_OVERLAY_OK)) prefs.getBoolean(K_OVERLAY_OK, false) else null
  }

  fun setPermissionState(usageOk: Boolean, overlayOk: Boolean): Unit = synchronized(LOCK) {
    prefs.edit().putBoolean(K_USAGE_OK, usageOk).putBoolean(K_OVERLAY_OK, overlayOk).commit()
    Unit
  }

  companion object {
    private val LOCK = Any()
    private const val PREFS = "jariya.quran_lock"
    const val DEFAULT_FAIL_OPEN_MS = 86_400_000L
    const val DEFAULT_URI = "jariya://today"

    const val TAMPER_USAGE = "usage_access_revoked"
    const val TAMPER_OVERLAY = "overlay_revoked"
    const val TAMPER_STOPPED = "service_stopped"
    val TAMPER_TYPES = setOf(TAMPER_USAGE, TAMPER_OVERLAY, TAMPER_STOPPED)

    private const val K_PRESENT = "present"
    private const val K_ENABLED = "enabled"
    private const val K_FROM = "lockFromMs"
    private const val K_UNTIL = "lockUntilMs"
    private const val K_UNLOCKED = "unlockedUntilMs"
    private const val K_ALLOW = "allowlist"
    private const val K_CHECKIN = "lastCheckinMs"
    private const val K_FAIL_OPEN = "failOpenAfterMs"
    private const val K_URI = "openAppUri"
    private const val K_TAMPER = "tamper"
    private const val K_RUNNING = "running"
    private const val K_HEARTBEAT = "heartbeat"
    private const val K_USAGE_OK = "usageOk"
    private const val K_OVERLAY_OK = "overlayOk"
  }
}
