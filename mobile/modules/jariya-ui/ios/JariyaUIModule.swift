import ExpoModulesCore
import ExpoUI
import Speech

public final class JariyaUIModule: Module {
  public func definition() -> ModuleDefinition {
    Name("JariyaUI")

    // Whether Apple can recognise this language on the phone itself. The speech module only
    // asks about the phone's own language, and falls back to Apple's servers without saying so.
    Function("recognisesOnDevice") { (locale: String) -> Bool in
      SFSpeechRecognizer(locale: Locale(identifier: locale))?.supportsOnDeviceRecognition ?? false
    }

    ExpoUIView(KhatmahRingView.self)
  }
}
