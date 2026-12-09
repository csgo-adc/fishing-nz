package nz.fishingnz.app.ui

import android.provider.Settings
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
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
 * What Home's best-window card and the Fishing windows screen show while windows are being found: one of six small
 * sea scenes, picked at random each time (never the same one twice in a row), over a caption that steps through what
 * the search compares. The iPhone app draws the same scenes (`WindowLoadingScene.swift`). With "Remove animations"
 * on, the scene holds still and only the caption changes. See docs/window-loading-scenes.md.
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

/** What the search compares, one at a time; the boat scene's chips follow the first four. */
private val captions = listOf(
    "Reading the tides…", "Checking the wind…", "Measuring the waves…", "Lining up sunrise and sunset…", "Picking your best window…",
)
private val chips = listOf("Tide", "Wind", "Waves", "Sun")
private const val CAPTION_MS = 1_800L
// The moment a still scene shows: everything is in view and the hourly scan has found its best hours.
private const val STILL_TIME = 2.4f

private val Night = LaunchScene.Night
private val Deep = LaunchScene.Deep
private val SkyMid = Color(0xFF163E80)
private val Dawn = Color(0xFFF0A67E)
private val WaveBack = Color(0xFF3E7BD6)
private val WaveMid = Color(0xFF1F4FC4)
private val Water = Color(0xFF0A2BB0)
private val Foam = Color(0xFFBFE7F5)
private val SunCore = Color(0xFFFFE9C9)
private val SunGlow = Color(0xFFF9B783)
private val Sonar = Color(0xFF7FE7C8)
private val Bobber = Color(0xFFE8743B)
private val Rock = Color(0xFF07122E)
private val Kelp = Color(0xFF2E8B6E)
private const val TAU = (2 * PI).toFloat()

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

    Box(modifier.fillMaxWidth().height(180.dp).clip(RoundedCornerShape(18.dp)).background(Night).semantics(mergeDescendants = true) {}) {
        Canvas(Modifier.fillMaxSize()) {
            val t = clock.value
            when (scene) {
                0 -> boatScene(t)
                1 -> sonarScene(t)
                2 -> hoursScene(t)
                3 -> lighthouseScene(t)
                4 -> schoolScene(t)
                else -> tideGaugeScene(t)
            }
            // A shade along the bottom keeps the caption readable over every scene.
            val shade = 74.dp.toPx()
            drawRect(Brush.verticalGradient(listOf(Color.Transparent, Night.copy(alpha = 0.8f)), startY = size.height - shade, endY = size.height),
                topLeft = Offset(0f, size.height - shade))
        }
        if (scene == 0) ConditionChips(step, Modifier.align(Alignment.TopStart).padding(12.dp))
        Column(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp)) {
            Crossfade(captions[step], animationSpec = tween(if (still) 0 else 350), label = "caption") {
                Text(it, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text(detail, color = Foam, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Tide, Wind, Waves and Sun light up one by one as the caption moves on. */
@Composable private fun ConditionChips(step: Int, modifier: Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        chips.forEachIndexed { index, name ->
            val on = index <= step
            Text(name, color = if (on) Night else Color(0xFFBFD3FF), fontSize = 11.sp, fontWeight = FontWeight.Medium,
                modifier = Modifier.background(if (on) Foam else Color.Transparent, RoundedCornerShape(50))
                    .border(0.6.dp, if (on) Foam else Color.White.copy(alpha = 0.3f), RoundedCornerShape(50))
                    .padding(horizontal = 8.dp, vertical = 2.dp))
        }
    }
}

// Fixed star positions: share of width, share of the sky's height, radius in dp, twinkle offset.
private val stars = listOf(
    floatArrayOf(0.08f, 0.14f, 1.2f, 0.0f), floatArrayOf(0.22f, 0.40f, 0.9f, 0.8f), floatArrayOf(0.38f, 0.10f, 1.1f, 1.9f),
    floatArrayOf(0.55f, 0.30f, 0.8f, 2.7f), floatArrayOf(0.64f, 0.08f, 1.3f, 3.5f), floatArrayOf(0.92f, 0.22f, 1.0f, 4.2f),
    floatArrayOf(0.30f, 0.62f, 0.8f, 5.0f), floatArrayOf(0.86f, 0.55f, 0.9f, 5.7f), floatArrayOf(0.47f, 0.50f, 0.7f, 1.3f),
)

private fun DrawScope.starField(bottom: Float, t: Float, strength: Float = 1f) = stars.forEach { (fx, fy, r, offset) ->
    val twinkle = 0.35f + 0.5f * sin(t * 1.7f + offset).pow(2)
    drawCircle(Color.White.copy(alpha = twinkle * strength), r.dp.toPx(), Offset(fx * size.width, fy * bottom))
}

private fun DrawScope.dawnSky(horizon: Float) = drawRect(
    Brush.verticalGradient(0f to Night, 0.65f to SkyMid, 1f to Dawn, startY = 0f, endY = horizon), size = Size(size.width, horizon + 2f))

/** A band of sea whose top edge rolls along [baseline]. */
private fun DrawScope.swell(baseline: Float, amplitude: Float, wavelength: Float, phase: Float, brush: Brush) {
    val step = 6.dp.toPx()
    val path = Path().apply {
        moveTo(0f, size.height)
        var x = 0f
        while (x <= size.width + step) { lineTo(x, baseline + amplitude * sin(x / wavelength * TAU + phase)); x += step }
        lineTo(size.width, size.height)
        close()
    }
    drawPath(path, brush)
}

/** A small fish facing [heading] (radians, 0 = right), its tail swinging by [wag]. */
private fun DrawScope.fish(center: Offset, length: Float, heading: Float, color: Color, wag: Float) {
    rotate(heading * 180f / PI.toFloat(), center) {
        drawOval(color, Offset(center.x - length * 0.5f, center.y - length * 0.22f), Size(length, length * 0.44f))
        drawPath(Path().apply {
            moveTo(center.x - length * 0.38f, center.y)
            lineTo(center.x - length * 0.8f, center.y - length * 0.28f + wag)
            lineTo(center.x - length * 0.8f, center.y + length * 0.28f + wag)
            close()
        }, color)
        drawCircle(Night, length * 0.055f, Offset(center.x + length * 0.27f, center.y - length * 0.05f))
    }
}

private fun DrawScope.bubbles(t: Float, from: Float, rise: Float) {
    for (i in 0 until 5) {
        val q = (t * 0.18f + i * 0.21f) % 1f
        drawCircle(Color.White.copy(alpha = 0.5f * (1f - q)), (1.5f + i % 2).dp.toPx(),
            Offset(size.width * (0.15f + i * 0.18f) + 4.dp.toPx() * sin(q * 9f + i), from - q * rise), style = Stroke(1.dp.toPx()))
    }
}

/** A boat bobbing at dawn, its line running down to a float that dips now and then, and a fish swimming past below. */
private fun DrawScope.boatScene(t: Float) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    val horizon = h * 0.45f
    dawnSky(horizon)
    starField(horizon * 0.6f, t, 0.6f)
    val sun = Offset(w * 0.76f, horizon)
    val sunRadius = 46 * d * (1 + 0.05f * sin(t * 1.3f))
    drawCircle(Brush.radialGradient(0f to SunCore, 0.4f to SunGlow, 1f to Dawn.copy(alpha = 0f), center = sun, radius = sunRadius), sunRadius, sun)
    swell(horizon - 2 * d, 3 * d, w / 1.4f, t * 0.9f, SolidColor(WaveBack))

    val boat = Offset(w * 0.34f, horizon + 6 * d + 4 * d * sin(t * 1.6f))
    val tilt = 3.5f * sin(t * 1.6f + 0.6f)
    rotate(tilt, boat) {
        drawPath(Path().apply {
            moveTo(boat.x - 26 * d, boat.y - 6 * d); lineTo(boat.x + 26 * d, boat.y - 6 * d)
            lineTo(boat.x + 18 * d, boat.y + 6 * d); lineTo(boat.x - 20 * d, boat.y + 6 * d); close()
        }, Color(0xFFF4F1EA))
        drawRect(Bobber, Offset(boat.x - 26 * d, boat.y - 8 * d), Size(52 * d, 3 * d))
        drawRect(Color(0xFFDCE8FF), Offset(boat.x - 10 * d, boat.y - 18 * d), Size(12 * d, 12 * d))
        drawLine(Color(0xFFDCE8FF), Offset(boat.x + 8 * d, boat.y - 8 * d), Offset(boat.x + 34 * d, boat.y - 32 * d), 1.4f * d, StrokeCap.Round)
    }
    val angle = tilt / 180f * PI.toFloat()
    val tip = Offset(boat.x + 34 * d * cos(angle) + 32 * d * sin(angle), boat.y + 34 * d * sin(angle) - 32 * d * cos(angle))
    val dip = max(0f, sin(t * 0.9f)).pow(8) * 5 * d
    val bob = Offset(w * 0.6f, horizon + 14 * d + 3 * d * sin(t * 1.6f + 1f) + dip)
    drawPath(Path().apply { moveTo(tip.x, tip.y); cubicTo(tip.x + 20 * d, tip.y, bob.x - 4 * d, tip.y + 4 * d, bob.x, bob.y - 2 * d) },
        Color.White.copy(alpha = 0.55f), style = Stroke(0.8f * d))
    swell(horizon + 10 * d, 5 * d, w / 1.1f, -t * 1.2f + 1.2f, SolidColor(WaveMid))
    drawArc(Bobber, 180f, 180f, true, Offset(bob.x - 3.5f * d, bob.y - 5.5f * d), Size(7 * d, 7 * d))
    drawArc(Color.White, 0f, 180f, true, Offset(bob.x - 3.5f * d, bob.y - 5.5f * d), Size(7 * d, 7 * d))
    swell(horizon + 24 * d, 4 * d, w / 0.9f, t * 0.8f + 2.4f, Brush.verticalGradient(listOf(Water, Deep), startY = horizon + 20 * d, endY = h))
    drawLine(Color.White.copy(alpha = 0.25f), Offset(bob.x, bob.y + 2 * d), Offset(bob.x, h * 0.7f), d,
        pathEffect = PathEffect.dashPathEffect(floatArrayOf(2 * d, 3 * d)))
    val swim = (t * 0.12f) % 1f
    fish(Offset(-30 * d + swim * (w + 60 * d), h * 0.64f + 5 * d * sin(t * 2f)), 22 * d, 0f, Foam, 2 * d * sin(t * 10f))
    bubbles(t, h - 26 * d, 64 * d)
}

// Fishing spots on the sonar (share of the screen's diameter across and down); the fifth is the best one.
private val spots = listOf(
    floatArrayOf(0.30f, 0.40f), floatArrayOf(0.70f, 0.25f), floatArrayOf(0.20f, 0.68f), floatArrayOf(0.80f, 0.60f),
    floatArrayOf(0.58f, 0.74f), floatArrayOf(0.45f, 0.18f), floatArrayOf(0.86f, 0.36f),
)

/** A fish-finder sonar sweeping round, nearby spots pinging as the beam passes. */
private fun DrawScope.sonarScene(t: Float) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    drawRect(Brush.verticalGradient(listOf(Water, Deep)))
    val center = Offset(w / 2, h * 0.4f)
    val radius = h * 0.34f
    drawCircle(Night.copy(alpha = 0.35f), radius, center)
    for (i in 1..3) drawCircle(Foam.copy(alpha = 0.18f), radius * i / 3, center, style = Stroke(d))
    drawLine(Foam.copy(alpha = 0.14f), Offset(center.x - radius, center.y), Offset(center.x + radius, center.y), d)
    drawLine(Foam.copy(alpha = 0.14f), Offset(center.x, center.y - radius), Offset(center.x, center.y + radius), d)
    // A ring spreading out from the boat once a turn.
    val turn = (t * 1.5f) / TAU
    val ping = turn % 1f
    drawCircle(Sonar.copy(alpha = 0.35f * (1 - ping)), radius * ping, center, style = Stroke(1.5f * d))

    val sweep = (t * 1.5f) % TAU
    rotate(sweep * 180f / PI.toFloat(), center) {
        drawCircle(Brush.sweepGradient(0f to Sonar.copy(alpha = 0f), 0.72f to Sonar.copy(alpha = 0f), 1f to Sonar.copy(alpha = 0.38f), center = center), radius, center)
    }
    drawLine(Sonar, center, Offset(center.x + radius * cos(sweep), center.y + radius * sin(sweep)), 1.5f * d, StrokeCap.Round)
    spots.forEachIndexed { i, (u, v) ->
        val spot = Offset(center.x - radius + u * 2 * radius * 0.95f, center.y - radius + v * 2 * radius * 0.95f)
        val bearing = (atan2(spot.y - center.y, spot.x - center.x) + TAU) % TAU
        val behind = (sweep - bearing + TAU) % TAU
        val lit = max(0f, 1f - behind / 2.2f)
        if (lit > 0f) drawCircle(Sonar.copy(alpha = lit * 0.8f), (3 + (1 - lit) * 10) * d, spot, style = Stroke(d))
        val best = i == 4
        drawCircle(if (best && lit > 0.2f) SunGlow.copy(alpha = 0.5f + lit / 2) else Foam.copy(alpha = 0.25f + lit * 0.75f),
            (if (best) 3.5f else 2.5f) * d, spot)
    }
    drawCircle(Color.White, 3 * d, center)
}

/** The day's hours as bars rippling like a forecast chart, a scanner sweeping across, and the best hours turning gold. */
private fun DrawScope.hoursScene(t: Float) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    drawRect(Brush.verticalGradient(listOf(Night, SkyMid)))
    val n = 16; val best = 10
    val pad = 16 * d
    val barWidth = (w - pad * 2) / n
    val base = h * 0.64f
    val tallest = base - 26 * d
    val scan = pad + ((t * 0.35f) % 1.25f) * (w - pad * 2)
    val found = scan > pad + best * barWidth
    drawLine(Foam.copy(alpha = 0.25f), Offset(pad, base + 3 * d), Offset(w - pad, base + 3 * d), d)
    for (i in 0 until n) {
        val boost = if (i in best until best + 3) 0.25f else 0f
        val value = 0.35f + 0.28f * sin(i * 0.7f + t * 1.4f) + 0.18f * sin(i * 1.9f - t) + boost
        val height = max(8 * d, min(1f, value) * tallest)
        val x = pad + i * barWidth + 2 * d
        val near = max(0f, 1f - abs(x + barWidth / 2 - scan) / (30 * d))
        val color = if (found && boost > 0f) SunGlow else Color(0xFF7FB4F0).copy(alpha = 0.45f + near * 0.5f)
        drawRoundRect(color, Offset(x, base - height), Size(barWidth - 4 * d, height), CornerRadius(3 * d))
    }
    if (found) {
        val left = pad + best * barWidth - d
        drawRoundRect(SunCore, Offset(left, 14 * d), Size(barWidth * 3 + 2 * d, base - 8 * d), CornerRadius(6 * d), style = Stroke(1.5f * d))
        sparkle(Offset(left + barWidth * 1.5f, 14 * d), (4 + 1.5f * sin(t * 6f)) * d)
    }
    if (scan < w - pad) {
        drawRect(Foam.copy(alpha = 0.16f), Offset(scan - 12 * d, 10 * d), Size(24 * d, base - 4 * d))
        drawRect(Foam, Offset(scan - 0.75f * d, 10 * d), Size(1.5f * d, base - 4 * d))
    }
}

/** A four-pointed glint. */
private fun DrawScope.sparkle(center: Offset, radius: Float) {
    val inner = radius * 0.28f
    drawPath(Path().apply {
        moveTo(center.x, center.y - radius); lineTo(center.x + inner, center.y - inner); lineTo(center.x + radius, center.y)
        lineTo(center.x + inner, center.y + inner); lineTo(center.x, center.y + radius); lineTo(center.x - inner, center.y + inner)
        lineTo(center.x - radius, center.y); lineTo(center.x - inner, center.y - inner); close()
    }, SunCore)
}

/** A lighthouse on a headland at night, its beam turning across the sea under a full moon. */
private fun DrawScope.lighthouseScene(t: Float) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    val horizon = h * 0.56f
    drawRect(Brush.verticalGradient(0f to Night, 1f to SkyMid, startY = 0f, endY = horizon), size = Size(w, horizon + 2f))
    starField(horizon, t)
    val moon = Offset(w * 0.84f, h * 0.2f)
    drawCircle(Brush.radialGradient(0f to Foam.copy(alpha = 0.35f), 1f to Foam.copy(alpha = 0f), center = moon, radius = 26 * d), 26 * d, moon)
    drawCircle(Color(0xFFF2F6FF), 9 * d, moon)
    drawCircle(Color(0xFFD5DEEF), 2 * d, Offset(moon.x - 3 * d, moon.y - 2 * d))
    drawCircle(Color(0xFFD5DEEF), 1.4f * d, Offset(moon.x + 3 * d, moon.y + 3 * d))

    val tower = w * 0.17f
    val lamp = Offset(tower, horizon - 58 * d)
    // The beam turns: long when it points across the sea, a flash when it faces us.
    val turn = t * 1.1f
    val reach = sin(turn)
    val direction = if (reach >= 0f) 1f else -1f
    val length = abs(reach) * w * 1.05f
    if (length > 4 * d) {
        val end = lamp.x + direction * length
        drawPath(Path().apply {
            moveTo(lamp.x, lamp.y - 2 * d); lineTo(end, lamp.y - 16 * d * abs(reach)); lineTo(end, lamp.y + 24 * d * abs(reach)); lineTo(lamp.x, lamp.y + 2 * d); close()
        }, Brush.horizontalGradient(listOf(Color(0xFFFFF1C9).copy(alpha = 0.55f), Color(0xFFFFF1C9).copy(alpha = 0f)), startX = lamp.x, endX = end))
    }
    swell(horizon - 2 * d, 2.5f * d, w / 1.3f, t * 0.7f, SolidColor(WaveMid))
    swell(horizon + 10 * d, 4 * d, w / 0.95f, -t * 0.9f + 1f, Brush.verticalGradient(listOf(Water, Deep), startY = horizon, endY = h))
    // The moon and the beam glinting on the water.
    for (i in 0 until 5) {
        val y = horizon + 8 * d + i * 7 * d
        val half = (14 - i * 2) * d * (0.7f + 0.3f * sin(t * 2f + i))
        drawLine(Color(0xFFF2F6FF).copy(alpha = 0.35f * (1 - i / 6f)), Offset(moon.x - half, y), Offset(moon.x + half, y), 2 * d, StrokeCap.Round)
    }
    if (reach > 0.2f) {
        val x = lamp.x + length * 0.75f
        drawLine(Color(0xFFFFF1C9).copy(alpha = 0.4f * reach), Offset(x - 26 * d, horizon + 6 * d), Offset(x + 26 * d, horizon + 6 * d), 2 * d, StrokeCap.Round)
    }
    // Headland, tower and lamp.
    drawPath(Path().apply {
        moveTo(0f, horizon - 14 * d)
        cubicTo(w * 0.08f, horizon - 24 * d, w * 0.24f, horizon - 22 * d, w * 0.34f, horizon + 6 * d)
        lineTo(w * 0.40f, h); lineTo(0f, h); close()
    }, Rock)
    val baseY = horizon - 18 * d
    drawPath(Path().apply {
        moveTo(tower - 8 * d, baseY); lineTo(tower + 8 * d, baseY); lineTo(tower + 5.5f * d, lamp.y + 6 * d); lineTo(tower - 5.5f * d, lamp.y + 6 * d); close()
    }, Color(0xFFF4F1EA))
    drawRect(Color(0xFFD9443A), Offset(tower - 7.4f * d, baseY - 14 * d), Size(14.8f * d, 6 * d))
    drawRect(Color(0xFFD9443A), Offset(tower - 6.4f * d, baseY - 28 * d), Size(12.8f * d, 6 * d))
    val facing = max(0f, cos(turn)).pow(3)
    drawCircle(Brush.radialGradient(0f to Color(0xFFFFF1C9).copy(alpha = 0.9f), 1f to Color(0xFFFFF1C9).copy(alpha = 0f), center = lamp,
        radius = (8 + 22 * facing) * d), (8 + 22 * facing) * d, lamp)
    drawRect(Color(0xFFFFE6A8), Offset(tower - 4 * d, lamp.y - 3 * d), Size(8 * d, 8 * d))
    drawPath(Path().apply { moveTo(tower - 6 * d, lamp.y - 3 * d); lineTo(tower + 6 * d, lamp.y - 3 * d); lineTo(tower, lamp.y - 10 * d); close() }, Rock)
}

// Each fish's place in the school: offset across, offset down (dp) and size (dp).
private val school = listOf(
    floatArrayOf(0f, 0f, 19f), floatArrayOf(-9f, 13f, 15f), floatArrayOf(8f, -13f, 15f), floatArrayOf(-4f, -3f, 14f),
    floatArrayOf(12f, 9f, 13f), floatArrayOf(-12f, -10f, 14f), floatArrayOf(3f, 17f, 13f), floatArrayOf(-7f, 6f, 15f),
    floatArrayOf(9f, -6f, 13f), floatArrayOf(-3f, 12f, 14f), floatArrayOf(6f, 3f, 13f), floatArrayOf(-10f, -15f, 13f),
)

/** Underwater: sunbeams through the surface, kelp swaying, a lure dangling and a school of fish weaving a figure of eight. */
private fun DrawScope.schoolScene(t: Float) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    drawRect(Brush.verticalGradient(0f to WaveBack, 0.45f to Water, 1f to Deep))
    for (i in 0 until 4) {
        val x = w * (0.12f + i * 0.26f) + 10 * d * sin(t * 0.5f + i)
        val alpha = 0.07f + 0.05f * sin(t * 0.8f + i * 1.7f)
        drawPath(Path().apply { moveTo(x, 0f); lineTo(x + 26 * d, 0f); lineTo(x + 70 * d, h); lineTo(x + 30 * d, h); close() }, Color.White.copy(alpha = alpha))
    }
    drawLine(Foam.copy(alpha = 0.35f), Offset(0f, 3 * d), Offset(w, 3 * d), 2 * d)

    // The lure on its line.
    val lure = Offset(w * 0.72f + 4 * d * sin(t * 0.9f), h * 0.3f + 6 * d * sin(t * 1.3f))
    drawLine(Color.White.copy(alpha = 0.45f), Offset(w * 0.72f, 0f), lure, 0.8f * d)
    rotate(18f * sin(t * 3f), lure) {
        drawOval(SunGlow, Offset(lure.x - 3 * d, lure.y), Size(6 * d, 11 * d))
        drawOval(Bobber, Offset(lure.x - 1.5f * d, lure.y + 6 * d), Size(3 * d, 4 * d))
    }

    // The school follows its leader round a figure of eight; the leader is gold.
    val center = Offset(w / 2, h * 0.4f)
    val across = w * 0.3f; val down = h * 0.2f
    school.forEachIndexed { i, (ox, oy, length) ->
        val p = t * 0.7f - i * 0.045f
        val x = center.x + across * sin(p) + ox * d
        val y = center.y + down * sin(2 * p) + oy * d
        val heading = atan2(down * 2 * cos(2 * p), across * cos(p))
        fish(Offset(x, y), length * d, heading, if (i == 0) SunGlow else Foam.copy(alpha = 0.75f + 0.25f * sin(i.toFloat())), 1.5f * d * sin(t * 12f + i))
    }

    // Kelp swaying up from the bottom on both sides.
    listOf(0.05f to 92f, 0.11f to 70f, 0.88f to 98f, 0.95f to 66f, 0.82f to 54f).forEachIndexed { i, (fx, tall) ->
        val path = Path().apply {
            moveTo(w * fx, h)
            for (seg in 1..8) {
                val k = seg / 8f
                lineTo(w * fx + sin(t * 1.2f + i + seg * 0.45f) * k * 10 * d, h - k * tall * d)
            }
        }
        drawPath(path, Kelp.copy(alpha = 0.85f), style = Stroke(5 * d, cap = StrokeCap.Round))
    }
    bubbles(t, h - 30 * d, 90 * d)
}

/** A round tide gauge filling and draining as the moon circles it, with a ring turning round the rim. */
private fun DrawScope.tideGaugeScene(t: Float) {
    val w = size.width; val h = size.height; val d = 1.dp.toPx()
    drawRect(Brush.verticalGradient(listOf(Night, SkyMid)))
    starField(h * 0.8f, t)
    val center = Offset(w / 2, h * 0.4f)
    val radius = h * 0.29f
    val orbit = t * 0.5f
    val moon = Offset(center.x + w * 0.3f * cos(orbit), center.y - h * 0.24f * sin(orbit))
    val moonSize = 7 * d * (1 - 0.15f * sin(orbit))
    fun drawMoon() {
        drawCircle(Brush.radialGradient(0f to Foam.copy(alpha = 0.3f), 1f to Foam.copy(alpha = 0f), center = moon, radius = moonSize * 3), moonSize * 3, moon)
        drawCircle(Color(0xFFF2F6FF), moonSize, moon)
    }
    if (sin(orbit) > 0f) drawMoon()

    // High water twice for each turn of the moon.
    val level = 0.5f + 0.2f * cos(2 * orbit)
    val gauge = Path().apply { addOval(androidx.compose.ui.geometry.Rect(center, radius)) }
    clipPath(gauge) {
        drawCircle(Night.copy(alpha = 0.7f), radius, center)
        val surface = center.y + radius - level * 2 * radius
        swell(surface - 2 * d, 4 * d, radius * 1.2f, t * 2f, SolidColor(WaveMid))
        swell(surface + 3 * d, 4 * d, radius * 0.9f, -t * 2.4f + 1f, Brush.verticalGradient(listOf(WaveBack, Water), startY = surface, endY = center.y + radius))
        for (i in 0 until 4) {
            val q = (t * 0.3f + i * 0.27f) % 1f
            val bottom = center.y + radius - 6 * d
            drawCircle(Color.White.copy(alpha = 0.5f * (1 - q)), 1.8f * d,
                Offset(center.x - radius * 0.4f + i * radius * 0.26f + 3 * d * sin(q * 8f + i), bottom - q * (bottom - surface)), style = Stroke(d))
        }
    }
    drawCircle(Foam.copy(alpha = 0.4f), radius, center, style = Stroke(2 * d))
    for (i in 0 until 24) {
        val a = i / 24f * TAU
        val outer = radius + 9 * d
        val inner = outer - (if (i % 6 == 0) 5 else 3) * d
        drawLine(Foam.copy(alpha = if (i % 6 == 0) 0.6f else 0.3f), Offset(center.x + inner * cos(a), center.y + inner * sin(a)),
            Offset(center.x + outer * cos(a), center.y + outer * sin(a)), d)
    }
    val ring = radius + 15 * d
    drawArc(Sonar, (t * 120f) % 360f, 70f, false, Offset(center.x - ring, center.y - ring), Size(ring * 2, ring * 2),
        style = Stroke(3 * d, cap = StrokeCap.Round))
    if (sin(orbit) <= 0f) drawMoon()
}
