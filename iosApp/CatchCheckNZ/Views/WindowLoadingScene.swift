import SwiftUI

/// What Home's best-window card and the Fishing windows screen show while windows are being found: one of six small
/// sea scenes, picked at random each time (never the same one twice in a row), over a caption that steps through what
/// the search compares. Android draws the same scenes (`WindowLoadingScene.kt`). With Reduce Motion on, the scene
/// holds still and only the caption changes. See docs/window-loading-scenes.md.
enum WindowLoadingScenes {
    static let count = 6
    @MainActor private static var last = -1

    /// 0 boat, 1 sonar, 2 hours, 3 lighthouse, 4 school of fish, 5 tide gauge.
    @MainActor static func pick() -> Int {
        var next = Int.random(in: 0..<(last < 0 ? count : count - 1))
        if last >= 0 && next >= last { next += 1 }
        last = next
        return next
    }
}

/// Picks the scene once for as long as the card is on screen.
@MainActor private final class WindowLoadingPick: ObservableObject {
    let scene = WindowLoadingScenes.pick()
    let start = Date()
}

/// What the search compares, one at a time; the boat scene's chips follow the first four.
private let captions = ["Reading the tides…", "Checking the wind…", "Measuring the waves…", "Lining up sunrise and sunset…", "Picking your best window…"]
private let chips = ["Tide", "Wind", "Waves", "Sun"]
private let captionSeconds: TimeInterval = 1.8
/// The moment a still scene shows: everything is in view and the hourly scan has found its best hours.
private let stillTime: CGFloat = 2.4

private extension Color {
    init(rgb: UInt32, opacity: Double = 1) {
        self.init(.sRGB, red: Double((rgb >> 16) & 0xFF) / 255, green: Double((rgb >> 8) & 0xFF) / 255,
                  blue: Double(rgb & 0xFF) / 255, opacity: opacity)
    }
}

/// The launch scene's colours (`LaunchScene.swift`), and a few of the scenes' own.
private enum Palette {
    static let night = Color(rgb: 0x0A1A3F)
    static let skyMid = Color(rgb: 0x163E80)
    static let dawn = Color(rgb: 0xF0A67E)
    static let waveBack = Color(rgb: 0x3E7BD6)
    static let waveMid = Color(rgb: 0x1F4FC4)
    static let water = Color(rgb: 0x0A2BB0)
    static let deep = Color(rgb: 0x061A7A)
    static let foam = Color(rgb: 0xBFE7F5)
    static let sunCore = Color(rgb: 0xFFE9C9)
    static let sunGlow = Color(rgb: 0xF9B783)
    static let sonar = Color(rgb: 0x7FE7C8)
    static let bobber = Color(rgb: 0xE8743B)
    static let rock = Color(rgb: 0x07122E)
    static let kelp = Color(rgb: 0x2E8B6E)
    static let hull = Color(rgb: 0xF4F1EA)
    static let cabin = Color(rgb: 0xDCE8FF)
    static let chipText = Color(rgb: 0xBFD3FF)
    static let beam = Color(rgb: 0xFFF1C9)
    static let moon = Color(rgb: 0xF2F6FF)
    static let crater = Color(rgb: 0xD5DEEF)
    static let bar = Color(rgb: 0x7FB4F0)
    static let lighthouseRed = Color(rgb: 0xD9443A)
    static let lantern = Color(rgb: 0xFFE6A8)
}

struct WindowLoadingCard: View {
    let detail: String
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @StateObject private var pick = WindowLoadingPick()

    var body: some View {
        ZStack(alignment: .bottomLeading) {
            TimelineView(.animation(paused: reduceMotion)) { timeline in
                Canvas { context, size in
                    let t = reduceMotion ? stillTime : CGFloat(timeline.date.timeIntervalSince(pick.start))
                    let painter = Painter(g: context, w: size.width, h: size.height, t: t)
                    switch pick.scene {
                    case 0: painter.boat()
                    case 1: painter.sonar()
                    case 2: painter.hours()
                    case 3: painter.lighthouse()
                    case 4: painter.school()
                    default: painter.tideGauge()
                    }
                    // A shade along the bottom keeps the caption readable over every scene.
                    let shade: CGFloat = 74
                    painter.rect(CGRect(x: 0, y: size.height - shade, width: size.width, height: shade),
                                 painter.vertical([.clear, Palette.night.opacity(0.8)], from: size.height - shade, to: size.height))
                }
            }
            TimelineView(.periodic(from: pick.start, by: captionSeconds)) { timeline in
                let step = Int(max(0, timeline.date.timeIntervalSince(pick.start)) / captionSeconds) % captions.count
                ZStack(alignment: .bottomLeading) {
                    if pick.scene == 0 {
                        HStack(spacing: 5) {
                            ForEach(Array(chips.enumerated()), id: \.offset) { index, name in
                                let on = index <= step
                                Text(name).font(.system(size: 11, weight: .medium))
                                    .foregroundStyle(on ? Palette.night : Palette.chipText)
                                    .padding(.horizontal, 8).padding(.vertical, 2)
                                    .background(Capsule().fill(on ? Palette.foam : .clear))
                                    .overlay(Capsule().stroke(on ? Palette.foam : .white.opacity(0.3), lineWidth: 0.6))
                            }
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(captions[step]).font(.callout.weight(.semibold)).foregroundStyle(.white).lineLimit(1)
                            .id(step).transition(.opacity)
                        Text(detail).font(.caption).foregroundStyle(Palette.foam).lineLimit(1)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .animation(reduceMotion ? nil : .easeInOut(duration: 0.35), value: step)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: 180)
        .background(Palette.night)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// Fixed star positions: share of width, share of the sky's height, radius, twinkle offset.
private let stars: [(x: CGFloat, y: CGFloat, r: CGFloat, offset: CGFloat)] = [
    (0.08, 0.14, 1.2, 0.0), (0.22, 0.40, 0.9, 0.8), (0.38, 0.10, 1.1, 1.9), (0.55, 0.30, 0.8, 2.7), (0.64, 0.08, 1.3, 3.5),
    (0.92, 0.22, 1.0, 4.2), (0.30, 0.62, 0.8, 5.0), (0.86, 0.55, 0.9, 5.7), (0.47, 0.50, 0.7, 1.3),
]
/// Fishing spots on the sonar (share of its diameter across and down); the fifth is the best one.
private let spots: [(x: CGFloat, y: CGFloat)] = [(0.30, 0.40), (0.70, 0.25), (0.20, 0.68), (0.80, 0.60), (0.58, 0.74), (0.45, 0.18), (0.86, 0.36)]
/// Each fish's place in the school: offset across, offset down and size.
private let schoolOfFish: [(x: CGFloat, y: CGFloat, length: CGFloat)] = [
    (0, 0, 19), (-9, 13, 15), (8, -13, 15), (-4, -3, 14), (12, 9, 13), (-12, -10, 14), (3, 17, 13), (-7, 6, 15), (9, -6, 13),
    (-3, 12, 14), (6, 3, 13), (-10, -15, 13),
]
/// Kelp strands: share of width and height.
private let kelp: [(x: CGFloat, tall: CGFloat)] = [(0.05, 92), (0.11, 70), (0.88, 98), (0.95, 66), (0.82, 54)]
private let tau = CGFloat.pi * 2

/// Draws the six scenes; the same shapes, sizes and timing as Android's `WindowLoadingScene.kt`.
private struct Painter {
    let g: GraphicsContext
    let w: CGFloat
    let h: CGFloat
    let t: CGFloat

    // MARK: Drawing helpers

    func rect(_ r: CGRect, _ shading: GraphicsContext.Shading) { g.fill(Path(r), with: shading) }
    func circle(_ c: CGPoint, _ r: CGFloat, _ shading: GraphicsContext.Shading) { g.fill(Path(ellipseIn: oval(c, r)), with: shading) }
    func ring(_ c: CGPoint, _ r: CGFloat, _ color: Color, _ width: CGFloat) { g.stroke(Path(ellipseIn: oval(c, r)), with: .color(color), lineWidth: width) }
    func oval(_ c: CGPoint, _ r: CGFloat) -> CGRect { CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2) }
    func line(_ a: CGPoint, _ b: CGPoint, _ color: Color, _ width: CGFloat, round: Bool = false, dash: [CGFloat] = []) {
        var path = Path(); path.move(to: a); path.addLine(to: b)
        g.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: round ? .round : .butt, dash: dash))
    }
    func polygon(_ points: [CGPoint], _ shading: GraphicsContext.Shading) {
        var path = Path(); path.addLines(points); path.closeSubpath(); g.fill(path, with: shading)
    }
    func vertical(_ colors: [Color], from: CGFloat, to: CGFloat) -> GraphicsContext.Shading {
        .linearGradient(Gradient(colors: colors), startPoint: CGPoint(x: 0, y: from), endPoint: CGPoint(x: 0, y: to))
    }
    func glow(_ c: CGPoint, _ r: CGFloat, _ stops: [Gradient.Stop]) -> GraphicsContext.Shading {
        .radialGradient(Gradient(stops: stops), center: c, startRadius: 0, endRadius: r)
    }
    /// The same painter, turned by `angle` about `pivot`.
    func turned(_ angle: Angle, about pivot: CGPoint) -> Painter {
        var c = g
        c.translateBy(x: pivot.x, y: pivot.y); c.rotate(by: angle); c.translateBy(x: -pivot.x, y: -pivot.y)
        return Painter(g: c, w: w, h: h, t: t)
    }

    func starField(bottom: CGFloat, strength: CGFloat = 1) {
        for star in stars {
            let twinkle = 0.35 + 0.5 * pow(sin(t * 1.7 + star.offset), 2)
            circle(CGPoint(x: star.x * w, y: star.y * bottom), star.r, .color(.white.opacity(twinkle * strength)))
        }
    }

    func dawnSky(horizon: CGFloat) {
        rect(CGRect(x: 0, y: 0, width: w, height: horizon + 2),
             .linearGradient(Gradient(stops: [.init(color: Palette.night, location: 0), .init(color: Palette.skyMid, location: 0.65),
                                              .init(color: Palette.dawn, location: 1)]),
                             startPoint: .zero, endPoint: CGPoint(x: 0, y: horizon)))
    }

    /// A band of sea whose top edge rolls along `baseline`.
    func swell(_ baseline: CGFloat, _ amplitude: CGFloat, _ wavelength: CGFloat, _ phase: CGFloat, _ shading: GraphicsContext.Shading) {
        var path = Path()
        path.move(to: CGPoint(x: 0, y: h))
        var x: CGFloat = 0
        while x <= w + 6 {
            path.addLine(to: CGPoint(x: x, y: baseline + amplitude * sin(x / wavelength * tau + phase)))
            x += 6
        }
        path.addLine(to: CGPoint(x: w, y: h))
        path.closeSubpath()
        g.fill(path, with: shading)
    }

    /// A small fish facing `heading` (radians, 0 = right), its tail swinging by `wag`.
    func fish(_ c: CGPoint, _ length: CGFloat, _ heading: CGFloat, _ color: Color, _ wag: CGFloat) {
        let p = turned(.radians(heading), about: c)
        p.g.fill(Path(ellipseIn: CGRect(x: c.x - length * 0.5, y: c.y - length * 0.22, width: length, height: length * 0.44)), with: .color(color))
        p.polygon([CGPoint(x: c.x - length * 0.38, y: c.y), CGPoint(x: c.x - length * 0.8, y: c.y - length * 0.28 + wag),
                   CGPoint(x: c.x - length * 0.8, y: c.y + length * 0.28 + wag)], .color(color))
        p.circle(CGPoint(x: c.x + length * 0.27, y: c.y - length * 0.05), length * 0.055, .color(Palette.night))
    }

    func bubbles(from: CGFloat, rise: CGFloat) {
        for i in 0..<5 {
            let q = (t * 0.18 + CGFloat(i) * 0.21).truncatingRemainder(dividingBy: 1)
            ring(CGPoint(x: w * (0.15 + CGFloat(i) * 0.18) + 4 * sin(q * 9 + CGFloat(i)), y: from - q * rise),
                 1.5 + CGFloat(i % 2), .white.opacity(0.5 * (1 - q)), 1)
        }
    }

    /// A four-pointed glint.
    func sparkle(_ c: CGPoint, _ r: CGFloat) {
        let i = r * 0.28
        polygon([CGPoint(x: c.x, y: c.y - r), CGPoint(x: c.x + i, y: c.y - i), CGPoint(x: c.x + r, y: c.y), CGPoint(x: c.x + i, y: c.y + i),
                 CGPoint(x: c.x, y: c.y + r), CGPoint(x: c.x - i, y: c.y + i), CGPoint(x: c.x - r, y: c.y), CGPoint(x: c.x - i, y: c.y - i)],
                .color(Palette.sunCore))
    }

    // MARK: Scenes

    /// A boat bobbing at dawn, its line running down to a float that dips now and then, and a fish swimming past below.
    func boat() {
        let horizon = h * 0.45
        dawnSky(horizon: horizon)
        starField(bottom: horizon * 0.6, strength: 0.6)
        let sun = CGPoint(x: w * 0.76, y: horizon)
        let sunRadius = 46 * (1 + 0.05 * sin(t * 1.3))
        circle(sun, sunRadius, glow(sun, sunRadius, [.init(color: Palette.sunCore, location: 0), .init(color: Palette.sunGlow, location: 0.4),
                                                     .init(color: Palette.dawn.opacity(0), location: 1)]))
        swell(horizon - 2, 3, w / 1.4, t * 0.9, .color(Palette.waveBack))

        let boat = CGPoint(x: w * 0.34, y: horizon + 6 + 4 * sin(t * 1.6))
        let tilt = 3.5 * sin(t * 1.6 + 0.6)
        let tilted = turned(.degrees(Double(tilt)), about: boat)
        tilted.polygon([CGPoint(x: boat.x - 26, y: boat.y - 6), CGPoint(x: boat.x + 26, y: boat.y - 6), CGPoint(x: boat.x + 18, y: boat.y + 6),
                        CGPoint(x: boat.x - 20, y: boat.y + 6)], .color(Palette.hull))
        tilted.rect(CGRect(x: boat.x - 26, y: boat.y - 8, width: 52, height: 3), .color(Palette.bobber))
        tilted.rect(CGRect(x: boat.x - 10, y: boat.y - 18, width: 12, height: 12), .color(Palette.cabin))
        tilted.line(CGPoint(x: boat.x + 8, y: boat.y - 8), CGPoint(x: boat.x + 34, y: boat.y - 32), Palette.cabin, 1.4, round: true)
        let angle = tilt / 180 * .pi
        let tip = CGPoint(x: boat.x + 34 * cos(angle) + 32 * sin(angle), y: boat.y + 34 * sin(angle) - 32 * cos(angle))
        let dip = pow(max(0, sin(t * 0.9)), 8) * 5
        let bob = CGPoint(x: w * 0.6, y: horizon + 14 + 3 * sin(t * 1.6 + 1) + dip)
        var cast = Path()
        cast.move(to: tip)
        cast.addCurve(to: CGPoint(x: bob.x, y: bob.y - 2), control1: CGPoint(x: tip.x + 20, y: tip.y), control2: CGPoint(x: bob.x - 4, y: tip.y + 4))
        g.stroke(cast, with: .color(.white.opacity(0.55)), lineWidth: 0.8)
        swell(horizon + 10, 5, w / 1.1, -t * 1.2 + 1.2, .color(Palette.waveMid))
        let floatCenter = CGPoint(x: bob.x, y: bob.y - 2)
        circle(floatCenter, 3.5, .color(.white))
        var top = g
        top.clip(to: Path(CGRect(x: bob.x - 4, y: bob.y - 6, width: 8, height: 4)))
        top.fill(Path(ellipseIn: oval(floatCenter, 3.5)), with: .color(Palette.bobber))
        swell(horizon + 24, 4, w / 0.9, t * 0.8 + 2.4, vertical([Palette.water, Palette.deep], from: horizon + 20, to: h))
        line(CGPoint(x: bob.x, y: bob.y + 2), CGPoint(x: bob.x, y: h * 0.7), .white.opacity(0.25), 1, dash: [2, 3])
        let swim = (t * 0.12).truncatingRemainder(dividingBy: 1)
        fish(CGPoint(x: -30 + swim * (w + 60), y: h * 0.64 + 5 * sin(t * 2)), 22, 0, Palette.foam, 2 * sin(t * 10))
        bubbles(from: h - 26, rise: 64)
    }

    /// A fish-finder sonar sweeping round, nearby spots pinging as the beam passes.
    func sonar() {
        rect(CGRect(x: 0, y: 0, width: w, height: h), vertical([Palette.water, Palette.deep], from: 0, to: h))
        let c = CGPoint(x: w / 2, y: h * 0.4)
        let radius = h * 0.34
        circle(c, radius, .color(Palette.night.opacity(0.35)))
        for i in 1...3 { ring(c, radius * CGFloat(i) / 3, Palette.foam.opacity(0.18), 1) }
        line(CGPoint(x: c.x - radius, y: c.y), CGPoint(x: c.x + radius, y: c.y), Palette.foam.opacity(0.14), 1)
        line(CGPoint(x: c.x, y: c.y - radius), CGPoint(x: c.x, y: c.y + radius), Palette.foam.opacity(0.14), 1)
        // A ring spreading out from the boat once a turn.
        let ping = (t * 1.5 / tau).truncatingRemainder(dividingBy: 1)
        ring(c, radius * ping, Palette.sonar.opacity(0.35 * (1 - ping)), 1.5)

        let sweep = (t * 1.5).truncatingRemainder(dividingBy: tau)
        circle(c, radius, .conicGradient(Gradient(stops: [.init(color: Palette.sonar.opacity(0), location: 0),
                                                         .init(color: Palette.sonar.opacity(0), location: 0.72),
                                                         .init(color: Palette.sonar.opacity(0.38), location: 1)]),
                                         center: c, angle: .radians(Double(sweep))))
        line(c, CGPoint(x: c.x + radius * cos(sweep), y: c.y + radius * sin(sweep)), Palette.sonar, 1.5, round: true)
        for (i, spot) in spots.enumerated() {
            let p = CGPoint(x: c.x - radius + spot.x * 2 * radius * 0.95, y: c.y - radius + spot.y * 2 * radius * 0.95)
            let bearing = (atan2(p.y - c.y, p.x - c.x) + tau).truncatingRemainder(dividingBy: tau)
            let behind = (sweep - bearing + tau).truncatingRemainder(dividingBy: tau)
            let lit = max(0, 1 - behind / 2.2)
            if lit > 0 { ring(p, 3 + (1 - lit) * 10, Palette.sonar.opacity(lit * 0.8), 1) }
            let best = i == 4
            circle(p, best ? 3.5 : 2.5, .color(best && lit > 0.2 ? Palette.sunGlow.opacity(0.5 + lit / 2) : Palette.foam.opacity(0.25 + lit * 0.75)))
        }
        circle(c, 3, .color(.white))
    }

    /// The day's hours as bars rippling like a forecast chart, a scanner sweeping across, and the best hours turning gold.
    func hours() {
        rect(CGRect(x: 0, y: 0, width: w, height: h), vertical([Palette.night, Palette.skyMid], from: 0, to: h))
        let n = 16, best = 10
        let pad: CGFloat = 16
        let barWidth = (w - pad * 2) / CGFloat(n)
        let base = h * 0.64
        let tallest = base - 26
        let scan = pad + (t * 0.35).truncatingRemainder(dividingBy: 1.25) * (w - pad * 2)
        let found = scan > pad + CGFloat(best) * barWidth
        line(CGPoint(x: pad, y: base + 3), CGPoint(x: w - pad, y: base + 3), Palette.foam.opacity(0.25), 1)
        for i in 0..<n {
            let x = CGFloat(i)
            let boost: CGFloat = (best..<best + 3).contains(i) ? 0.25 : 0
            let value = 0.35 + 0.28 * sin(x * 0.7 + t * 1.4) + 0.18 * sin(x * 1.9 - t) + boost
            let height = max(8, min(1, value) * tallest)
            let left = pad + x * barWidth + 2
            let near = max(0, 1 - abs(left + barWidth / 2 - scan) / 30)
            let color = found && boost > 0 ? Palette.sunGlow : Palette.bar.opacity(0.45 + near * 0.5)
            g.fill(Path(roundedRect: CGRect(x: left, y: base - height, width: barWidth - 4, height: height), cornerRadius: 3), with: .color(color))
        }
        if found {
            let left = pad + CGFloat(best) * barWidth - 1
            g.stroke(Path(roundedRect: CGRect(x: left, y: 14, width: barWidth * 3 + 2, height: base - 8), cornerRadius: 6),
                     with: .color(Palette.sunCore), lineWidth: 1.5)
            sparkle(CGPoint(x: left + barWidth * 1.5, y: 14), 4 + 1.5 * sin(t * 6))
        }
        if scan < w - pad {
            rect(CGRect(x: scan - 12, y: 10, width: 24, height: base - 4), .color(Palette.foam.opacity(0.16)))
            rect(CGRect(x: scan - 0.75, y: 10, width: 1.5, height: base - 4), .color(Palette.foam))
        }
    }

    /// A lighthouse on a headland at night, its beam turning across the sea under a full moon.
    func lighthouse() {
        let horizon = h * 0.56
        rect(CGRect(x: 0, y: 0, width: w, height: horizon + 2), vertical([Palette.night, Palette.skyMid], from: 0, to: horizon))
        starField(bottom: horizon)
        let moon = CGPoint(x: w * 0.84, y: h * 0.2)
        circle(moon, 26, glow(moon, 26, [.init(color: Palette.foam.opacity(0.35), location: 0), .init(color: Palette.foam.opacity(0), location: 1)]))
        circle(moon, 9, .color(Palette.moon))
        circle(CGPoint(x: moon.x - 3, y: moon.y - 2), 2, .color(Palette.crater))
        circle(CGPoint(x: moon.x + 3, y: moon.y + 3), 1.4, .color(Palette.crater))

        let tower = w * 0.17
        let lamp = CGPoint(x: tower, y: horizon - 58)
        // The beam turns: long when it points across the sea, a flash when it faces us.
        let turn = t * 1.1
        let reach = sin(turn)
        let direction: CGFloat = reach >= 0 ? 1 : -1
        let length = abs(reach) * w * 1.05
        if length > 4 {
            let end = lamp.x + direction * length
            polygon([CGPoint(x: lamp.x, y: lamp.y - 2), CGPoint(x: end, y: lamp.y - 16 * abs(reach)), CGPoint(x: end, y: lamp.y + 24 * abs(reach)),
                     CGPoint(x: lamp.x, y: lamp.y + 2)],
                    .linearGradient(Gradient(colors: [Palette.beam.opacity(0.55), Palette.beam.opacity(0)]),
                                    startPoint: CGPoint(x: lamp.x, y: 0), endPoint: CGPoint(x: end, y: 0)))
        }
        swell(horizon - 2, 2.5, w / 1.3, t * 0.7, .color(Palette.waveMid))
        swell(horizon + 10, 4, w / 0.95, -t * 0.9 + 1, vertical([Palette.water, Palette.deep], from: horizon, to: h))
        // The moon and the beam glinting on the water.
        for i in 0..<5 {
            let y = horizon + 8 + CGFloat(i) * 7
            let half = (14 - CGFloat(i) * 2) * (0.7 + 0.3 * sin(t * 2 + CGFloat(i)))
            line(CGPoint(x: moon.x - half, y: y), CGPoint(x: moon.x + half, y: y), Palette.moon.opacity(0.35 * (1 - CGFloat(i) / 6)), 2, round: true)
        }
        if reach > 0.2 {
            let x = lamp.x + length * 0.75
            line(CGPoint(x: x - 26, y: horizon + 6), CGPoint(x: x + 26, y: horizon + 6), Palette.beam.opacity(0.4 * reach), 2, round: true)
        }
        // Headland, tower and lamp.
        var headland = Path()
        headland.move(to: CGPoint(x: 0, y: horizon - 14))
        headland.addCurve(to: CGPoint(x: w * 0.34, y: horizon + 6), control1: CGPoint(x: w * 0.08, y: horizon - 24), control2: CGPoint(x: w * 0.24, y: horizon - 22))
        headland.addLine(to: CGPoint(x: w * 0.40, y: h)); headland.addLine(to: CGPoint(x: 0, y: h)); headland.closeSubpath()
        g.fill(headland, with: .color(Palette.rock))
        let baseY = horizon - 18
        polygon([CGPoint(x: tower - 8, y: baseY), CGPoint(x: tower + 8, y: baseY), CGPoint(x: tower + 5.5, y: lamp.y + 6),
                 CGPoint(x: tower - 5.5, y: lamp.y + 6)], .color(Palette.hull))
        rect(CGRect(x: tower - 7.4, y: baseY - 14, width: 14.8, height: 6), .color(Palette.lighthouseRed))
        rect(CGRect(x: tower - 6.4, y: baseY - 28, width: 12.8, height: 6), .color(Palette.lighthouseRed))
        let facing = pow(max(0, cos(turn)), 3)
        let lampGlow = 8 + 22 * facing
        circle(lamp, lampGlow, glow(lamp, lampGlow, [.init(color: Palette.beam.opacity(0.9), location: 0), .init(color: Palette.beam.opacity(0), location: 1)]))
        rect(CGRect(x: tower - 4, y: lamp.y - 3, width: 8, height: 8), .color(Palette.lantern))
        polygon([CGPoint(x: tower - 6, y: lamp.y - 3), CGPoint(x: tower + 6, y: lamp.y - 3), CGPoint(x: tower, y: lamp.y - 10)], .color(Palette.rock))
    }

    /// Underwater: sunbeams through the surface, kelp swaying, a lure dangling and a school of fish weaving a figure of eight.
    func school() {
        rect(CGRect(x: 0, y: 0, width: w, height: h),
             .linearGradient(Gradient(stops: [.init(color: Palette.waveBack, location: 0), .init(color: Palette.water, location: 0.45),
                                              .init(color: Palette.deep, location: 1)]),
                             startPoint: .zero, endPoint: CGPoint(x: 0, y: h)))
        for i in 0..<4 {
            let k = CGFloat(i)
            let x = w * (0.12 + k * 0.26) + 10 * sin(t * 0.5 + k)
            polygon([CGPoint(x: x, y: 0), CGPoint(x: x + 26, y: 0), CGPoint(x: x + 70, y: h), CGPoint(x: x + 30, y: h)],
                    .color(.white.opacity(0.07 + 0.05 * sin(t * 0.8 + k * 1.7))))
        }
        line(CGPoint(x: 0, y: 3), CGPoint(x: w, y: 3), Palette.foam.opacity(0.35), 2)

        // The lure on its line.
        let lure = CGPoint(x: w * 0.72 + 4 * sin(t * 0.9), y: h * 0.3 + 6 * sin(t * 1.3))
        line(CGPoint(x: w * 0.72, y: 0), lure, .white.opacity(0.45), 0.8)
        let wobble = turned(.degrees(Double(18 * sin(t * 3))), about: lure)
        wobble.g.fill(Path(ellipseIn: CGRect(x: lure.x - 3, y: lure.y, width: 6, height: 11)), with: .color(Palette.sunGlow))
        wobble.g.fill(Path(ellipseIn: CGRect(x: lure.x - 1.5, y: lure.y + 6, width: 3, height: 4)), with: .color(Palette.bobber))

        // The school follows its leader round a figure of eight; the leader is gold.
        let c = CGPoint(x: w / 2, y: h * 0.4)
        let across = w * 0.3, down = h * 0.2
        for (i, member) in schoolOfFish.enumerated() {
            let p = t * 0.7 - CGFloat(i) * 0.045
            let x = c.x + across * sin(p) + member.x
            let y = c.y + down * sin(2 * p) + member.y
            let heading = atan2(down * 2 * cos(2 * p), across * cos(p))
            fish(CGPoint(x: x, y: y), member.length, heading,
                 i == 0 ? Palette.sunGlow : Palette.foam.opacity(0.75 + 0.25 * sin(CGFloat(i))), 1.5 * sin(t * 12 + CGFloat(i)))
        }

        // Kelp swaying up from the bottom on both sides.
        for (i, strand) in kelp.enumerated() {
            var path = Path()
            path.move(to: CGPoint(x: w * strand.x, y: h))
            for seg in 1...8 {
                let k = CGFloat(seg) / 8
                path.addLine(to: CGPoint(x: w * strand.x + sin(t * 1.2 + CGFloat(i) + CGFloat(seg) * 0.45) * k * 10, y: h - k * strand.tall))
            }
            g.stroke(path, with: .color(Palette.kelp.opacity(0.85)), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
        }
        bubbles(from: h - 30, rise: 90)
    }

    /// A round tide gauge filling and draining as the moon circles it, with a ring turning round the rim.
    func tideGauge() {
        rect(CGRect(x: 0, y: 0, width: w, height: h), vertical([Palette.night, Palette.skyMid], from: 0, to: h))
        starField(bottom: h * 0.8)
        let c = CGPoint(x: w / 2, y: h * 0.4)
        let radius = h * 0.29
        let orbit = t * 0.5
        let moon = CGPoint(x: c.x + w * 0.3 * cos(orbit), y: c.y - h * 0.24 * sin(orbit))
        let moonSize = 7 * (1 - 0.15 * sin(orbit))
        func drawMoon() {
            circle(moon, moonSize * 3, glow(moon, moonSize * 3, [.init(color: Palette.foam.opacity(0.3), location: 0), .init(color: Palette.foam.opacity(0), location: 1)]))
            circle(moon, moonSize, .color(Palette.moon))
        }
        if sin(orbit) > 0 { drawMoon() }

        // High water twice for each turn of the moon.
        let level = 0.5 + 0.2 * cos(2 * orbit)
        var inside = g
        inside.clip(to: Path(ellipseIn: oval(c, radius)))
        let gauge = Painter(g: inside, w: w, h: h, t: t)
        gauge.circle(c, radius, .color(Palette.night.opacity(0.7)))
        let surface = c.y + radius - level * 2 * radius
        gauge.swell(surface - 2, 4, radius * 1.2, t * 2, .color(Palette.waveMid))
        gauge.swell(surface + 3, 4, radius * 0.9, -t * 2.4 + 1, vertical([Palette.waveBack, Palette.water], from: surface, to: c.y + radius))
        for i in 0..<4 {
            let k = CGFloat(i)
            let q = (t * 0.3 + k * 0.27).truncatingRemainder(dividingBy: 1)
            let bottom = c.y + radius - 6
            gauge.ring(CGPoint(x: c.x - radius * 0.4 + k * radius * 0.26 + 3 * sin(q * 8 + k), y: bottom - q * (bottom - surface)), 1.8,
                       .white.opacity(0.5 * (1 - q)), 1)
        }
        ring(c, radius, Palette.foam.opacity(0.4), 2)
        for i in 0..<24 {
            let a = CGFloat(i) / 24 * tau
            let outer = radius + 9
            let inner = outer - (i % 6 == 0 ? 5 : 3)
            line(CGPoint(x: c.x + inner * cos(a), y: c.y + inner * sin(a)), CGPoint(x: c.x + outer * cos(a), y: c.y + outer * sin(a)),
                 Palette.foam.opacity(i % 6 == 0 ? 0.6 : 0.3), 1)
        }
        var arc = Path()
        arc.addRelativeArc(center: c, radius: radius + 15, startAngle: .degrees(Double((t * 120).truncatingRemainder(dividingBy: 360))), delta: .degrees(70))
        g.stroke(arc, with: .color(Palette.sonar), style: StrokeStyle(lineWidth: 3, lineCap: .round))
        if sin(orbit) <= 0 { drawMoon() }
    }
}
