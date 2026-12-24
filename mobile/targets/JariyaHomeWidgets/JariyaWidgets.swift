import SwiftUI
import WidgetKit

@main
struct JariyaWidgets: WidgetBundle {
  var body: some Widget {
    PrayerWidget()
    AdhkarWidget()
    PortionWidget()
  }
}

struct PrayerWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "prayer", provider: FaceProvider(part: "prayer")) { FaceView(entry: $0) }
      .configurationDisplayName("prayerName")
      .description("prayerAbout")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

struct AdhkarWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "adhkar", provider: FaceProvider(part: "adhkar")) { FaceView(entry: $0) }
      .configurationDisplayName("adhkarName")
      .description("adhkarAbout")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

struct PortionWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "portion", provider: FaceProvider(part: "portion")) { FaceView(entry: $0) }
      .configurationDisplayName("portionName")
      .description("portionAbout")
      .supportedFamilies([.systemSmall, .systemMedium])
  }
}
