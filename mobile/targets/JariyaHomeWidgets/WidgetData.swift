import Foundation

/// What a widget shows from one moment on. The app writes the coming days' faces, already in the
/// Learner's language (src/features/widgets/faces.ts); the last one of a list claims nothing.
struct Face: Decodable {
  struct Row: Decodable {
    let name: String
    let time: String
    let on: Bool
  }
  struct Beads: Decodable {
    let total: Int
    let done: Int
  }

  /// Epoch milliseconds.
  let at: Double
  let label: String
  let title: String
  let detail: String
  let rows: [Row]?
  let beads: Beads?
  let bar: Double?
  let url: String

  var date: Date { Date(timeIntervalSince1970: at / 1000) }
}

struct Look: Decodable {
  struct Colours: Decodable {
    let fill: [String]
    let rim: [String]
    let rimWidth: Double
    let label: String
    let title: String
    let detail: String
    let on: String
    let off: String
  }

  let rtl: Bool
  let light: Colours
  let dark: Colours
}

enum WidgetData {
  private static let appGroup = "group.org.alameenfoundation.jariya"

  private static func read<T: Decodable>(_ part: String, as type: T.Type) -> T? {
    guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: "widgets.\(part)") else { return nil }
    return try? JSONDecoder().decode(type, from: Data(json.utf8))
  }

  static func look() -> Look? { read("look", as: Look.self) }

  /// Never empty: before the app has run once there is still something true to show.
  static func faces(_ part: String) -> [Face] {
    if let faces = read(part, as: [Face].self), !faces.isEmpty { return faces }
    return [neutral]
  }

  static var neutral: Face {
    Face(
      at: 0, label: "Jariya", title: String(localized: "openApp"), detail: "",
      rows: nil, beads: nil, bar: nil, url: "jariya://today")
  }
}
