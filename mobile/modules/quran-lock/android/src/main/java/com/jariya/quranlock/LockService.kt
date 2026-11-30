package com.jariya.quranlock

import android.annotation.TargetApi
import android.app.AppOpsManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Process
import android.provider.Settings
import android.telecom.TelecomManager

/**
 * Foreground service that guards the lock window.
 *
 * Every ~1 s it reads recent UsageStats events to learn the current foreground
 * package (kept only in memory, never stored or logged) and shows/hides the
 * overlay via LockDecider. Every 5 s it checks Usage Access and overlay
 * permission and records a tamper once per loss. It stops itself when the
 * config is disabled or cleared.
 *
 * Requires API 26 (notification channels, TYPE_APPLICATION_OVERLAY,
 * startForegroundService); the module never starts it below that.
 */
@TargetApi(Build.VERSION_CODES.O)
class LockService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var store: ConfigStore
  private lateinit var overlay: OverlayController
  private var systemAllow: Set<String> = emptySet()
  private var lastForeground: String? = null
  private var lastEventQueryMs = 0L
  private var stoppingOnPurpose = false

  private val pollTick = object : Runnable {
    override fun run() {
      poll()
      if (!stoppingOnPurpose) handler.postDelayed(this, POLL_MS)
    }
  }

  private val permissionTick = object : Runnable {
    override fun run() {
      if (stoppingOnPurpose) return
      checkPermissions(applicationContext, store)
      store.heartbeat(System.currentTimeMillis())
      handler.postDelayed(this, PERMISSION_MS)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    store = ConfigStore(this)
    overlay = OverlayController(this)
    // A stored running=true at creation means the previous instance died
    // without a purposeful stop (force-stop, killed, crash). A quick sticky
    // restart by the system (low memory, OEM task killer on swipe) within
    // STOP_GAP_MS of the last heartbeat is not reported, to avoid false alarms
    // to the parent; a force-stop stays down until Jariya is reopened or the
    // phone reboots, so its gap is long.
    val now = System.currentTimeMillis()
    if (store.running && store.isEnabled() && now - store.lastHeartbeat() > STOP_GAP_MS) {
      store.addTamper(ConfigStore.TAMPER_STOPPED)
    }
    store.running = true
    store.heartbeat(now)
    isRunning = true
    systemAllow = resolveSystemAllow(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!enterForeground()) return START_NOT_STICKY
    if (!store.isEnabled()) {
      stopOnPurpose()
      return START_NOT_STICKY
    }
    handler.removeCallbacks(pollTick)
    handler.removeCallbacks(permissionTick)
    handler.post(pollTick)
    handler.post(permissionTick)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    overlay.hide()
    isRunning = false
    // `running` stays true unless we stopped on purpose, so the next start
    // reports service_stopped.
    if (stoppingOnPurpose) store.running = false
    super.onDestroy()
  }

  private fun enterForeground(): Boolean {
    ensureChannel()
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val pi = launch?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val notification = Notification.Builder(this, CHANNEL_ID)
      .setContentTitle("Quran Lock is on")
      .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
      .setOngoing(true)
      .setContentIntent(pi)
      .build()
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
      true
    } catch (e: IllegalStateException) {
      // Covers ForegroundServiceStartNotAllowedException (API 31+, a subclass).
      refuseStart()
    } catch (e: SecurityException) {
      // Missing FOREGROUND_SERVICE(_SPECIAL_USE) permission or manifest type.
      refuseStart()
    }
  }

  private fun refuseStart(): Boolean {
    store.addTamper(ConfigStore.TAMPER_STOPPED)
    stoppingOnPurpose = true // already recorded; do not record again on next start
    stopSelf()
    return false
  }

  private fun ensureChannel() {
    val nm = getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL_ID) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Quran Lock", NotificationManager.IMPORTANCE_LOW).apply {
          setShowBadge(false)
        },
      )
    }
  }

  private fun stopOnPurpose() {
    stoppingOnPurpose = true
    store.running = false
    overlay.hide()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun poll() {
    val cfg = store.load()
    if (cfg == null || !cfg.enabled) {
      stopOnPurpose()
      return
    }
    val now = System.currentTimeMillis()
    if (!LockDecider.isActive(cfg, now)) {
      overlay.hide()
      lastEventQueryMs = 0L // next active tick re-reads a fresh window
      return
    }
    if (inCall()) {
      // Ringing or in a call (cellular or VoIP): never cover the in-call UI,
      // whatever package draws it on this OEM. Fails open for any call.
      overlay.hide()
      return
    }
    if (!hasUsageAccess(this)) {
      // Without Usage Access the last known app would go stale and the overlay
      // could cover Jariya itself. Fail open; the permission check records it.
      overlay.hide()
      lastForeground = null
      lastEventQueryMs = 0L
      return
    }
    val fg = currentForeground(now)
    if (fg != null && LockDecider.shouldBlock(fg, cfg, now, packageName, systemAllow)) {
      overlay.show(cfg.openAppUri)
    } else {
      overlay.hide()
    }
  }

  private fun inCall(): Boolean {
    val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
    return CallState.isCallAudioMode(am.mode, CALL_MODES)
  }

  /**
   * Last package that came to the foreground, from UsageEvents. With no new
   * events the previous answer stands. Never persisted.
   */
  private fun currentForeground(now: Long): String? {
    val usm = getSystemService(UsageStatsManager::class.java) ?: return lastForeground
    // Small overlap: events can be flushed slightly after their timestamp.
    // Re-reading is harmless because events arrive in time order and the last wins.
    val from = if (lastEventQueryMs == 0L) now - FIRST_LOOKBACK_MS else lastEventQueryMs - EVENT_OVERLAP_MS
    val events = try {
      usm.queryEvents(from, now)
    } catch (e: RuntimeException) {
      return lastForeground
    } ?: return lastForeground
    val e = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(e)
      // ACTIVITY_RESUMED (API 29) has the same value (1) as MOVE_TO_FOREGROUND.
      if (e.eventType == UsageEvents.Event.ACTIVITY_RESUMED) {
        e.packageName?.let { lastForeground = it }
      }
    }
    lastEventQueryMs = now
    return lastForeground
  }

  companion object {
    private const val CHANNEL_ID = "quran_lock"
    private const val NOTIFICATION_ID = 0x51A7
    private const val POLL_MS = 1_000L
    private const val PERMISSION_MS = 5_000L
    private const val FIRST_LOOKBACK_MS = 60 * 60 * 1000L
    private const val EVENT_OVERLAP_MS = 2_000L
    private val CALL_MODES = setOf(
      AudioManager.MODE_RINGTONE,
      AudioManager.MODE_IN_CALL,
      AudioManager.MODE_IN_COMMUNICATION,
    )
    private const val STOP_GAP_MS = 2 * 60 * 1000L

    /** In-process liveness; the persisted `running` flag is for crash detection. */
    @Volatile
    var isRunning = false
      private set

    fun hasUsageAccess(ctx: Context): Boolean {
      val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        @Suppress("DEPRECATION") // deprecated only in API 36; checkOpNoThrow is the older deprecated name
        ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
      } else {
        @Suppress("DEPRECATION")
        ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
      }
      return if (mode == AppOpsManager.MODE_DEFAULT) {
        ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) ==
          PackageManager.PERMISSION_GRANTED
      } else {
        mode == AppOpsManager.MODE_ALLOWED
      }
    }

    fun hasOverlay(ctx: Context): Boolean = Settings.canDrawOverlays(ctx)

    /**
     * Records a tamper once per loss: only a stored true -> now false transition
     * counts, while the lock is enabled. Also called from the module so a loss
     * is noticed when Jariya is reopened even if the service was not running.
     */
    fun checkPermissions(ctx: Context, store: ConfigStore) {
      val usage = hasUsageAccess(ctx)
      val overlayOk = hasOverlay(ctx)
      if (store.isEnabled()) {
        if (store.lastUsageOk() == true && !usage) store.addTamper(ConfigStore.TAMPER_USAGE)
        if (store.lastOverlayOk() == true && !overlayOk) store.addTamper(ConfigStore.TAMPER_OVERLAY)
        store.setPermissionState(usage, overlayOk)
      }
    }

    /** Packages that are never blocked, resolved on this device. */
    fun resolveSystemAllow(ctx: Context): Set<String> {
      val pm = ctx.packageManager
      val out = mutableSetOf(
        "com.android.phone", "com.android.systemui", "com.android.emergency",
        // In-call screens on AOSP/Xiaomi/Transsion and Samsung skins, and Telecom.
        "com.android.incallui", "com.samsung.android.incallui", "com.android.server.telecom",
      )
      fun resolve(intent: Intent) {
        try {
          pm.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
            ?.takeIf { it != "android" } // "android" = the chooser/resolver, not an app
            ?.let { out.add(it) }
        } catch (_: RuntimeException) {}
      }
      try {
        (ctx.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager)?.defaultDialerPackage?.let { out.add(it) }
      } catch (_: RuntimeException) {}
      resolve(Intent(Intent.ACTION_DIAL))
      resolve(Intent("com.android.phone.EmergencyDialer.DIAL"))
      resolve(Intent(Settings.ACTION_SETTINGS))
      resolve(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
      return out
    }

    /** Starts the guard if it is not already running. Records service_stopped if Android refuses. */
    fun startIfNeeded(ctx: Context, store: ConfigStore) {
      if (isRunning || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      try {
        ctx.startForegroundService(Intent(ctx, LockService::class.java))
      } catch (e: IllegalStateException) {
        // ForegroundServiceStartNotAllowedException (API 31+) is a subclass;
        // plain IllegalStateException = background start not allowed.
        store.addTamper(ConfigStore.TAMPER_STOPPED)
      } catch (e: SecurityException) {
        store.addTamper(ConfigStore.TAMPER_STOPPED)
      }
    }

    fun stop(ctx: Context, store: ConfigStore) {
      store.running = false
      ctx.stopService(Intent(ctx, LockService::class.java))
    }
  }
}
