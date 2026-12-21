// Quran Lock self-lock: what the block screen says. Copy and colours come from
// the app (Interface Language and theme) through the App Group. No Quran text.
import ManagedSettings
import ManagedSettingsUI
import UIKit

class ShieldConfigurationExtension: ShieldConfigurationDataSource {
  override func configuration(shielding application: Application) -> ShieldConfiguration {
    make()
  }

  override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
    make()
  }

  override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
    make()
  }

  override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
    make()
  }

  private func make() -> ShieldConfiguration {
    let store = LockStore()
    let copy = store.copy
    let colors = store.colors
    let state = store.state
    let now = LockNow.current()
    let left = LockRules.unlocksLeft(state, now)

    func text(_ key: String, _ fallback: String) -> String {
      if let value = copy[key], !value.isEmpty { return value }
      return fallback
    }

    let secondary: String
    if left == 0 {
      secondary = text("noneLeft", "No early unlocks left today")
    } else if LockRules.isWaiting(state, now) {
      secondary = text("wait", "Wait 30 seconds, then tap again")
    } else {
      secondary = text("early\(left)", "Open for 15 minutes")
    }
    // A Child Device has no Early unlock: the Parent Override takes its place (no second button).
    let secondaryLabel: ShieldConfiguration.Label? = state.mode == "child"
      ? nil
      : ShieldConfiguration.Label(
        text: secondary, color: color(colors["secondaryText"]) ?? .secondaryLabel)
    let subtitle = store.notificationsAllowed
      ? text("subtitleLocked", "Read today's Daily Portion in Jariya to open your apps.")
      : text("subtitleNoNotifications", "Open Jariya and read today's Daily Portion to open your apps.")

    return ShieldConfiguration(
      backgroundBlurStyle: nil,
      backgroundColor: color(colors["background"]),
      icon: nil,
      title: ShieldConfiguration.Label(
        text: text("title", "Quran first"), color: color(colors["title"]) ?? .label),
      subtitle: ShieldConfiguration.Label(
        text: subtitle, color: color(colors["subtitle"]) ?? .secondaryLabel),
      primaryButtonLabel: ShieldConfiguration.Label(
        text: text("primary", "Open Jariya"), color: color(colors["primaryText"]) ?? .white),
      primaryButtonBackgroundColor: color(colors["primaryBg"]),
      secondaryButtonLabel: secondaryLabel)
  }

  private func color(_ hex: String?) -> UIColor? {
    guard var s = hex?.trimmingCharacters(in: .whitespaces), s.hasPrefix("#") else { return nil }
    s.removeFirst()
    guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
    return UIColor(
      red: CGFloat((v >> 16) & 0xFF) / 255,
      green: CGFloat((v >> 8) & 0xFF) / 255,
      blue: CGFloat(v & 0xFF) / 255,
      alpha: 1)
  }
}
