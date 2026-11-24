import SwiftUI
import ExpoModulesCore
import ExpoUI

/// Props for the khatmah ring: one fraction (0-1) per juz plus the theme colours and the centre text.
public final class KhatmahRingViewProps: UIBaseViewProps {
  @Field var juz: [Double] = []
  @Field var size: Double = 232
  @Field var gold: Color = Color(red: 0.84, green: 0.70, blue: 0.40)
  @Field var goldDeep: Color = Color(red: 0.60, green: 0.44, blue: 0.12)
  @Field var track: Color = Color.gray.opacity(0.18)
  @Field var ink: Color = Color.primary
  @Field var muted: Color = Color.secondary
  @Field var title: String = ""
  @Field var caption: String = ""
  @Field var label: String = ""
  @Field var reduceMotion: Bool = false
}

private let segments = 30
private let segmentGap = 2.6 // degrees between juz

/// One juz arc, clockwise from 12 o'clock, drawn up to `progress` of its span.
private struct JuzArc: Shape {
  let index: Int
  var progress: Double

  var animatableData: Double {
    get { progress }
    set { progress = newValue }
  }

  func path(in rect: CGRect) -> Path {
    let span = 360.0 / Double(segments)
    let start = -90.0 + Double(index) * span + segmentGap / 2
    let sweep = (span - segmentGap) * max(0, min(1, progress))
    var p = Path()
    guard sweep > 0.01 else { return p }
    p.addArc(
      center: CGPoint(x: rect.midX, y: rect.midY),
      radius: min(rect.width, rect.height) / 2,
      startAngle: .degrees(start),
      endAngle: .degrees(start + sweep),
      clockwise: false
    )
    return p
  }
}

/// The eight-pointed star (two squares a quarter-turn apart, the rub' el hizb outline).
private struct OctaStar: Shape {
  func path(in rect: CGRect) -> Path {
    let c = CGPoint(x: rect.midX, y: rect.midY)
    let outer = min(rect.width, rect.height) / 2
    let inner = outer * 0.765
    var p = Path()
    for i in 0..<16 {
      let r = i.isMultiple(of: 2) ? outer : inner
      let a = Double(i) * .pi / 8 - .pi / 2
      let pt = CGPoint(x: c.x + r * CGFloat(cos(a)), y: c.y + r * CGFloat(sin(a)))
      if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
    }
    p.closeSubpath()
    return p
  }
}

/// Haptic when another juz completes, on iOS 17 and later.
private struct CompletionFeedback: ViewModifier {
  let complete: Int
  func body(content: Content) -> some View {
    if #available(iOS 17.0, *) {
      content.sensoryFeedback(.success, trigger: complete) { old, new in new > old }
    } else {
      content
    }
  }
}

public struct KhatmahRingView: ExpoSwiftUI.View {
  @ObservedObject public var props: KhatmahRingViewProps
  @State private var shown: [Double] = Array(repeating: 0, count: segments)

  public init(props: KhatmahRingViewProps) {
    self.props = props
  }

  private var values: [Double] {
    (0..<segments).map { i in i < props.juz.count ? max(0, min(1, props.juz[i])) : 0 }
  }

  private var completeCount: Int { values.filter { $0 >= 0.999 }.count }

  public var body: some View {
    let size = CGFloat(props.size)
    let stroke = size * 0.06
    let ringSize = size - stroke * 2.4

    TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: props.reduceMotion)) { timeline in
      let t = props.reduceMotion ? 0 : timeline.date.timeIntervalSinceReferenceDate
      // A slow sweep of light around the gold, one turn every 12 seconds.
      let sheen = Angle.degrees((t.truncatingRemainder(dividingBy: 12)) / 12 * 360)
      let goldSweep = AngularGradient(
        gradient: Gradient(colors: [props.goldDeep, props.gold, props.gold.opacity(0.75), Color.white.opacity(0.9), props.gold, props.goldDeep]),
        center: .center,
        angle: sheen
      )

      ZStack {
        // Faint eight-pointed star behind the count.
        OctaStar()
          .stroke(props.gold.opacity(0.35), lineWidth: 1.2)
          .frame(width: ringSize * 0.62, height: ringSize * 0.62)
        OctaStar()
          .stroke(props.gold.opacity(0.18), lineWidth: 1)
          .rotationEffect(.degrees(22.5))
          .frame(width: ringSize * 0.62, height: ringSize * 0.62)

        // Tracks, then the gold fill for each juz.
        ForEach(0..<segments, id: \.self) { i in
          JuzArc(index: i, progress: 1)
            .stroke(props.track, style: StrokeStyle(lineWidth: stroke, lineCap: .butt))
            .frame(width: ringSize, height: ringSize)
          JuzArc(index: i, progress: shown[i])
            .stroke(goldSweep, style: StrokeStyle(lineWidth: stroke, lineCap: .butt))
            .frame(width: ringSize, height: ringSize)
        }

        // A small gold star on the rim of every completed juz.
        ForEach(0..<segments, id: \.self) { i in
          if shown[i] >= 0.999 {
            let angle = (Double(i) + 0.5) * (360.0 / Double(segments))
            OctaStar()
              .fill(goldSweep)
              .overlay(OctaStar().stroke(props.goldDeep.opacity(0.6), lineWidth: 0.6))
              .frame(width: stroke * 1.25, height: stroke * 1.25)
              .offset(y: -(ringSize / 2 + stroke * 1.05))
              .rotationEffect(.degrees(angle))
              .transition(.scale.combined(with: .opacity))
          }
        }

        VStack(spacing: 2) {
          Text(props.title)
            .font(.system(size: size * 0.15, weight: .semibold, design: .serif))
            .foregroundColor(props.ink)
            .monospacedDigit()
          Text(props.caption)
            .font(.system(size: size * 0.058, weight: .medium))
            .foregroundColor(props.muted)
            .multilineTextAlignment(.center)
        }
        .frame(width: ringSize * 0.55)
      }
      .frame(width: size, height: size)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(props.label)
    .modifier(CompletionFeedback(complete: completeCount))
    .onAppear { reveal(values) }
    .onChange(of: props.juz) { _ in reveal(values) }
  }

  /// Fills the juz one after another, so the ring sweeps round once on appear.
  private func reveal(_ target: [Double]) {
    if props.reduceMotion {
      shown = target
      return
    }
    for i in 0..<segments {
      withAnimation(.spring(response: 0.7, dampingFraction: 0.86).delay(Double(i) * 0.035)) {
        shown[i] = target[i]
      }
    }
  }
}
