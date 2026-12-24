package com.jariya.widgets

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Saves what the widgets draw, then redraws those on the home screen. */
class JariyaWidgetsModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("JariyaWidgets")

    Function("update") { parts: Map<String, String> ->
      WidgetStore.save(context, parts)
      FaceWidget.redrawAll(context)
    }
  }
}
