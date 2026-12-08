import ExpoModulesCore

/// Thrown to JS when listening cannot start (no model, no microphone permission, the audio would not start).
final class ReciteStartException: GenericException<String>, @unchecked Sendable {
  override var reason: String { "The recitation listener could not start: \(param)" }
}

/// Thrown to JS when a reference file cannot be read.
final class ReciteReferenceException: GenericException<String>, @unchecked Sendable {
  override var reason: String { "The recitation reference could not be read: \(param)" }
}

/// The on-device recitation listener (src/native/jariyaRecite.ts is its only caller). JS receives decoded symbols
/// only; audio never leaves ReciteListener.
public final class JariyaReciteModule: Module {
  private let listener = ReciteListener()

  public func definition() -> ModuleDefinition {
    Name("JariyaRecite")

    Events("onSymbols", "onStopped")

    OnCreate {
      self.listener.onSymbols = { [weak self] event in
        self?.sendEvent("onSymbols", event)
      }
      self.listener.onStopped = { [weak self] reason in
        self?.sendEvent("onStopped", ["reason": reason.rawValue])
      }
    }

    OnDestroy {
      self.listener.stop()
    }

    // Loads the model once; false on any failure.
    AsyncFunction("prepare") { (promise: Promise) in
      self.listener.prepare { ok in promise.resolve(ok) }
    }

    AsyncFunction("micPermission") { () -> String in
      ReciteListener.micPermission()
    }

    AsyncFunction("requestMic") { (promise: Promise) in
      ReciteListener.requestMic { granted in promise.resolve(granted ? "granted" : "denied") }
    }

    // On the listener's serial control queue, not Expo's shared async queue, so it is ordered with every stop.
    // If Expo ever runs it inline (no async scheduler), the listener re-dispatches onto that queue itself.
    AsyncFunction("start") { (promise: Promise) in
      self.listener.start { error in
        if let error {
          promise.reject(ReciteStartException(String(describing: error)))
        } else {
          promise.resolve()
        }
      }
    }.runOnQueue(listener.controlQueue)

    // A reciter's recording of the word the learner keeps missing, played while listening with the microphone muted.
    // Resolves true once it has played, false if it could not (never rejects).
    AsyncFunction("playCorrection") { (url: String, promise: Promise) in
      guard let parsed = URL(string: url), parsed.scheme == "https" else {
        promise.resolve(false)
        return
      }
      self.listener.playCorrection(parsed) { ok in promise.resolve(ok) }
    }

    // Returns at once on the JS thread; the stop itself is queued behind any start still pending.
    Function("stop") {
      self.listener.stop()
    }

    // Debug builds only: times the model on the CPU and with Core ML; resolves with a text report.
    AsyncFunction("benchmark") { (promise: Promise) in
      #if DEBUG
      DispatchQueue.global(qos: .userInitiated).async {
        do { promise.resolve(try ReciteBenchmark.run()) } catch { promise.resolve("failed: \(error)") }
      }
      #else
      promise.resolve("only in debug builds")
      #endif
    }

    // A surah's reference file as JSON text (0 = the openers).
    AsyncFunction("loadReference") { (chapter: Int) -> String in
      do {
        return try ReciteResources.reference(chapter: chapter)
      } catch {
        throw ReciteReferenceException(String(describing: error))
      }
    }
  }
}
