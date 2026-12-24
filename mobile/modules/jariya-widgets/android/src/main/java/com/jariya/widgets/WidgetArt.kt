package com.jariya.widgets

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import kotlin.math.max
import kotlin.math.min

/** The parts of a widget RemoteViews cannot draw itself: the gloss, the beads and the bar. */
object WidgetArt {
  /** Keeps every picture small: a widget update has to fit through one system call. */
  private const val MAX_SIDE = 640f

  /** The Today card's washed fill and lit metal rim. Sizes are in dp. */
  fun gloss(colours: Colours, width: Float, height: Float, radius: Float, density: Float): Bitmap {
    val scale = min(density, MAX_SIDE / max(width, height))
    val w = max(1f, width * scale)
    val h = max(1f, height * scale)
    val r = radius * scale
    val bitmap = Bitmap.createBitmap(w.toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = LinearGradient(0f, 0f, 0f, h, colours.fill, null, Shader.TileMode.CLAMP)
    }
    canvas.drawRoundRect(0f, 0f, w, h, r, r, fill)
    val line = max(1f, colours.rimWidth * scale)
    val rim = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = line
      shader = LinearGradient(0f, 0f, w, h, colours.rim, null, Shader.TileMode.CLAMP)
    }
    val half = line / 2
    canvas.drawRoundRect(half, half, w - half, h - half, r - half, r - half, rim)
    return bitmap
  }

  /** The bead string or the portion's bar, filling from the reading side. */
  fun meter(face: Face, colours: Colours, width: Float, rtl: Boolean, density: Float): Bitmap {
    val scale = min(density, MAX_SIDE / width)
    val w = max(1f, width * scale)
    val h = max(1f, 8f * scale)
    val bitmap = Bitmap.createBitmap(w.toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    if (rtl) canvas.scale(-1f, 1f, w / 2, h / 2)
    val on = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = colours.on }
    val off = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = colours.off }
    if (face.beadsTotal > 0) {
      val step = min(10f * scale, w / face.beadsTotal)
      val r = min(h, step * 0.7f) / 2
      for (i in 0 until face.beadsTotal) {
        canvas.drawCircle(i * step + r, h / 2, r, if (i < face.beadsDone) on else off)
      }
    } else {
      canvas.drawRoundRect(0f, 0f, w, h, h / 2, h / 2, off)
      val read = face.bar ?: 0f
      if (read > 0f) canvas.drawRoundRect(0f, 0f, max(h, w * read), h, h / 2, h / 2, on)
    }
    return bitmap
  }
}
