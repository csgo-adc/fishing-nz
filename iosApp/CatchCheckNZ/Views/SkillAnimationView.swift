import AVKit
import ImageIO
import SwiftUI
import UIKit

private extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

private struct SkillInkPalette {
    let bg: Color
    let line: Color
    let tag: Color
    let leader: Color
    let metal: Color
    let accent: Color
    let danger: Color
    let muted: Color
    let text: Color

    init(dark: Bool) {
        if dark {
            bg = Color(hex: 0x1E2A40)
            line = Color(hex: 0x8BB2FF)
            tag = Color(hex: 0xF59D70)
            leader = Color(hex: 0x4FD1B5)
            metal = Color(hex: 0x9FB0C8)
            accent = Color(hex: 0x7FD39A)
            danger = Color(hex: 0xFF8A7A)
            muted = Color(hex: 0x93A4BE)
            text = Color(hex: 0xEAF1FC)
        } else {
            bg = Color(hex: 0xF3F6FD)
            line = Color(hex: 0x315DE0)
            tag = Color(hex: 0xDC5A2C)
            leader = Color(hex: 0x0E8A74)
            metal = Color(hex: 0x5C6C84)
            accent = Color(hex: 0x288848)
            danger = Color(hex: 0xC93B2B)
            muted = Color(hex: 0x6C7B93)
            text = Color(hex: 0x172235)
        }
    }

    func role(_ name: String?) -> Color {
        switch name {
        case "tag": return tag
        case "leader": return leader
        case "metal": return metal
        case "accent": return accent
        case "danger": return danger
        case "muted": return muted
        default: return line
        }
    }
}

struct SkillVectorThumbnail: View {
    let animation: SkillAnimation
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        let ink = SkillInkPalette(dark: colorScheme == .dark)
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(ink.bg))
            if let first = animation.steps.first {
                drawSkillScene(context: &context, size: size, viewW: animation.viewWidth, viewH: animation.viewHeight, shapes: first.shapes, u: 1.0, ink: ink, labels: [:], drawLabels: false)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

struct SkillAnimationPlayerView: View {
    let animation: SkillAnimation
    let labels: [String: String]
    @Binding var activeStep: Int

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme
    @State private var isPlaying = true
    @State private var slowSpeed = false
    @State private var stepStartDate = Date()
    @State private var didInitMotion = false

    private var steps: [VectorStepScene] { animation.steps }
    private var safeStep: Int {
        guard !steps.isEmpty else { return 0 }
        return min(max(0, activeStep), steps.count - 1)
    }

    var body: some View {
        let ink = SkillInkPalette(dark: colorScheme == .dark)
        VStack(spacing: 0) {
            TimelineView(.animation(paused: !isPlaying || reduceMotion)) { timeline in
                let scene = steps.isEmpty ? nil : steps[safeStep]
                let dur = max(0.8, scene?.duration ?? 2.5)
                let speed = slowSpeed ? 0.5 : 1.0
                let elapsed = timeline.date.timeIntervalSince(stepStartDate) * speed
                let u: Double = (!isPlaying || reduceMotion) ? 1.0 : min(1.0, max(0.0, elapsed / dur))

                Canvas { context, size in
                    context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(ink.bg))
                    if let scene {
                        drawSkillScene(context: &context, size: size, viewW: animation.viewWidth, viewH: animation.viewHeight, shapes: scene.shapes, u: u, ink: ink, labels: labels, drawLabels: true)
                    }
                }
                .aspectRatio(16 / 10, contentMode: .fit)
                .onChange(of: timeline.date) { _, now in
                    guard isPlaying, !reduceMotion, !steps.isEmpty else { return }
                    let passed = now.timeIntervalSince(stepStartDate) * speed
                    if passed >= dur + 0.5 {
                        stepStartDate = now
                        activeStep = (safeStep + 1) % steps.count
                    }
                }
            }

            HStack {
                HStack(spacing: 8) {
                    Button {
                        jumpStep(safeStep - 1)
                    } label: {
                        Image(systemName: "backward.end.fill")
                            .frame(width: 32, height: 32)
                    }
                    .accessibilityLabel("Previous step")

                    Button {
                        isPlaying.toggle()
                        if isPlaying { stepStartDate = Date() }
                    } label: {
                        Image(systemName: isPlaying ? "pause.fill" : "play.fill")
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(CatchCheckColor.accent, in: Circle())
                    }
                    .accessibilityLabel(isPlaying ? "Pause" : "Play")

                    Button {
                        jumpStep(safeStep + 1)
                    } label: {
                        Image(systemName: "forward.end.fill")
                            .frame(width: 32, height: 32)
                    }
                    .accessibilityLabel("Next step")
                }

                Spacer()

                HStack(spacing: 5) {
                    ForEach(steps.indices, id: \.self) { idx in
                        Capsule()
                            .fill(idx == safeStep ? CatchCheckColor.accent : CatchCheckColor.outline)
                            .frame(width: idx == safeStep ? 18 : 7, height: 7)
                            .onTapGesture { jumpStep(idx) }
                    }
                }

                Spacer()

                HStack(spacing: 6) {
                    Text(verbatim: "\(safeStep + 1)/\(max(1, steps.count))")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CatchCheckColor.tileText)
                    Button {
                        slowSpeed.toggle()
                        stepStartDate = Date()
                    } label: {
                        Text(verbatim: slowSpeed ? "0.5x" : "1x")
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(CatchCheckColor.tile, in: Capsule())
                            .foregroundStyle(CatchCheckColor.navy)
                    }
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(CatchCheckColor.surface)
        }
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .onAppear {
            if !didInitMotion {
                didInitMotion = true
                isPlaying = !reduceMotion
                stepStartDate = Date()
            }
        }
        .onChange(of: activeStep) { _, _ in
            stepStartDate = Date()
        }
    }

    private func jumpStep(_ target: Int) {
        guard !steps.isEmpty else { return }
        activeStep = (target + steps.count) % steps.count
        stepStartDate = Date()
    }
}

struct SkillMediaPlayerView: View {
    let mediaType: String
    let mediaURL: String

    var body: some View {
        if mediaType == "video", let url = URL(string: mediaURL) {
            SkillVideoPlayerView(url: url)
                .aspectRatio(16 / 10, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        } else {
            CachedMediaImageView(urlString: mediaURL)
                .frame(maxWidth: .infinity)
                .frame(height: 220)
                .background(CatchCheckColor.tile)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
    }
}

private struct SkillVideoPlayerView: View {
    let url: URL
    @State private var player: AVPlayer?

    var body: some View {
        Group {
            if let player {
                VideoPlayer(player: player)
            } else {
                ZStack {
                    CatchCheckColor.tile
                    ProgressView()
                }
            }
        }
        .onAppear {
            if player == nil {
                player = AVPlayer(url: url)
            }
        }
        .onDisappear {
            player?.pause()
        }
    }
}

struct CachedMediaImageView: View {
    let urlString: String
    @State private var imageData: Data?

    var body: some View {
        Group {
            if let imageData {
                AnimatedImageRepView(data: imageData)
            } else {
                ProgressView()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task(id: urlString) {
            imageData = await SkillsStore.cachedMediaData(for: urlString)
        }
    }
}

private struct AnimatedImageRepView: UIViewRepresentable {
    let data: Data

    func makeUIView(context: Context) -> UIImageView {
        let view = UIImageView()
        view.contentMode = .scaleAspectFit
        view.clipsToBounds = true
        view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        view.setContentCompressionResistancePriority(.defaultLow, for: .vertical)
        return view
    }

    func updateUIView(_ uiView: UIImageView, context: Context) {
        uiView.image = decodeAnimatedOrStatic(data)
    }

    private func decodeAnimatedOrStatic(_ data: Data) -> UIImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else {
            return UIImage(data: data)
        }
        let count = CGImageSourceGetCount(source)
        if count <= 1 { return UIImage(data: data) }
        var frames: [UIImage] = []
        var totalDuration: TimeInterval = 0
        for i in 0..<count {
            guard let cg = CGImageSourceCreateImageAtIndex(source, i, nil) else { continue }
            frames.append(UIImage(cgImage: cg))
            let props = CGImageSourceCopyPropertiesAtIndex(source, i, nil) as? [CFString: Any]
            let gif = props?[kCGImagePropertyGIFDictionary] as? [CFString: Any]
            let delay = (gif?[kCGImagePropertyGIFUnclampedDelayTime] as? Double)
                ?? (gif?[kCGImagePropertyGIFDelayTime] as? Double)
                ?? 0.1
            totalDuration += max(0.02, delay)
        }
        return UIImage.animatedImage(with: frames, duration: max(0.2, totalDuration))
    }
}

// MARK: - Shared Vector Canvas Renderer

private func drawSkillScene(
    context: inout GraphicsContext,
    size: CGSize,
    viewW: Double,
    viewH: Double,
    shapes: [VectorShape],
    u: Double,
    ink: SkillInkPalette,
    labels: [String: String],
    drawLabels: Bool
) {
    let scale = min(size.width / viewW, size.height / viewH)
    let ox = (size.width - viewW * scale) / 2.0
    let oy = (size.height - viewH * scale) / 2.0

    func tx(_ x: Double) -> CGFloat { ox + x * scale }
    func ty(_ y: Double) -> CGFloat { oy + y * scale }

    for s in shapes {
        let anim = s.animate ?? "none"
        let delay = s.delay ?? 0
        let span = max(0.05, s.span ?? 0.7)
        let p = anim == "none" ? 1.0 : min(1.0, max(0.0, (u - delay) / span))
        let baseOp = s.opacity ?? 1.0
        let op: Double
        switch anim {
        case "fade": op = baseOp * p
        case "pulse": op = baseOp * (0.72 + 0.28 * sin(u * .pi * 2))
        default: op = baseOp
        }
        if op <= 0.01 { continue }
        let col = ink.role(s.color).opacity(op)

        switch s.kind {
        case "hook":
            drawHook(context: &context, x: tx(s.x ?? 0), y: ty(s.y ?? 0), sc: (s.scale ?? 1.0) * scale, rotationDeg: s.rotation ?? 0, circle: s.circle ?? false, color: col)
        case "fish":
            drawFish(context: &context, x: tx(s.x ?? 0), y: ty(s.y ?? 0), sc: (s.scale ?? 1.0) * scale, flip: s.flip ?? false, color: col)
        case "circle":
            let r = (s.r ?? 8) * scale
            let center = CGPoint(x: tx(s.cx ?? 0), y: ty(s.cy ?? 0))
            if s.fill == true {
                let circle = Path(ellipseIn: CGRect(x: center.x - r, y: center.y - r, width: r * 2, height: r * 2))
                context.fill(circle, with: .color(col))
            } else {
                var arc = Path()
                let endDeg = anim == "draw" ? 360.0 * p : 360.0
                arc.addArc(center: center, radius: r, startAngle: .degrees(0), endAngle: .degrees(endDeg), clockwise: false)
                let dash: [CGFloat] = (s.dashed == true) ? [5 * scale, 4 * scale] : []
                context.stroke(arc, with: .color(col), style: StrokeStyle(lineWidth: (s.width ?? 2.8) * scale, lineCap: .round, dash: dash))
            }
        case "path":
            let raw = (s.points ?? []).compactMap { pair -> CGPoint? in
                guard pair.count >= 2 else { return nil }
                return CGPoint(x: tx(pair[0]), y: ty(pair[1]))
            }
            let sampled = samplePoints(raw, smooth: s.smooth ?? false, closed: s.closed ?? false)
            let active = anim == "draw" ? partialPolyline(sampled, frac: p) : sampled
            guard active.count >= 2 else { continue }
            var path = Path()
            path.move(to: active[0])
            for pt in active.dropFirst() { path.addLine(to: pt) }
            if s.closed == true && p >= 0.99 { path.closeSubpath() }
            if s.fill == true && s.closed == true {
                context.fill(path, with: .color(col))
            }
            let lw = (s.width ?? 3.4) * scale
            if s.underGap == true {
                context.stroke(path, with: .color(ink.bg), style: StrokeStyle(lineWidth: lw + 5.5 * scale, lineCap: .round, lineJoin: .round))
            }
            let dash: [CGFloat] = (s.dashed == true) ? [6 * scale, 5 * scale] : []
            context.stroke(path, with: .color(col), style: StrokeStyle(lineWidth: lw, lineCap: .round, lineJoin: .round, dash: dash))
        case "arrow":
            let raw = (s.points ?? []).compactMap { pair -> CGPoint? in
                guard pair.count >= 2 else { return nil }
                return CGPoint(x: tx(pair[0]), y: ty(pair[1]))
            }
            let active = anim == "draw" ? partialPolyline(raw, frac: p) : raw
            guard active.count >= 2 else { continue }
            var path = Path()
            path.move(to: active[0])
            for pt in active.dropFirst() { path.addLine(to: pt) }
            let lw = (s.width ?? 2.6) * scale
            context.stroke(path, with: .color(col), style: StrokeStyle(lineWidth: lw, lineCap: .round, lineJoin: .round))
            let a0 = active[active.count - 2]
            let a1 = active[active.count - 1]
            let ang = atan2(a1.y - a0.y, a1.x - a0.x)
            let sz = 7.0 * scale
            var head = Path()
            head.move(to: CGPoint(x: a1.x - sz * cos(ang - 0.55), y: a1.y - sz * sin(ang - 0.55)))
            head.addLine(to: a1)
            head.addLine(to: CGPoint(x: a1.x - sz * cos(ang + 0.55), y: a1.y - sz * sin(ang + 0.55)))
            context.stroke(head, with: .color(col), style: StrokeStyle(lineWidth: lw, lineCap: .round, lineJoin: .round))
        case "label":
            guard drawLabels, let rawText = s.text, !rawText.isEmpty else { continue }
            let text = labels[rawText] ?? rawText
            let txtColor = (s.color != nil ? ink.role(s.color) : ink.text).opacity(op)
            let resolved = context.resolve(Text(verbatim: text).font(.system(size: 11.5 * scale, weight: .semibold)).foregroundColor(txtColor))
            let anchor: UnitPoint = s.align == "left" ? .leading : s.align == "right" ? .trailing : .center
            context.draw(resolved, at: CGPoint(x: tx(s.x ?? 0), y: ty(s.y ?? 0)), anchor: anchor)
        default:
            break
        }
    }
}

private func drawHook(context: inout GraphicsContext, x: CGFloat, y: CGFloat, sc: Double, rotationDeg: Double, circle: Bool, color: Color) {
    let rad = rotationDeg * .pi / 180.0
    let c = cos(rad)
    let s = sin(rad)
    func map(_ px: Double, _ py: Double) -> CGPoint {
        CGPoint(x: x + (px * c - py * s) * sc, y: y + (px * s + py * c) * sc)
    }
    let eyeCenter = map(20, -10)
    let eyeR = 5.5 * sc
    let eyePath = Path(ellipseIn: CGRect(x: eyeCenter.x - eyeR, y: eyeCenter.y - eyeR, width: eyeR * 2, height: eyeR * 2))
    context.stroke(eyePath, with: .color(color), style: StrokeStyle(lineWidth: 3.2 * sc))

    var path = Path()
    path.move(to: map(14.5, -10))
    path.addLine(to: map(-14, -10))
    if circle {
        path.addCurve(to: map(-12, 18), control1: map(-28, -10), control2: map(-30, 18))
        path.addCurve(to: map(-2, -2), control1: map(2, 18), control2: map(6, 4))
    } else {
        path.addCurve(to: map(-12, 18), control1: map(-28, -10), control2: map(-30, 18))
        path.addCurve(to: map(0, -4), control1: map(2, 18), control2: map(4, 2))
        path.addLine(to: map(-5, 2))
    }
    context.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 3.2 * sc, lineCap: .round, lineJoin: .round))
}

private func drawFish(context: inout GraphicsContext, x: CGFloat, y: CGFloat, sc: Double, flip: Bool, color: Color) {
    let fx: Double = flip ? -1 : 1
    func map(_ px: Double, _ py: Double) -> CGPoint {
        CGPoint(x: x + px * sc * fx, y: y + py * sc)
    }
    var body = Path()
    body.move(to: map(-36, 0))
    body.addQuadCurve(to: map(22, -6), control: map(-12, -18))
    body.addLine(to: map(36, -14))
    body.addLine(to: map(31, 0))
    body.addLine(to: map(36, 14))
    body.addLine(to: map(22, 6))
    body.addQuadCurve(to: map(-36, 0), control: map(-12, 18))
    body.closeSubpath()

    context.fill(body, with: .color(color.opacity(0.14)))
    context.stroke(body, with: .color(color), style: StrokeStyle(lineWidth: 2.4 * sc, lineCap: .round, lineJoin: .round))

    var fin = Path()
    fin.move(to: map(-10, -11))
    fin.addLine(to: map(6, -19))
    fin.addLine(to: map(10, -8))
    context.stroke(fin, with: .color(color), style: StrokeStyle(lineWidth: 2.2 * sc, lineCap: .round, lineJoin: .round))

    var gill = Path()
    gill.move(to: map(-14, -7))
    gill.addQuadCurve(to: map(-14, 4), control: map(-11, -2))
    context.stroke(gill, with: .color(color), style: StrokeStyle(lineWidth: 2.0 * sc, lineCap: .round))

    let eye = map(-25, -3)
    let er = 2.1 * sc
    context.fill(Path(ellipseIn: CGRect(x: eye.x - er, y: eye.y - er, width: er * 2, height: er * 2)), with: .color(color))
}

private func samplePoints(_ pts: [CGPoint], smooth: Bool, closed: Bool) -> [CGPoint] {
    guard pts.count >= 2 else { return pts }
    guard smooth, pts.count >= 3 else { return pts }
    var out = [pts[0]]
    for i in 1..<(pts.count - 1) {
        let p0 = pts[i]
        let p1 = pts[i + 1]
        let mx = (p0.x + p1.x) / 2
        let my = (p0.y + p1.y) / 2
        let prev = out[out.count - 1]
        for s in 1...6 {
            let t = Double(s) / 6.0
            let it = 1 - t
            out.append(CGPoint(
                x: it * it * prev.x + 2 * it * t * p0.x + t * t * mx,
                y: it * it * prev.y + 2 * it * t * p0.y + t * t * my
            ))
        }
    }
    out.append(pts[pts.count - 1])
    if closed { out.append(pts[0]) }
    return out
}

private func partialPolyline(_ pts: [CGPoint], frac: Double) -> [CGPoint] {
    guard frac < 0.999, pts.count >= 2 else { return pts }
    guard frac > 0.001 else { return [pts[0]] }
    var lens: [Double] = [0]
    var total = 0.0
    for i in 1..<pts.count {
        total += hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
        lens.append(total)
    }
    guard total > 0 else { return pts }
    let target = total * frac
    var out = [pts[0]]
    for j in 1..<pts.count {
        if lens[j] <= target {
            out.append(pts[j])
            continue
        }
        let seg = lens[j] - lens[j - 1]
        let t = seg > 0 ? (target - lens[j - 1]) / seg : 0
        out.append(CGPoint(
            x: pts[j - 1].x + (pts[j].x - pts[j - 1].x) * t,
            y: pts[j - 1].y + (pts[j].y - pts[j - 1].y) * t
        ))
        break
    }
    return out
}
