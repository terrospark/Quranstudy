package com.jariya.quranlock

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Restarts the guard after a reboot or an app update, only when the lock is
 * enabled. BOOT_COMPLETED and MY_PACKAGE_REPLACED are exempt from the
 * background foreground-service start limits on Android 12+.
 */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> Unit
      else -> return
    }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val store = ConfigStore(context)
    // A reboot or update is not tampering: forget the previous instance.
    store.running = false
    if (!store.isEnabled()) return
    LockService.startIfNeeded(context, store)
  }
}
