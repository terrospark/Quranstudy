package com.jariya.recite

import android.Manifest
import android.content.Context
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.asCoroutineDispatcher

/** Thrown to JS when listening cannot start (no model, no microphone permission, the audio would not start). */
class ReciteStartException(why: String, cause: Throwable?) :
  CodedException("The recitation listener could not start: $why", cause)

/** Thrown to JS when a reference file cannot be read. */
class ReciteReferenceException(why: String, cause: Throwable?) :
  CodedException("The recitation reference could not be read: $why", cause)

/**
 * The on-device recitation listener, the same API as ios/JariyaReciteModule.swift (src/native/jariyaRecite.ts is its
 * only caller). JS receives decoded symbols only; audio never leaves ReciteListener.
 */
class JariyaReciteModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private val resources: Resources = { path -> context.assets.open(path) }
  private val listener by lazy { ReciteListener(context, resources) }

  override fun definition() = ModuleDefinition {
    Name("JariyaRecite")

    Events("onSymbols", "onStopped")

    OnCreate {
      listener.onSymbols = { event -> sendEvent("onSymbols", event) }
      listener.onStopped = { reason -> sendEvent("onStopped", mapOf("reason" to reason.value)) }
    }

    OnDestroy { listener.close() }

    // The app keeps running for playback, so the microphone would otherwise stay on.
    OnActivityEntersBackground { listener.leftForeground() }

    // Loads the model once; false on any failure.
    AsyncFunction("prepare") { promise: Promise -> listener.prepare { ok -> promise.resolve(ok) } }

    // Android does not tell "never asked" from "refused for good", so anything but granted is worth asking about:
    // requestMic answers "denied" at once, without a prompt, when the phone will not ask again.
    AsyncFunction("micPermission") {
      val granted = appContext.permissions?.hasGrantedPermissions(Manifest.permission.RECORD_AUDIO) == true
      if (granted) "granted" else "undetermined"
    }

    AsyncFunction("requestMic") { promise: Promise ->
      val permissions = appContext.permissions ?: throw Exceptions.PermissionsModuleNotFound()
      permissions.askForPermissions(
        { answers ->
          val granted = answers[Manifest.permission.RECORD_AUDIO]?.status == PermissionsStatus.GRANTED
          promise.resolve(if (granted) "granted" else "denied")
        },
        Manifest.permission.RECORD_AUDIO,
      )
    }

    // On the listener's control thread, queued as JS calls it, so it stays in order with every stop.
    AsyncFunction("start") { promise: Promise ->
      listener.start { failure ->
        if (failure == null) {
          promise.resolve(null)
        } else {
          promise.reject(ReciteStartException(failure.message ?: failure.javaClass.simpleName, failure))
        }
      }
    }.runOnQueue(CoroutineScope(listener.control.asCoroutineDispatcher()))

    // Returns at once on the JS thread; the stop itself is queued behind any start still pending.
    Function("stop") { listener.stop() }

    // Resolves true once it has played, false if it could not (never rejects).
    AsyncFunction("playCorrection") { url: String, promise: Promise ->
      if (url.startsWith("https://")) listener.playCorrection(url) { ok -> promise.resolve(ok) } else promise.resolve(false)
    }

    // A surah's reference file as JSON text (0 = the openers).
    AsyncFunction("loadReference") { chapter: Int ->
      try {
        readReference(resources, chapter)
      } catch (e: Exception) {
        throw ReciteReferenceException(e.message ?: e.javaClass.simpleName, e)
      }
    }
  }
}
