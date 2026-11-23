package com.jariya.quranlock

import android.annotation.TargetApi
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The full-screen "let's read first" overlay. It is a TYPE_APPLICATION_OVERLAY
 * window added from the foreground service (not an activity: Android 10+
 * blocks background activity starts). All methods must run on the main thread;
 * LockService only calls them from its main-looper Handler.
 *
 * The overlay never names the app underneath and never shames: it only invites
 * the child to start today's daily goal.
 */
@TargetApi(Build.VERSION_CODES.O)
class OverlayController(private val context: Context) {
  private val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  private var view: View? = null
  private var openAppUri: String = ConfigStore.DEFAULT_URI

  val isShowing: Boolean get() = view != null

  fun show(uri: String) {
    openAppUri = uri
    if (view != null) return
    if (!Settings.canDrawOverlays(context)) return
    val v = buildView()
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      // Not focusable: the window still receives touches (so the button works)
      // but never steals key focus/IME. It is not FLAG_NOT_TOUCHABLE, so touches
      // do not pass through to the blocked app underneath.
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT,
    ).apply { gravity = Gravity.CENTER }
    try {
      wm.addView(v, params)
      view = v
    } catch (e: RuntimeException) {
      // BadTokenException / SecurityException when the overlay grant was
      // revoked between the check and the add. The permission loop records it.
      view = null
    }
  }

  fun hide() {
    val v = view ?: return
    view = null
    try {
      wm.removeViewImmediate(v)
    } catch (e: IllegalArgumentException) {
      // already detached
    }
  }

  private fun openJariya() {
    val pkg = context.packageName
    val view = Intent(Intent.ACTION_VIEW, Uri.parse(openAppUri))
      .setPackage(pkg)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      context.startActivity(view)
    } catch (e: ActivityNotFoundException) {
      context.packageManager.getLaunchIntentForPackage(pkg)?.let {
        it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { context.startActivity(it) } catch (_: RuntimeException) {}
      }
    } catch (e: SecurityException) {
      // nothing else to try
    }
    hide()
  }

  private fun dp(v: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), context.resources.displayMetrics).toInt()

  private fun buildView(): View {
    val root = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#F4F6F9"))
      setPadding(dp(32), dp(32), dp(32), dp(32))
      isClickable = true // swallow touches so nothing reaches the app underneath
    }
    val title = TextView(context).apply {
      text = "Let's finish today's reading first"
      setTextColor(Color.parseColor("#1B2430"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
      gravity = Gravity.CENTER
    }
    val button = Button(context).apply {
      text = "Start today's daily goal"
      isAllCaps = false
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      background = GradientDrawable().apply {
        cornerRadius = dp(24).toFloat()
        setColor(Color.parseColor("#2F6B4F"))
      }
      setPadding(dp(24), dp(12), dp(24), dp(12))
      setOnClickListener { openJariya() }
    }
    root.addView(title, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT,
    ).apply { bottomMargin = dp(32) })
    root.addView(button, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT,
    ))
    root.fitsSystemWindows = true
    return root
  }
}
