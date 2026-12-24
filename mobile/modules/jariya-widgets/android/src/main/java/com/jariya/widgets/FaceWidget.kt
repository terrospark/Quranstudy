package com.jariya.widgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

class PrayerWidget : FaceWidget("prayer")
class AdhkarWidget : FaceWidget("adhkar")
class PortionWidget : FaceWidget("portion")

/** Draws the face that holds now, and asks to be woken for the next one. */
abstract class FaceWidget(private val part: String) : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val now = System.currentTimeMillis()
    val faces = WidgetStore.faces(context, part)
    val starts = faces.map { it.at }
    val face = faces.getOrNull(FaceClock.current(starts, now))
    val look = WidgetStore.look(context)
    for (id in ids) {
      // One widget the launcher will not take must not stop the others, or the alarm below.
      runCatching { manager.updateAppWidget(id, views(context, face, look, manager.getAppWidgetOptions(id))) }
    }
    wakeAt(context, FaceClock.next(starts, now))
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    onUpdate(context, manager, intArrayOf(id))
  }

  override fun onDisabled(context: Context) {
    wakeAt(context, null)
  }

  /**
   * An inexact alarm that does not wake the phone: it needs no permission, and a widget nobody is
   * looking at can wait until the screen is next on.
   */
  private fun wakeAt(context: Context, at: Long?) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, javaClass).setAction(ACTION_NEXT_FACE)
    val pending = PendingIntent.getBroadcast(
      context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    if (at == null) alarms.cancel(pending) else alarms.set(AlarmManager.RTC, at, pending)
  }

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == ACTION_NEXT_FACE) redraw(context, javaClass) else super.onReceive(context, intent)
  }

  private fun views(context: Context, face: Face?, look: Look?, options: Bundle): RemoteViews {
    val rtl = look?.rtl ?: false
    val views = RemoteViews(context.packageName, if (rtl) R.layout.jariya_widget_rtl else R.layout.jariya_widget_ltr)
    views.setOnClickPendingIntent(android.R.id.background, open(context, face?.url ?: "jariya://today"))
    // Before the app has run once the layout's own words and colours stand.
    if (face == null || look == null) return views

    val upright = context.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
    fun side(uprightKey: String, sidewaysKey: String, otherwise: Int) =
      options.getInt(if (upright) uprightKey else sidewaysKey).let { if (it > 0) it else otherwise }.toFloat()
    val width = side(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 160)
    val height = side(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)
    val density = context.resources.displayMetrics.density
    // Larger system text needs more height before the meter and the day's times fit under the words.
    val textScale = context.resources.configuration.fontScale.coerceAtLeast(1f)
    val radius = if (Build.VERSION.SDK_INT >= 31) {
      context.resources.getDimension(android.R.dimen.system_app_widget_background_radius) / density
    } else {
      24f
    }

    views.image(context, R.id.gloss, look) { WidgetArt.gloss(it, width, height, radius, density) }
    views.text(context, R.id.label, face.label, look) { it.label }
    views.text(context, R.id.title, face.title, look) { it.title }
    views.text(context, R.id.detail, face.detail, look) { it.detail }
    views.setViewVisibility(R.id.detail, if (face.detail.isEmpty()) View.GONE else View.VISIBLE)
    views.setContentDescription(
      android.R.id.background,
      listOf(face.label, face.title, face.detail).filter { it.isNotEmpty() }.joinToString(", "),
    )

    val metered = (face.beadsTotal > 0 || face.bar != null) && height >= 104 * textScale
    views.setViewVisibility(R.id.meter, if (metered) View.VISIBLE else View.GONE)
    if (metered) {
      views.image(context, R.id.meter, look) { WidgetArt.meter(face, it, (width - 32).coerceAtLeast(40f), rtl, density) }
    }

    val table = face.rows.size == ROW_NAMES.size && width >= 240 && height >= 120 * textScale
    views.setViewVisibility(R.id.rows, if (table) View.VISIBLE else View.GONE)
    if (table) {
      face.rows.forEachIndexed { i, row ->
        views.text(context, ROW_NAMES[i], row.name, look) { if (row.on) it.detail else it.label }
        views.text(context, ROW_TIMES[i], row.time, look) { if (row.on) it.detail else it.label }
      }
    }
    return views
  }

  private fun open(context: Context, url: String): PendingIntent = PendingIntent.getActivity(
    context, 0,
    Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  companion object {
    private const val ACTION_NEXT_FACE = "com.jariya.widgets.NEXT_FACE"
    private val ROW_NAMES = intArrayOf(R.id.row_name_0, R.id.row_name_1, R.id.row_name_2, R.id.row_name_3, R.id.row_name_4)
    private val ROW_TIMES = intArrayOf(R.id.row_time_0, R.id.row_time_1, R.id.row_time_2, R.id.row_time_3, R.id.row_time_4)

    fun redrawAll(context: Context) {
      listOf(PrayerWidget::class.java, AdhkarWidget::class.java, PortionWidget::class.java).forEach { redraw(context, it) }
    }

    private fun redraw(context: Context, widget: Class<out FaceWidget>) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, widget))
      if (ids.isNotEmpty()) widget.getDeclaredConstructor().newInstance().onUpdate(context, manager, ids)
    }
  }
}

private fun isNight(context: Context) =
  context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

/** From Android 12 the widget carries both appearances; before that it takes the one of this moment. */
private fun RemoteViews.text(context: Context, id: Int, text: String, look: Look, colour: (Colours) -> Int) {
  setTextViewText(id, text)
  if (Build.VERSION.SDK_INT >= 31) {
    setColorInt(id, "setTextColor", colour(look.light), colour(look.dark))
  } else {
    setTextColor(id, colour(if (isNight(context)) look.dark else look.light))
  }
}

private fun RemoteViews.image(context: Context, id: Int, look: Look, draw: (Colours) -> Bitmap) {
  if (Build.VERSION.SDK_INT >= 31) {
    setIcon(id, "setImageIcon", Icon.createWithBitmap(draw(look.light)), Icon.createWithBitmap(draw(look.dark)))
  } else {
    setImageViewBitmap(id, draw(if (isNight(context)) look.dark else look.light))
  }
}
