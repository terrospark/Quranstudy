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

    // The first variant of this language (e.g. "ar") that Apple can recognise on the device,
    // trying `preferred` first. An iPad may hold Arabic for another region than Saudi Arabia.
    Function("onDeviceLocale") { (language: String, preferred: String) -> String? in
      let variants = SFSpeechRecognizer.supportedLocales()
        .filter { $0.identifier.lowercased().hasPrefix(language.lowercased()) }
        .map { $0.identifier }
        .sorted()
      for id in [preferred] + variants {
        if SFSpeechRecognizer(locale: Locale(identifier: id))?.supportsOnDeviceRecognition == true {
          return id
        }
      }
      return nil
    }

    ExpoUIView(KhatmahRingView.self)
  }
}
