import SwiftUI
import WidgetKit

extension Color {
  /// "#RRGGBB", as the app writes every widget colour.
  init(hex: String) {
    let value = UInt64(hex.dropFirst(), radix: 16) ?? 0
    self.init(
      .sRGB,
      red: Double((value >> 16) & 0xFF) / 255,
      green: Double((value >> 8) & 0xFF) / 255,
      blue: Double(value & 0xFF) / 255)
  }
}

/// The Today card's gloss: the washed fill and the lit metal rim, or the system's own colours
/// before the app has run once.
private struct GlossBackground: View {
  let colours: Look.Colours?

  var body: some View {
    if let colours {
      ZStack {
        LinearGradient(colors: colours.fill.map(Color.init(hex:)), startPoint: .top, endPoint: .bottom)
        ContainerRelativeShape().strokeBorder(
          LinearGradient(colors: colours.rim.map(Color.init(hex:)), startPoint: .topLeading, endPoint: .bottomTrailing),
          lineWidth: colours.rimWidth)
      }
    } else {
      Color(uiColor: .systemBackground)
    }
  }
}

/// The bead string, or the bar of the portion. Drawn left to right and turned round for Arabic.
private struct Meter: View {
  let face: Face
  let on: Color
  let off: Color
  let rtl: Bool

  var body: some View {
    Canvas { context, size in
      if let beads = face.beads, beads.total > 0 {
        let step = min(10, size.width / CGFloat(beads.total))
        let bead = min(size.height, step * 0.7)
        for index in 0..<beads.total {
          let rect = CGRect(x: CGFloat(index) * step, y: (size.height - bead) / 2, width: bead, height: bead)
          context.fill(Path(ellipseIn: rect), with: .color(index < beads.done ? on : off))
        }
      } else if let bar = face.bar {
        let track = CGRect(origin: .zero, size: size)
        context.fill(Path(roundedRect: track, cornerRadius: size.height / 2), with: .color(off))
        if bar > 0 {
          let read = CGRect(x: 0, y: 0, width: max(size.height, size.width * bar), height: size.height)
          context.fill(Path(roundedRect: read, cornerRadius: size.height / 2), with: .color(on))
        }
      }
    }
    .frame(height: 7)
    .scaleEffect(x: rtl ? -1 : 1)
    .accessibilityHidden(true)
  }
}

struct FaceView: View {
  let entry: FaceEntry

  var body: some View {
    if #available(iOS 17.0, *) {
      BackgroundAwareFace(entry: entry)
    } else {
      FaceBody(entry: entry, bare: false)
    }
  }
}

/// StandBy and tinted home screens take the card's background away. The Learner's colours were
/// chosen for that card, so without it the system's own colours are used.
@available(iOS 17.0, *)
private struct BackgroundAwareFace: View {
  @Environment(\.showsWidgetContainerBackground) private var showsBackground
  let entry: FaceEntry

  var body: some View { FaceBody(entry: entry, bare: !showsBackground) }
}

private struct FaceBody: View {
  @Environment(\.colorScheme) private var scheme
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode
  let entry: FaceEntry
  let bare: Bool

  private var colours: Look.Colours? {
    if bare || mode != .fullColor { return nil }
    return scheme == .dark ? entry.look?.dark : entry.look?.light
  }
  private var rtl: Bool { entry.look?.rtl ?? false }
  private var spoken: String {
    [entry.face.label, entry.face.title, entry.face.detail].filter { !$0.isEmpty }.joined(separator: ", ")
  }

  var body: some View {
    placed
      .widgetURL(URL(string: entry.face.url))
      .environment(\.layoutDirection, rtl ? .rightToLeft : .leftToRight)
      // The widget cannot grow with the text, so the largest sizes stop where the words still fit.
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }

  @ViewBuilder private var placed: some View {
    switch family {
    case .accessoryInline:
      Text("\(entry.face.title) \(entry.face.detail)")
    case .accessoryRectangular:
      backed(lockScreen)
    default:
      backed(card)
    }
  }

  @ViewBuilder private func backed(_ content: some View) -> some View {
    let isCard = family != .accessoryRectangular
    if #available(iOS 17.0, *) {
      content.containerBackground(for: .widget) {
        if isCard { GlossBackground(colours: colours) }
      }
    } else if isCard {
      content.padding(16).background(GlossBackground(colours: colours))
    } else {
      content
    }
  }

  private var lockScreen: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(entry.face.label).font(.caption2).lineLimit(1)
      Text(entry.face.title).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
      if !entry.face.detail.isEmpty {
        Text(entry.face.detail).font(.caption).lineLimit(1).minimumScaleFactor(0.7)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
  }

  private var card: some View {
    let face = entry.face
    return VStack(alignment: .leading, spacing: 4) {
      Text(face.label)
        .font(.caption.weight(.medium))
        .foregroundColor(colours.map { Color(hex: $0.label) } ?? .secondary)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Spacer(minLength: 0)
      Text(face.title)
        .font(.title2.weight(.semibold))
        .foregroundColor(colours.map { Color(hex: $0.title) } ?? .primary)
        .lineLimit(2)
        .minimumScaleFactor(0.6)
      if !face.detail.isEmpty {
        Text(face.detail)
          .font(.subheadline.weight(.medium))
          .foregroundColor(colours.map { Color(hex: $0.detail) } ?? .secondary)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
      }
      if face.beads != nil || face.bar != nil {
        Meter(
          face: face,
          on: colours.map { Color(hex: $0.on) } ?? .primary,
          off: colours.map { Color(hex: $0.off) } ?? .secondary,
          rtl: rtl)
          .padding(.top, 4)
      }
      if family == .systemMedium, let rows = face.rows { times(rows) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
  }

  private func times(_ rows: [Face.Row]) -> some View {
    HStack(spacing: 6) {
      ForEach(rows, id: \.name) { row in
        VStack(spacing: 1) {
          Text(row.name).font(.caption2)
          Text(row.time).font(.caption2.weight(row.on ? .bold : .regular))
        }
        .foregroundColor(colours.map { Color(hex: row.on ? $0.detail : $0.label) } ?? .secondary)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .frame(maxWidth: .infinity)
      }
    }
    .padding(.top, 6)
  }
}
