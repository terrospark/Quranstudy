import ExpoModulesCore
import WidgetKit

/// Saves what the widgets draw where their extension (targets/JariyaHomeWidgets) can read it.
public final class JariyaWidgetsModule: Module {
  private static let appGroup = "group.org.alameenfoundation.jariya"

  public func definition() -> ModuleDefinition {
    Name("JariyaWidgets")

    Function("update") { (parts: [String: String]) in
      guard let shared = UserDefaults(suiteName: Self.appGroup) else { return }
      for (part, json) in parts {
        shared.set(json, forKey: "widgets.\(part)")
      }
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}
