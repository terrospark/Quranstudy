import WidgetKit

struct FaceEntry: TimelineEntry {
  let date: Date
  let face: Face
  let look: Look?
}

struct FaceProvider: TimelineProvider {
  /// The part of the stored data this widget draws: "prayer", "adhkar" or "portion".
  let part: String

  func placeholder(in context: Context) -> FaceEntry {
    FaceEntry(date: Date(), face: WidgetData.neutral, look: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (FaceEntry) -> Void) {
    completion(entries(from: Date())[0])
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<FaceEntry>) -> Void) {
    // The last face claims nothing, so there is nothing to ask for until the app writes again.
    completion(Timeline(entries: entries(from: Date()), policy: .never))
  }

  /// The face that holds now, then each later one at its own moment.
  private func entries(from now: Date) -> [FaceEntry] {
    let look = WidgetData.look()
    let faces = WidgetData.faces(part)
    let current = faces.lastIndex { $0.date <= now } ?? 0
    return faces[current...].enumerated().map { index, face in
      FaceEntry(date: index == 0 ? now : face.date, face: face, look: look)
    }
  }
}
