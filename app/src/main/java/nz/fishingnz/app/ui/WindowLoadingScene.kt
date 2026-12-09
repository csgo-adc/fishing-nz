package nz.fishingnz.app.ui

import android.provider.Settings
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

/**
 * What Home's best-window card and the Fishing windows screen show while windows are being found: a card like the
 * others on the page, with one of six small sea scenes drawn as light line art in the app's blue (picked at random each
 * time, never the same one twice in a row), a thin progress line, and a caption that steps through what the search
 * compares. It follows light and dark mode. The iPhone app draws the same scenes (`WindowLoadingScene.swift`). With
 * "Remove animations" on, the scene holds still and only the caption changes. See docs/window-loading-scenes.md.
 */
object WindowLoadingScenes {
    const val COUNT = 6
    private var last = -1

    /** 0 boat, 1 sonar, 2 hours, 3 lighthouse, 4 school of fish, 5 tide gauge. */
    fun pick(): Int {
        var next = Random.nextInt(if (last < 0) COUNT else COUNT - 1)
        if (last >= 0 && next >= last) next++
        last = next
        return next
    }
}

/** What the search compares, one at a time. */
private val captions = listOf(
    "Reading the tides…", "Checking the wind…", "Measuring the waves…", "Lining up sunrise and sunset…", "Picking your best window…",
)
private const val CAPTION_MS = 1_800L
// The moment a still scene shows: everything is in view and the hourly scan has found its best hours.
private const val STILL_TIME = 2.4f
private const val TAU = (2 * PI).toFloat()

/** The few colours the scenes draw with, from the app's theme so they sit with the other cards. */
private data class SceneInk(val backdrop: Color, val accent: Color, val ink: Color, val good: Color, val warm: Color, val surface: Color)

@Composable private fun sceneInk(): SceneInk {
    val scheme = MaterialTheme.colorScheme
    return if (scheme.background.luminance() < .5f)
        SceneInk(Color(0xFF1E2A40), scheme.primary, scheme.onSurface, Color(0xFF7FD39A), Color(0xFFF0B48C), scheme.surface)
    else SceneInk(Color(0xFFF3F6FD), scheme.primary, scheme.onSurface, Color(0xFF3FA35B), Color(0xFFF4C9A8), scheme.surface)
}

@Composable
fun WindowLoadingCard(detail: String, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val still = remember(context) {
        runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false)
    }
    val scene = rememberSaveable { WindowLoadingScenes.pick() }
    // Read only while drawing, so each frame redraws the scene without recomposing the card.
    val clock = remember { mutableStateOf(STILL_TIME) }
    if (!still) LaunchedEffect(Unit) {
        val start = withFrameNanos { it }
        while (true) withFrameNanos { clock.value = (it - start) / 1_000_000_000f }
    }
    var step by remember { mutableStateOf(0) }
    LaunchedEffect(Unit) { while (true) { delay(CAPTION_MS); step = (step + 1) % captions.size } }
    val ink = sceneInk()

    Card(modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, colors = CardDefaults.cardColors(MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(18.dp)) {
        Canvas(Modifier.fillMaxWidth().height(112.dp)) {
            val t = clock.value
            drawRect(ink.backdrop)
            when (scene) {
                0 -> boatScene(t, ink)
                1 -> sonarScene(t, ink)
                2 -> hoursScene(t, ink)
                3 -> lighthouseScene(t, ink)
                4 -> schoolScene(t, ink)
                else -> tideGaugeScene(t, ink)
            }
        }
        // A thin line runs along under the scene while the search works.
        Canvas(Modifier.fillMaxWidth().height(2.dp)) {
            drawRect(ink.ink.copy(alpha = 0.06f))
            if (!still) {
                val run = (clock.value * 0.45f) % 1f
                drawRect(ink.accent.copy(alpha = 0.55f), Offset((run * 1.3f - 0.3f) * size.width, 0f), Size(size.width * 0.3f, size.height))
            }
        }
        Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 14.dp)) {
            Crossfade(captions[step], animationSpec = tween(if (still) 0 else 350), label = "caption") {
                Text(it, color = Navy, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text(detail, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall,
                maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** The outline of a band of sea rolling along [baseline]; with [fill] the sea under it is tinted too. */
private fun DrawScope.sea(baseline: Float, amplitude: Float, wavelength: Float, phase: Float, line: Color, fill: Color?, width: Float = 1.2f) {
    val step = 6.dp.toPx()
    val edge = Path()
    var x = 0f
    while (x <= size.width + step) {
        val y = baseline + amplitude * sin(x / wavelength * TAU + phase)
        if (x == 0f) edge.moveTo(x, y) else edge.lineTo(x, y)
        x += step
    }
    if (fill != null) drawPath(Path().apply { addPath(edge); lineTo(size.width + step, size.height); lineTo(0f, size.height); close() }, fill)
    drawPath(edge, line, style = Stroke(width.dp.toPx()))
}

/** A small fish facing [heading] (radians, 0 = right). */
private fun DrawScope.fish(center: Offset, length: Float, heading: Float, color: Color, wag: Float) {
    rotate(heading * 180f / PI.toFloat(), center) {
        drawOval(color, Offset(center.x - length * 0.5f, center.y - length * 0.22f), Size(length, length * 0.44f))
        drawPath(Path().apply {
            moveTo(center.x - length * 0.38f, center.y)
            lineTo(center.x - length * 0.8f, center.y - length * 0.28f + wag)
            lineTo(center.x - length * 0.8f, center.y + length * 0.28f + wag)
            close()
        }, color)
    }
}

/** A boat on a calm sea at sunrise, its line running to a float that dips now and then, and a fish passing below. */
private fun DrawScope.boatScene(t: Float, ink: SceneInk) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    val horizon = h * 0.55f
    drawArc(ink.warm.copy(alpha = 0.45f), 180f, 180f, true, Offset(w * 0.76f - 26 * d, horizon - 26 * d), Size(52 * d, 52 * d))
    sea(horizon, 3 * d, w / 1.4f, t * 0.7f, ink.accent.copy(alpha = 0.35f), ink.accent.copy(alpha = 0.08f))

    val boat = Offset(w * 0.32f, horizon + 2 * d + 3 * d * sin(t * 1.4f))
    val tilt = 3f * sin(t * 1.4f + 0.6f)
    rotate(tilt, boat) {
        val hull = Path().apply {
            moveTo(boat.x - 22 * d, boat.y - 5 * d); lineTo(boat.x + 22 * d, boat.y - 5 * d)
            lineTo(boat.x + 15 * d, boat.y + 5 * d); lineTo(boat.x - 17 * d, boat.y + 5 * d); close()
        }
        drawPath(hull, ink.surface)
        drawPath(hull, ink.ink, style = Stroke(1.3f * d))
        drawRect(ink.ink, Offset(boat.x - 8 * d, boat.y - 14 * d), Size(10 * d, 9 * d), style = Stroke(1.3f * d))
        drawLine(ink.ink, Offset(boat.x + 6 * d, boat.y - 6 * d), Offset(boat.x + 28 * d, boat.y - 26 * d), 1.3f * d, StrokeCap.Round)
    }
    val angle = tilt / 180f * PI.toFloat()
    val tip = Offset(boat.x + 28 * d * cos(angle) + 26 * d * sin(angle), boat.y + 28 * d * sin(angle) - 26 * d * cos(angle))
    val dip = max(0f, sin(t * 0.9f)).pow(8) * 4 * d
    val bob = Offset(w * 0.6f, horizon + 10 * d + 2 * d * sin(t * 1.4f + 1f) + dip)
    drawPath(Path().apply { moveTo(tip.x, tip.y); cubicTo(tip.x + 18 * d, tip.y, bob.x - 6 * d, tip.y + 4 * d, bob.x, bob.y - 3 * d) },
        ink.ink.copy(alpha = 0.35f), style = Stroke(0.8f * d))
    sea(horizon + 10 * d, 4 * d, w / 1.1f, -t * 0.9f, ink.accent.copy(alpha = 0.25f), ink.accent.copy(alpha = 0.10f), 1f)
    drawArc(ink.accent, 180f, 180f, true, Offset(bob.x - 3 * d, bob.y - 5 * d), Size(6 * d, 6 * d))
    drawArc(ink.accent, 0f, 180f, false, Offset(bob.x - 3 * d, bob.y - 5 * d), Size(6 * d, 6 * d), style = Stroke(d))
    sea(horizon + 24 * d, 3 * d, w / 0.9f, t * 0.6f, ink.accent.copy(alpha = 0.18f), ink.accent.copy(alpha = 0.10f), 1f)
    val swim = (t * 0.1f) % 1f
    fish(Offset(-20 * d + swim * (w + 40 * d), h - 13 * d + 2 * d * sin(t * 2f)), 20 * d, 0f, ink.accent.copy(alpha = 0.45f), 1.5f * d * sin(t * 9f))
}

// Fishing spots on the sonar (share of its radius across and down); the fifth is the best one.
private val spots = listOf(
    floatArrayOf(-0.5f, -0.3f), floatArrayOf(0.4f, -0.5f), floatArrayOf(0.6f, 0.3f), floatArrayOf(-0.3f, 0.55f),
    floatArrayOf(0.12f, 0.22f), floatArrayOf(-0.72f, 0.2f), floatArrayOf(0.78f, -0.12f),
)

/** A fish-finder sonar sweeping round; nearby spots light up as the beam passes, the best one in green. */
private fun DrawScope.sonarScene(t: Float, ink: SceneInk) {
    val d = 1.dp.toPx()
    val center = Offset(size.width / 2, size.height / 2)
    val radius = size.height * 0.4f
    for (i in 1..3) drawCircle(ink.accent.copy(alpha = 0.18f), radius * i / 3, center, style = Stroke(d))
    val sweep = (t * 1.2f) % TAU
    rotate(sweep * 180f / PI.toFloat(), center) {
        drawCircle(Brush.sweepGradient(0f to ink.accent.copy(alpha = 0f), 0.72f to ink.accent.copy(alpha = 0f), 1f to ink.accent.copy(alpha = 0.16f),
            center = center), radius, center)
    }
    drawLine(ink.accent.copy(alpha = 0.7f), center, Offset(center.x + radius * cos(sweep), center.y + radius * sin(sweep)), 1.3f * d, StrokeCap.Round)
    spots.forEachIndexed { i, (u, v) ->
        val spot = Offset(center.x + u * radius, center.y + v * radius)
        val bearing = (atan2(spot.y - center.y, spot.x - center.x) + TAU) % TAU
        val lit = max(0f, 1f - ((sweep - bearing + TAU) % TAU) / 2f)
        drawCircle(if (i == 4 && lit > 0.2f) ink.good.copy(alpha = 0.4f + lit * 0.6f) else ink.accent.copy(alpha = 0.25f + lit * 0.6f), 2.6f * d, spot)
    }
    drawCircle(ink.ink, 2.5f * d, center)
}

/** The day's hours as bars rippling like a forecast chart; a scanner passes and the best hours fill in. */
private fun DrawScope.hoursScene(t: Float, ink: SceneInk) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    val n = 16; val best = 10
    val pad = 16 * d
    val barWidth = (w - pad * 2) / n
    val base = h - 14 * d
    val tallest = h - 30 * d
    val scan = pad + ((t * 0.32f) % 1.25f) * (w - pad * 2)
    val found = scan > pad + best * barWidth
    for (i in 0 until n) {
        val boost = if (i in best until best + 3) 0.2f else 0f
        val value = 0.35f + 0.25f * sin(i * 0.7f + t * 1.2f) + 0.15f * sin(i * 1.9f - t) + boost
        val height = max(6 * d, min(1f, value) * tallest)
        val x = pad + i * barWidth + 2 * d
        val near = max(0f, 1f - abs(x - scan) / (30 * d))
        val color = if (found && boost > 0f) ink.accent.copy(alpha = 0.85f) else ink.accent.copy(alpha = 0.14f + near * 0.25f)
        drawRoundRect(color, Offset(x, base - height), Size(barWidth - 4 * d, height), CornerRadius(3 * d))
    }
    if (scan < w - pad) drawRect(ink.ink.copy(alpha = 0.35f), Offset(scan - 0.5f * d, 10 * d), Size(d, base - 10 * d))
}

/** A lighthouse on a headland at dusk, its beam turning across the sea, and the moon over the water. */
private fun DrawScope.lighthouseScene(t: Float, ink: SceneInk) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    val horizon = h * 0.64f
    val moon = Offset(w * 0.84f, h * 0.24f)
    drawCircle(ink.surface, 8 * d, moon)
    drawCircle(ink.ink.copy(alpha = 0.3f), 8 * d, moon, style = Stroke(1.2f * d))

    val tower = w * 0.18f
    val lamp = Offset(tower, horizon - 46 * d)
    // The beam turns: long when it points across the sea, a glow when it faces us.
    val turn = t * 1.0f
    val reach = sin(turn)
    val length = abs(reach) * w * 0.95f
    if (length > 4 * d) {
        val end = lamp.x + (if (reach >= 0f) 1f else -1f) * length
        drawPath(Path().apply {
            moveTo(lamp.x, lamp.y - 1.5f * d); lineTo(end, lamp.y - 12 * d * abs(reach)); lineTo(end, lamp.y + 16 * d * abs(reach)); lineTo(lamp.x, lamp.y + 1.5f * d); close()
        }, Brush.horizontalGradient(listOf(ink.warm.copy(alpha = 0.55f), ink.warm.copy(alpha = 0f)), startX = lamp.x, endX = end))
    }
    sea(horizon, 2.5f * d, w / 1.2f, t * 0.6f, ink.accent.copy(alpha = 0.35f), ink.accent.copy(alpha = 0.08f))
    for (i in 0 until 3) {
        val y = horizon + 10 * d + i * 7 * d
        val half = (12 - i * 3) * d * (0.75f + 0.25f * sin(t * 1.6f + i))
        drawLine(ink.accent.copy(alpha = 0.25f), Offset(moon.x - half, y), Offset(moon.x + half, y), 1.2f * d, StrokeCap.Round)
    }
    drawPath(Path().apply {
        moveTo(0f, horizon - 10 * d)
        cubicTo(w * 0.08f, horizon - 18 * d, w * 0.26f, horizon - 16 * d, w * 0.36f, horizon + 6 * d)
        lineTo(w * 0.42f, h); lineTo(0f, h); close()
    }, ink.ink.copy(alpha = 0.08f))
    val baseY = horizon - 13 * d
    val towerPath = Path().apply {
        moveTo(tower - 7 * d, baseY); lineTo(tower + 7 * d, baseY); lineTo(tower + 4.5f * d, lamp.y + 5 * d); lineTo(tower - 4.5f * d, lamp.y + 5 * d); close()
    }
    drawPath(towerPath, ink.surface)
    clipPath(towerPath) {
        drawRect(ink.accent.copy(alpha = 0.45f), Offset(tower - 8 * d, baseY - 12 * d), Size(16 * d, 4.5f * d))
        drawRect(ink.accent.copy(alpha = 0.45f), Offset(tower - 8 * d, baseY - 23 * d), Size(16 * d, 4.5f * d))
    }
    drawPath(towerPath, ink.ink, style = Stroke(1.2f * d))
    val facing = max(0f, cos(turn)).pow(3)
    if (facing > 0.02f) drawCircle(Brush.radialGradient(listOf(ink.warm.copy(alpha = 0.7f * facing), ink.warm.copy(alpha = 0f)), center = lamp,
        radius = 18 * d), 18 * d, lamp)
    drawRect(ink.warm, Offset(tower - 3.5f * d, lamp.y - 2.5f * d), Size(7 * d, 7 * d))
    drawRect(ink.ink, Offset(tower - 3.5f * d, lamp.y - 2.5f * d), Size(7 * d, 7 * d), style = Stroke(1.2f * d))
    drawPath(Path().apply { moveTo(tower - 5.5f * d, lamp.y - 2.5f * d); lineTo(tower + 5.5f * d, lamp.y - 2.5f * d); lineTo(tower, lamp.y - 8 * d); close() }, ink.ink)
}

// Each fish's place in the school: offset across, offset down (dp) and size (dp).
private val school = listOf(
    floatArrayOf(0f, 0f, 17f), floatArrayOf(-9f, 11f, 13f), floatArrayOf(8f, -11f, 13f), floatArrayOf(-4f, -3f, 12f),
    floatArrayOf(12f, 8f, 11f), floatArrayOf(-12f, -9f, 12f), floatArrayOf(3f, 14f, 11f), floatArrayOf(-7f, 5f, 13f),
    floatArrayOf(9f, -5f, 11f), floatArrayOf(-3f, 10f, 12f),
)

/** Underwater: kelp swaying, a lure dangling, and a school of fish weaving a figure of eight behind its leader. */
private fun DrawScope.schoolScene(t: Float, ink: SceneInk) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    for (i in 0 until 3) {
        val x = w * (0.18f + i * 0.3f) + 8 * d * sin(t * 0.5f + i)
        drawPath(Path().apply { moveTo(x, 0f); lineTo(x + 22 * d, 0f); lineTo(x + 56 * d, h); lineTo(x + 26 * d, h); close() },
            ink.accent.copy(alpha = 0.04f))
    }
    sea(5 * d, 2 * d, w / 1.5f, t * 0.9f, ink.accent.copy(alpha = 0.3f), null, 1f)

    val lure = Offset(w * 0.72f + 3 * d * sin(t * 0.9f), h * 0.32f + 5 * d * sin(t * 1.3f))
    drawLine(ink.ink.copy(alpha = 0.3f), Offset(w * 0.72f, 6 * d), lure, 0.8f * d)
    rotate(16f * sin(t * 3f), lure) { drawOval(ink.warm, Offset(lure.x - 2.5f * d, lure.y), Size(5 * d, 9 * d)) }

    val center = Offset(w / 2, h * 0.5f)
    val across = w * 0.3f; val down = h * 0.22f
    school.forEachIndexed { i, (ox, oy, length) ->
        val p = t * 0.6f - i * 0.045f
        val heading = atan2(down * 2 * cos(2 * p), across * cos(p))
        fish(Offset(center.x + across * sin(p) + ox * d, center.y + down * sin(2 * p) + oy * d), length * d, heading,
            if (i == 0) ink.accent.copy(alpha = 0.9f) else ink.accent.copy(alpha = 0.38f), 1.2f * d * sin(t * 10f + i))
    }
    listOf(0.05f to 70f, 0.11f to 52f, 0.9f to 76f, 0.96f to 50f).forEachIndexed { i, (fx, tall) ->
        val path = Path().apply {
            moveTo(w * fx, h)
            for (seg in 1..8) {
                val k = seg / 8f
                lineTo(w * fx + sin(t * 1.1f + i + seg * 0.45f) * k * 8 * d, h - k * tall * d)
            }
        }
        drawPath(path, ink.good.copy(alpha = 0.35f), style = Stroke(4 * d, cap = StrokeCap.Round))
    }
}

/** A round tide gauge filling and draining as the moon circles it, with a ring turning round the rim. */
private fun DrawScope.tideGaugeScene(t: Float, ink: SceneInk) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    val center = Offset(w / 2, h / 2)
    val radius = h * 0.32f
    val orbit = t * 0.5f
    val moon = Offset(center.x + w * 0.28f * cos(orbit), center.y - h * 0.3f * sin(orbit))
    fun drawMoon() {
        drawCircle(ink.surface, 6 * d, moon)
        drawCircle(ink.ink.copy(alpha = 0.45f), 6 * d, moon, style = Stroke(1.2f * d))
    }
    if (sin(orbit) > 0f) drawMoon()

    // High water twice for each turn of the moon.
    val level = 0.5f + 0.2f * cos(2 * orbit)
    clipPath(Path().apply { addOval(Rect(center, radius)) }) {
        drawCircle(ink.surface, radius, center)
        val surface = center.y + radius - level * 2 * radius
        sea(surface - 2 * d, 3 * d, radius * 1.2f, t * 1.8f, ink.accent.copy(alpha = 0.2f), ink.accent.copy(alpha = 0.07f), 1f)
        sea(surface + 2 * d, 3 * d, radius * 0.9f, -t * 2.2f + 1f, ink.accent.copy(alpha = 0.5f), ink.accent.copy(alpha = 0.12f), 1.2f)
    }
    drawCircle(ink.ink.copy(alpha = 0.2f), radius, center, style = Stroke(1.2f * d))
    for (i in 0 until 24) {
        val a = i / 24f * TAU
        val outer = radius + 8 * d
        val inner = outer - (if (i % 6 == 0) 4 else 2) * d
        drawLine(ink.ink.copy(alpha = 0.2f), Offset(center.x + inner * cos(a), center.y + inner * sin(a)),
            Offset(center.x + outer * cos(a), center.y + outer * sin(a)), d)
    }
    val ring = radius + 13 * d
    drawArc(ink.accent.copy(alpha = 0.8f), (t * 110f) % 360f, 60f, false, Offset(center.x - ring, center.y - ring), Size(ring * 2, ring * 2),
        style = Stroke(2.5f * d, cap = StrokeCap.Round))
    if (sin(orbit) <= 0f) drawMoon()
}
