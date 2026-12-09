import SwiftUI

/// What Home's best-window card and the Fishing windows screen show while windows are being found: a card like the
/// others on the page, with one of six small sea scenes drawn as light line art in the app's blue (picked at random each
/// time, never the same one twice in a row), a thin progress line, and a caption that steps through what the search
/// compares. It follows light and dark mode. Android draws the same scenes (`WindowLoadingScene.kt`). With Reduce Motion
/// on, the scene holds still and only the caption changes. See docs/window-loading-scenes.md.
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

/// What the search compares, one at a time.
private let captions = ["Reading the tides…", "Checking the wind…", "Measuring the waves…", "Lining up sunrise and sunset…", "Picking your best window…"]
private let captionSeconds: TimeInterval = 1.8
/// The moment a still scene shows: everything is in view and the hourly scan has found its best hours.
private let stillTime: CGFloat = 2.4
private let tau = CGFloat.pi * 2

private extension Color {
    init(rgb: UInt32) {
        self.init(.sRGB, red: Double((rgb >> 16) & 0xFF) / 255, green: Double((rgb >> 8) & 0xFF) / 255, blue: Double(rgb & 0xFF) / 255)
    }
}

/// The few colours the scenes draw with: the app's own, so the card sits with the others. Android: `sceneInk()`.
private struct Ink {
    let backdrop: Color, accent: Color, ink: Color, good: Color, warm: Color, surface: Color
    init(dark: Bool) {
        if dark {
            backdrop = Color(rgb: 0x1E2A40); accent = Color(rgb: 0x6197F5); ink = Color(rgb: 0xEAF1FC)
            good = Color(rgb: 0x7FD39A); warm = Color(rgb: 0xF0B48C); surface = Color(rgb: 0x172235)
        } else {
            backdrop = Color(rgb: 0xF3F6FD); accent = Color(rgb: 0x2867D9); ink = Color(rgb: 0x17263F)
            good = Color(rgb: 0x3FA35B); warm = Color(rgb: 0xF4C9A8); surface = .white
        }
    }
}

struct WindowLoadingCard: View {
    let detail: String
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme
    @StateObject private var pick = WindowLoadingPick()

    var body: some View {
        let ink = Ink(dark: colorScheme == .dark)
        VStack(alignment: .leading, spacing: 0) {
            TimelineView(.animation(paused: reduceMotion)) { timeline in
                let t = reduceMotion ? stillTime : CGFloat(timeline.date.timeIntervalSince(pick.start))
                WindowLoadingArt(scene: pick.scene, t: t, ink: ink, moving: !reduceMotion)
            }
            TimelineView(.periodic(from: pick.start, by: captionSeconds)) { timeline in
                let step = Int(max(0, timeline.date.timeIntervalSince(pick.start)) / captionSeconds) % captions.count
                WindowLoadingCaption(caption: captions[step], step: step, detail: detail)
                    .animation(reduceMotion ? nil : .easeInOut(duration: 0.35), value: step)
            }
        }
        .background(CatchCheckColor.surface)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// The scene, and the thin line that runs along under it while the search works.
private struct WindowLoadingArt: View {
    let scene: Int
    let t: CGFloat
    let ink: Ink
    let moving: Bool

    var body: some View {
        VStack(spacing: 0) {
            Canvas { context, size in
                context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(ink.backdrop))
                let painter = Painter(g: context, w: size.width, h: size.height, t: t, ink: ink)
                switch scene {
                case 0: painter.boat()
                case 1: painter.sonar()
                case 2: painter.hours()
                case 3: painter.lighthouse()
                case 4: painter.school()
                default: painter.tideGauge()
                }
            }
            .frame(height: 112)
            Canvas { context, size in
                context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(ink.ink.opacity(0.06)))
                if moving {
                    let run = (t * 0.45).truncatingRemainder(dividingBy: 1)
                    context.fill(Path(CGRect(x: (run * 1.3 - 0.3) * size.width, y: 0, width: size.width * 0.3, height: size.height)),
                                 with: .color(ink.accent.opacity(0.55)))
                }
            }
            .frame(height: 2)
        }
    }
}

private struct WindowLoadingCaption: View {
    let caption: String
    let step: Int
    let detail: String

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            // Stacked so the old caption fades out in the same place the new one fades in.
            ZStack(alignment: .leading) {
                Text(caption).font(.callout.weight(.semibold)).foregroundStyle(CatchCheckColor.navy).lineLimit(1)
                    .id(step).transition(.opacity)
            }
            Text(detail).font(.caption).foregroundStyle(CatchCheckColor.tileText).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 14)
    }
}

/// Fishing spots on the sonar (share of its radius across and down); the fifth is the best one.
private let spots: [(x: CGFloat, y: CGFloat)] = [(-0.5, -0.3), (0.4, -0.5), (0.6, 0.3), (-0.3, 0.55), (0.12, 0.22), (-0.72, 0.2), (0.78, -0.12)]
/// Each fish's place in the school: offset across, offset down and size.
private let schoolOfFish: [(x: CGFloat, y: CGFloat, length: CGFloat)] = [
    (0, 0, 17), (-9, 11, 13), (8, -11, 13), (-4, -3, 12), (12, 8, 11), (-12, -9, 12), (3, 14, 11), (-7, 5, 13), (9, -5, 11), (-3, 10, 12),
]
/// Kelp strands: share of width, and height.
private let kelp: [(x: CGFloat, tall: CGFloat)] = [(0.05, 70), (0.11, 52), (0.9, 76), (0.96, 50)]

/// Draws the six scenes; the same shapes, sizes and timing as Android's `WindowLoadingScene.kt`.
private struct Painter {
    let g: GraphicsContext
    let w: CGFloat
    let h: CGFloat
    let t: CGFloat
    let ink: Ink

    func fill(_ path: Path, _ color: Color) { g.fill(path, with: .color(color)) }

    func stroke(_ path: Path, _ color: Color, _ width: CGFloat, round: Bool = false) {
        g.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: round ? .round : .butt, lineJoin: .round))
    }

    func line(_ a: CGPoint, _ b: CGPoint, _ color: Color, _ width: CGFloat, round: Bool = false) {
        stroke(Path { $0.move(to: a); $0.addLine(to: b) }, color, width, round: round)
    }

    func circle(_ c: CGPoint, _ r: CGFloat) -> Path { Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)) }

    /// Part of a circle from `a0` to `a1` (radians, clockwise from three o'clock, as Android's drawArc): a wedge closed
    /// to the centre, or the open curve.
    func arc(_ c: CGPoint, _ r: CGFloat, _ a0: CGFloat, _ a1: CGFloat, wedge: Bool) -> Path {
        Path { p in
            if wedge { p.move(to: c) }
            for i in 0...32 {
                let a = a0 + (a1 - a0) * CGFloat(i) / 32
                let point = CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
                if i == 0 && !wedge { p.move(to: point) } else { p.addLine(to: point) }
            }
            if wedge { p.closeSubpath() }
        }
    }

    /// The same painter, turned by `angle` radians about `center`.
    func turned(_ angle: CGFloat, about center: CGPoint) -> Painter {
        var c = g
        c.translateBy(x: center.x, y: center.y)
        c.rotate(by: .radians(angle))
        c.translateBy(x: -center.x, y: -center.y)
        return Painter(g: c, w: w, h: h, t: t, ink: ink)
    }

    /// The same painter, drawing only inside `path`.
    func clipped(to path: Path) -> Painter {
        var c = g
        c.clip(to: path)
        return Painter(g: c, w: w, h: h, t: t, ink: ink)
    }

    /// The outline of a band of sea rolling along `baseline`; with `fill` the sea under it is tinted too.
    func sea(_ baseline: CGFloat, _ amplitude: CGFloat, _ wavelength: CGFloat, _ phase: CGFloat, line color: Color, fill tint: Color?,
             width: CGFloat = 1.2) {
        var edge = Path()
        var x: CGFloat = 0
        while x <= w + 6 {
            let point = CGPoint(x: x, y: baseline + amplitude * sin(x / wavelength * tau + phase))
            if x == 0 { edge.move(to: point) } else { edge.addLine(to: point) }
            x += 6
        }
        if let tint {
            var body = edge
            body.addLine(to: CGPoint(x: w + 6, y: h))
            body.addLine(to: CGPoint(x: 0, y: h))
            body.closeSubpath()
            fill(body, tint)
        }
        stroke(edge, color, width)
    }

    /// A small fish facing `heading` (radians, 0 = right).
    func fish(_ c: CGPoint, _ length: CGFloat, _ heading: CGFloat, _ color: Color, wag: CGFloat) {
        let p = turned(heading, about: c)
        p.fill(Path(ellipseIn: CGRect(x: c.x - length * 0.5, y: c.y - length * 0.22, width: length, height: length * 0.44)), color)
        p.fill(Path { tail in
            tail.move(to: CGPoint(x: c.x - length * 0.38, y: c.y))
            tail.addLine(to: CGPoint(x: c.x - length * 0.8, y: c.y - length * 0.28 + wag))
            tail.addLine(to: CGPoint(x: c.x - length * 0.8, y: c.y + length * 0.28 + wag))
            tail.closeSubpath()
        }, color)
    }

    /// A boat on a calm sea at sunrise, its line running to a float that dips now and then, and a fish passing below.
    func boat() {
        let horizon = h * 0.55
        fill(arc(CGPoint(x: w * 0.76, y: horizon), 26, .pi, tau, wedge: true), ink.warm.opacity(0.45))
        sea(horizon, 3, w / 1.4, t * 0.7, line: ink.accent.opacity(0.35), fill: ink.accent.opacity(0.08))

        let boat = CGPoint(x: w * 0.32, y: horizon + 2 + 3 * sin(t * 1.4))
        let angle = 3 * sin(t * 1.4 + 0.6) / 180 * .pi
        let deck = turned(angle, about: boat)
        let hull = Path { p in
            p.move(to: CGPoint(x: boat.x - 22, y: boat.y - 5)); p.addLine(to: CGPoint(x: boat.x + 22, y: boat.y - 5))
            p.addLine(to: CGPoint(x: boat.x + 15, y: boat.y + 5)); p.addLine(to: CGPoint(x: boat.x - 17, y: boat.y + 5)); p.closeSubpath()
        }
        deck.fill(hull, ink.surface)
        deck.stroke(hull, ink.ink, 1.3)
        deck.stroke(Path(CGRect(x: boat.x - 8, y: boat.y - 14, width: 10, height: 9)), ink.ink, 1.3)
        deck.line(CGPoint(x: boat.x + 6, y: boat.y - 6), CGPoint(x: boat.x + 28, y: boat.y - 26), ink.ink, 1.3, round: true)
        let tip = CGPoint(x: boat.x + 28 * cos(angle) + 26 * sin(angle), y: boat.y + 28 * sin(angle) - 26 * cos(angle))
        let dip = pow(max(0, sin(t * 0.9)), 8) * 4
        let bob = CGPoint(x: w * 0.6, y: horizon + 10 + 2 * sin(t * 1.4 + 1) + dip)
        stroke(Path { p in
            p.move(to: tip)
            p.addCurve(to: CGPoint(x: bob.x, y: bob.y - 3), control1: CGPoint(x: tip.x + 18, y: tip.y), control2: CGPoint(x: bob.x - 6, y: tip.y + 4))
        }, ink.ink.opacity(0.35), 0.8)
        sea(horizon + 10, 4, w / 1.1, -t * 0.9, line: ink.accent.opacity(0.25), fill: ink.accent.opacity(0.10), width: 1)
        let float = CGPoint(x: bob.x, y: bob.y - 2)
        fill(arc(float, 3, .pi, tau, wedge: true), ink.accent)
        stroke(arc(float, 3, 0, .pi, wedge: false), ink.accent, 1)
        sea(horizon + 24, 3, w / 0.9, t * 0.6, line: ink.accent.opacity(0.18), fill: ink.accent.opacity(0.10), width: 1)
        let swim = (t * 0.1).truncatingRemainder(dividingBy: 1)
        fish(CGPoint(x: -20 + swim * (w + 40), y: h - 13 + 2 * sin(t * 2)), 20, 0, ink.accent.opacity(0.45), wag: 1.5 * sin(t * 9))
    }

    /// A fish-finder sonar sweeping round; nearby spots light up as the beam passes, the best one in green.
    func sonar() {
        let c = CGPoint(x: w / 2, y: h / 2)
        let r = h * 0.4
        for i in 1...3 { stroke(circle(c, r * CGFloat(i) / 3), ink.accent.opacity(0.18), 1) }
        let sweep = (t * 1.2).truncatingRemainder(dividingBy: tau)
        g.fill(circle(c, r), with: .conicGradient(Gradient(stops: [
            .init(color: ink.accent.opacity(0), location: 0), .init(color: ink.accent.opacity(0), location: 0.72),
            .init(color: ink.accent.opacity(0.16), location: 1),
        ]), center: c, angle: .radians(sweep)))
        line(c, CGPoint(x: c.x + r * cos(sweep), y: c.y + r * sin(sweep)), ink.accent.opacity(0.7), 1.3, round: true)
        for (i, spot) in spots.enumerated() {
            let p = CGPoint(x: c.x + spot.x * r, y: c.y + spot.y * r)
            let bearing = (atan2(p.y - c.y, p.x - c.x) + tau).truncatingRemainder(dividingBy: tau)
            let lit = max(0, 1 - (sweep - bearing + tau).truncatingRemainder(dividingBy: tau) / 2)
            fill(circle(p, 2.6), i == 4 && lit > 0.2 ? ink.good.opacity(0.4 + lit * 0.6) : ink.accent.opacity(0.25 + lit * 0.6))
        }
        fill(circle(c, 2.5), ink.ink)
    }

    /// The day's hours as bars rippling like a forecast chart; a scanner passes and the best hours fill in.
    func hours() {
        let n = 16, best = 10
        let pad: CGFloat = 16
        let barWidth = (w - pad * 2) / CGFloat(n)
        let base = h - 14
        let tallest = h - 30
        let scan = pad + (t * 0.32).truncatingRemainder(dividingBy: 1.25) * (w - pad * 2)
        let found = scan > pad + CGFloat(best) * barWidth
        for i in 0..<n {
            let k = CGFloat(i)
            let boost: CGFloat = (best..<best + 3).contains(i) ? 0.2 : 0
            let value = 0.35 + 0.25 * sin(k * 0.7 + t * 1.2) + 0.15 * sin(k * 1.9 - t) + boost
            let height = max(6, min(1, value) * tallest)
            let x = pad + k * barWidth + 2
            let near = max(0, 1 - abs(x - scan) / 30)
            let color = found && boost > 0 ? ink.accent.opacity(0.85) : ink.accent.opacity(0.14 + near * 0.25)
            fill(Path(roundedRect: CGRect(x: x, y: base - height, width: barWidth - 4, height: height), cornerRadius: 3), color)
        }
        if scan < w - pad { fill(Path(CGRect(x: scan - 0.5, y: 10, width: 1, height: base - 10)), ink.ink.opacity(0.35)) }
    }

    /// A lighthouse on a headland at dusk, its beam turning across the sea, and the moon over the water.
    func lighthouse() {
        let horizon = h * 0.64
        let moon = CGPoint(x: w * 0.84, y: h * 0.24)
        fill(circle(moon, 8), ink.surface)
        stroke(circle(moon, 8), ink.ink.opacity(0.3), 1.2)

        let tower = w * 0.18
        let lamp = CGPoint(x: tower, y: horizon - 46)
        // The beam turns: long when it points across the sea, a glow when it faces us.
        let reach = sin(t)
        let length = abs(reach) * w * 0.95
        if length > 4 {
            let end = lamp.x + (reach >= 0 ? 1 : -1) * length
            let beam = Path { p in
                p.move(to: CGPoint(x: lamp.x, y: lamp.y - 1.5)); p.addLine(to: CGPoint(x: end, y: lamp.y - 12 * abs(reach)))
                p.addLine(to: CGPoint(x: end, y: lamp.y + 16 * abs(reach))); p.addLine(to: CGPoint(x: lamp.x, y: lamp.y + 1.5)); p.closeSubpath()
            }
            g.fill(beam, with: .linearGradient(Gradient(colors: [ink.warm.opacity(0.55), ink.warm.opacity(0)]),
                                               startPoint: lamp, endPoint: CGPoint(x: end, y: lamp.y)))
        }
        sea(horizon, 2.5, w / 1.2, t * 0.6, line: ink.accent.opacity(0.35), fill: ink.accent.opacity(0.08))
        for i in 0..<3 {
            let k = CGFloat(i)
            let y = horizon + 10 + k * 7
            let half = (12 - k * 3) * (0.75 + 0.25 * sin(t * 1.6 + k))
            line(CGPoint(x: moon.x - half, y: y), CGPoint(x: moon.x + half, y: y), ink.accent.opacity(0.25), 1.2, round: true)
        }
        fill(Path { p in
            p.move(to: CGPoint(x: 0, y: horizon - 10))
            p.addCurve(to: CGPoint(x: w * 0.36, y: horizon + 6), control1: CGPoint(x: w * 0.08, y: horizon - 18), control2: CGPoint(x: w * 0.26, y: horizon - 16))
            p.addLine(to: CGPoint(x: w * 0.42, y: h)); p.addLine(to: CGPoint(x: 0, y: h)); p.closeSubpath()
        }, ink.ink.opacity(0.08))
        let baseY = horizon - 13
        let body = Path { p in
            p.move(to: CGPoint(x: tower - 7, y: baseY)); p.addLine(to: CGPoint(x: tower + 7, y: baseY))
            p.addLine(to: CGPoint(x: tower + 4.5, y: lamp.y + 5)); p.addLine(to: CGPoint(x: tower - 4.5, y: lamp.y + 5)); p.closeSubpath()
        }
        fill(body, ink.surface)
        let stripes = clipped(to: body)
        stripes.fill(Path(CGRect(x: tower - 8, y: baseY - 12, width: 16, height: 4.5)), ink.accent.opacity(0.45))
        stripes.fill(Path(CGRect(x: tower - 8, y: baseY - 23, width: 16, height: 4.5)), ink.accent.opacity(0.45))
        stroke(body, ink.ink, 1.2)
        let facing = pow(max(0, cos(t)), 3)
        if facing > 0.02 {
            g.fill(circle(lamp, 18), with: .radialGradient(Gradient(colors: [ink.warm.opacity(0.7 * facing), ink.warm.opacity(0)]),
                                                           center: lamp, startRadius: 0, endRadius: 18))
        }
        let lantern = CGRect(x: tower - 3.5, y: lamp.y - 2.5, width: 7, height: 7)
        fill(Path(lantern), ink.warm)
        stroke(Path(lantern), ink.ink, 1.2)
        fill(Path { p in
            p.move(to: CGPoint(x: tower - 5.5, y: lamp.y - 2.5)); p.addLine(to: CGPoint(x: tower + 5.5, y: lamp.y - 2.5))
            p.addLine(to: CGPoint(x: tower, y: lamp.y - 8)); p.closeSubpath()
        }, ink.ink)
    }

    /// Underwater: kelp swaying, a lure dangling, and a school of fish weaving a figure of eight behind its leader.
    func school() {
        for i in 0..<3 {
            let k = CGFloat(i)
            let x = w * (0.18 + k * 0.3) + 8 * sin(t * 0.5 + k)
            fill(Path { p in
                p.move(to: CGPoint(x: x, y: 0)); p.addLine(to: CGPoint(x: x + 22, y: 0))
                p.addLine(to: CGPoint(x: x + 56, y: h)); p.addLine(to: CGPoint(x: x + 26, y: h)); p.closeSubpath()
            }, ink.accent.opacity(0.04))
        }
        sea(5, 2, w / 1.5, t * 0.9, line: ink.accent.opacity(0.3), fill: nil, width: 1)

        let lure = CGPoint(x: w * 0.72 + 3 * sin(t * 0.9), y: h * 0.32 + 5 * sin(t * 1.3))
        line(CGPoint(x: w * 0.72, y: 6), lure, ink.ink.opacity(0.3), 0.8)
        turned(16 * sin(t * 3) / 180 * .pi, about: lure).fill(Path(ellipseIn: CGRect(x: lure.x - 2.5, y: lure.y, width: 5, height: 9)), ink.warm)

        let c = CGPoint(x: w / 2, y: h * 0.5)
        let across = w * 0.3, down = h * 0.22
        for (i, f) in schoolOfFish.enumerated() {
            let p = t * 0.6 - CGFloat(i) * 0.045
            let heading = atan2(down * 2 * cos(2 * p), across * cos(p))
            fish(CGPoint(x: c.x + across * sin(p) + f.x, y: c.y + down * sin(2 * p) + f.y), f.length, heading,
                 i == 0 ? ink.accent.opacity(0.9) : ink.accent.opacity(0.38), wag: 1.2 * sin(t * 10 + CGFloat(i)))
        }
        for (i, strand) in kelp.enumerated() {
            let path = Path { p in
                p.move(to: CGPoint(x: w * strand.x, y: h))
                for seg in 1...8 {
                    let k = CGFloat(seg) / 8
                    p.addLine(to: CGPoint(x: w * strand.x + sin(t * 1.1 + CGFloat(i) + CGFloat(seg) * 0.45) * k * 8, y: h - k * strand.tall))
                }
            }
            stroke(path, ink.good.opacity(0.35), 4, round: true)
        }
    }

    /// A round tide gauge filling and draining as the moon circles it, with a ring turning round the rim.
    func tideGauge() {
        let c = CGPoint(x: w / 2, y: h / 2)
        let r = h * 0.32
        let orbit = t * 0.5
        let moon = CGPoint(x: c.x + w * 0.28 * cos(orbit), y: c.y - h * 0.3 * sin(orbit))
        func drawMoon() {
            fill(circle(moon, 6), ink.surface)
            stroke(circle(moon, 6), ink.ink.opacity(0.45), 1.2)
        }
        if sin(orbit) > 0 { drawMoon() }

        // High water twice for each turn of the moon.
        let level = 0.5 + 0.2 * cos(2 * orbit)
        let inside = clipped(to: circle(c, r))
        inside.fill(circle(c, r), ink.surface)
        let surface = c.y + r - level * 2 * r
        inside.sea(surface - 2, 3, r * 1.2, t * 1.8, line: ink.accent.opacity(0.2), fill: ink.accent.opacity(0.07), width: 1)
        inside.sea(surface + 2, 3, r * 0.9, -t * 2.2 + 1, line: ink.accent.opacity(0.5), fill: ink.accent.opacity(0.12), width: 1.2)
        stroke(circle(c, r), ink.ink.opacity(0.2), 1.2)
        for i in 0..<24 {
            let a = CGFloat(i) / 24 * tau
            let outer = r + 8
            let inner = outer - (i % 6 == 0 ? 4 : 2)
            line(CGPoint(x: c.x + inner * cos(a), y: c.y + inner * sin(a)), CGPoint(x: c.x + outer * cos(a), y: c.y + outer * sin(a)),
                 ink.ink.opacity(0.2), 1)
        }
        let start = (t * 110).truncatingRemainder(dividingBy: 360) / 180 * .pi
        stroke(arc(c, r + 13, start, start + .pi / 3, wedge: false), ink.accent.opacity(0.8), 2.5, round: true)
        if sin(orbit) <= 0 { drawMoon() }
    }
}
