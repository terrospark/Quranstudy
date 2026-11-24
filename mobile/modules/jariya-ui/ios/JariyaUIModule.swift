import ExpoModulesCore
import ExpoUI

public final class JariyaUIModule: Module {
  public func definition() -> ModuleDefinition {
    Name("JariyaUI")

    ExpoUIView(KhatmahRingView.self)
  }
}
