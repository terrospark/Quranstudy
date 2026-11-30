package com.jariya.quranlock

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** Mirrors the JS NativeLockConfig (mobile/src/native/quranLock.ts). JS numbers arrive as Double. */
class NativeLockConfig : Record {
  @Field val enabled: Boolean = false
  @Field val lockFromMs: Double = 0.0
  @Field val lockUntilMs: Double = 0.0
  @Field val unlockedUntilMs: Double? = null
  @Field val allowlist: List<String> = emptyList()
  @Field val lastCheckinMs: Double = 0.0
  @Field val failOpenAfterMs: Double = ConfigStore.DEFAULT_FAIL_OPEN_MS.toDouble()
  @Field val openAppUri: String = ConfigStore.DEFAULT_URI

  fun toLockConfig() = LockConfig(
    enabled = enabled,
    lockFromMs = lockFromMs.toLong(),
    lockUntilMs = lockUntilMs.toLong(),
    unlockedUntilMs = unlockedUntilMs?.toLong(),
    allowlist = allowlist.toSet(),
    lastCheckinMs = lastCheckinMs.toLong(),
    failOpenAfterMs = failOpenAfterMs.toLong(),
    openAppUri = openAppUri,
  )
}

class QuranLockModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private val store: ConfigStore get() = ConfigStore(context)

  private val supported: Boolean get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O

  override fun definition() = ModuleDefinition {
    Name("QuranLock")

    // Sync on purpose: JS calls `isSupported() === true` without awaiting.
    Function("isSupported") { supported }

    Function("getPermissions") {
      val ctx = context
      // Opening Jariya is when a revoked permission gets noticed if the guard died.
      LockService.checkPermissions(ctx, store)
      mapOf(
        "usageAccess" to LockService.hasUsageAccess(ctx),
        "overlay" to LockService.hasOverlay(ctx),
        "notifications" to ctx.getSystemService(NotificationManager::class.java).areNotificationsEnabled(),
      )
    }

    Function("openUsageAccessSettings") {
      openSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }

    Function("openOverlaySettings") {
      val ctx = context
      openSettings(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}")))
    }

    Function("configure") { config: NativeLockConfig ->
      val ctx = context
      val s = store
      val cfg = config.toLockConfig()
      s.save(cfg)
      if (!supported) return@Function
      if (cfg.enabled) {
        // Establish/refresh the permission baseline so a later loss is recorded once.
        LockService.checkPermissions(ctx, s)
        // If it is already running the 1 s poll picks the new config up.
        LockService.startIfNeeded(ctx, s)
      } else {
        LockService.stop(ctx, s)
      }
    }

    Function("clear") {
      val ctx = context
      val s = store
      s.clear()
      LockService.stop(ctx, s)
    }

    Function("unlockUntil") { ms: Double ->
      store.unlockUntil(ms.toLong())
    }

    Function("drainTamper") {
      val ctx = context
      val s = store
      LockService.checkPermissions(ctx, s)
      s.drainTamper()
    }

    AsyncFunction("listLaunchableApps") {
      val ctx = context
      val pm = ctx.packageManager
      val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      @Suppress("DEPRECATION")
      val infos = pm.queryIntentActivities(launcher, 0)
      infos
        .mapNotNull { info ->
          val pkg = info.activityInfo?.packageName ?: return@mapNotNull null
          if (pkg == ctx.packageName) return@mapNotNull null
          pkg to info.loadLabel(pm).toString()
        }
        .distinctBy { it.first }
        .sortedBy { it.second.lowercase() }
        .map { (pkg, label) -> mapOf("package" to pkg, "label" to label) }
    }
  }

  private fun openSettings(intent: Intent) {
    val ctx = context
    // Called from a user tap while Jariya is visible, so the start is allowed.
    try {
      ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: android.content.ActivityNotFoundException) {
      // Some OEMs lack the specific page; fall back to the app's details page.
      val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { ctx.startActivity(fallback) } catch (_: RuntimeException) {}
    }
  }
}
