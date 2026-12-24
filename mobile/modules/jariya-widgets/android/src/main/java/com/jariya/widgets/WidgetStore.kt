package com.jariya.widgets

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class Row(val name: String, val time: String, val on: Boolean)

/** What a widget shows from [at] on; written by src/features/widgets/faces.ts. */
data class Face(
  val at: Long,
  val label: String,
  val title: String,
  val detail: String,
  val rows: List<Row>,
  val beadsTotal: Int,
  val beadsDone: Int,
  /** 0 to 1, or null when this face has no bar. */
  val bar: Float?,
  val url: String,
)

data class Colours(
  val fill: IntArray,
  val rim: IntArray,
  val rimWidth: Float,
  val label: Int,
  val title: Int,
  val detail: Int,
  val on: Int,
  val off: Int,
)

data class Look(val rtl: Boolean, val light: Colours, val dark: Colours)

object WidgetStore {
  private fun prefs(context: Context) = context.getSharedPreferences("jariya.widgets", Context.MODE_PRIVATE)

  fun save(context: Context, parts: Map<String, String>) {
    val edit = prefs(context).edit()
    parts.forEach { (part, json) -> edit.putString(part, json) }
    edit.apply()
  }

  /** Empty before the app has run once, or if what is stored cannot be read. */
  fun faces(context: Context, part: String): List<Face> = runCatching {
    val list = JSONArray(prefs(context).getString(part, null) ?: return emptyList())
    List(list.length()) { face(list.getJSONObject(it)) }
  }.getOrDefault(emptyList())

  fun look(context: Context): Look? = runCatching {
    val look = JSONObject(prefs(context).getString("look", null) ?: return null)
    Look(look.getBoolean("rtl"), colours(look.getJSONObject("light")), colours(look.getJSONObject("dark")))
  }.getOrNull()

  private fun face(o: JSONObject): Face {
    val rows = o.optJSONArray("rows")
    val beads = o.optJSONObject("beads")
    return Face(
      at = o.getLong("at"),
      label = o.getString("label"),
      title = o.getString("title"),
      detail = o.getString("detail"),
      rows = if (rows == null) emptyList() else List(rows.length()) {
        val row = rows.getJSONObject(it)
        Row(row.getString("name"), row.getString("time"), row.getBoolean("on"))
      },
      beadsTotal = beads?.getInt("total") ?: 0,
      beadsDone = beads?.getInt("done") ?: 0,
      bar = if (o.has("bar")) o.getDouble("bar").toFloat() else null,
      url = o.getString("url"),
    )
  }

  private fun colours(o: JSONObject): Colours {
    fun one(key: String) = android.graphics.Color.parseColor(o.getString(key))
    fun many(key: String) = o.getJSONArray(key).let { list ->
      IntArray(list.length()) { android.graphics.Color.parseColor(list.getString(it)) }
    }
    return Colours(
      fill = many("fill"), rim = many("rim"), rimWidth = o.getDouble("rimWidth").toFloat(),
      label = one("label"), title = one("title"), detail = one("detail"), on = one("on"), off = one("off"),
    )
  }
}
