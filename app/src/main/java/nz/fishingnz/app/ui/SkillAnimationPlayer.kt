package nz.fishingnz.app.ui

import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.AnimatedImageDrawable
import android.os.Build
import android.provider.Settings
import android.widget.ImageView
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import nz.fishingnz.app.data.SkillAnimation
import nz.fishingnz.app.data.SkillsSync
import nz.fishingnz.app.data.VectorShape
import nz.fishingnz.app.data.tr
import java.io.File
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

private data class SkillInk(
    val bg: Color,
    val line: Color,
    val tag: Color,
    val leader: Color,
    val metal: Color,
    val accent: Color,
    val danger: Color,
    val muted: Color,
    val text: Color,
)

@Composable
private fun skillInk(): SkillInk {
    val scheme = MaterialTheme.colorScheme
    return if (scheme.background.luminance() < 0.5f) {
        SkillInk(
            bg = Color(0xFF1E2A40),
            line = Color(0xFF8BB2FF),
            tag = Color(0xFFF59D70),
            leader = Color(0xFF4FD1B5),
            metal = Color(0xFF9FB0C8),
            accent = Color(0xFF7FD39A),
            danger = Color(0xFFFF8A7A),
            muted = Color(0xFF93A4BE),
            text = scheme.onSurface,
        )
    } else {
        SkillInk(
            bg = Color(0xFFF3F6FD),
            line = Color(0xFF315DE0),
            tag = Color(0xFFDC5A2C),
            leader = Color(0xFF0E8A74),
            metal = Color(0xFF5C6C84),
            accent = Color(0xFF288848),
            danger = Color(0xFFC93B2B),
            muted = Color(0xFF6C7B93),
            text = scheme.onSurface,
        )
    }
}

private fun SkillInk.role(name: String): Color = when (name) {
    "line" -> line
    "tag" -> tag
    "leader" -> leader
    "metal" -> metal
    "accent" -> accent
    "danger" -> danger
    "muted" -> muted
    else -> line
}

@Composable
fun SkillVectorThumbnail(animation: SkillAnimation, modifier: Modifier = Modifier) {
    val ink = skillInk()
    val firstScene = animation.steps.firstOrNull()
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(ink.bg),
    ) {
        if (firstScene != null) {
            Canvas(Modifier.fillMaxSize()) {
                drawSkillScene(animation.viewWidth, animation.viewHeight, firstScene.shapes, 1f, ink, emptyMap(), drawLabels = false)
            }
        }
    }
}

@Composable
fun SkillAnimationPlayer(
    animation: SkillAnimation,
    labels: Map<String, String>,
    activeStep: Int,
    onStepChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val reduceMotion = remember(context) {
        runCatching {
            Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        }.getOrDefault(false)
    }
    var playing by remember { mutableStateOf(!reduceMotion) }
    var slowSpeed by remember { mutableStateOf(false) }
    var elapsed by remember(activeStep) { mutableFloatStateOf(if (playing) 0f else 10f) }
    val steps = animation.steps
    val safeStep = activeStep.coerceIn(0, (steps.size - 1).coerceAtLeast(0))
    val ink = skillInk()

    LaunchedEffect(playing, slowSpeed, safeStep, steps.size) {
        if (!playing || steps.isEmpty()) return@LaunchedEffect
        var lastNanos = 0L
        val dur = steps[safeStep].duration
        while (true) {
            withFrameNanos { nanos ->
                if (lastNanos == 0L) {
                    lastNanos = nanos
                    return@withFrameNanos
                }
                val dt = ((nanos - lastNanos) / 1_000_000_000f).coerceAtMost(0.1f)
                lastNanos = nanos
                elapsed += dt * if (slowSpeed) 0.5f else 1f
                if (elapsed >= dur + 0.5f) {
                    elapsed = 0f
                    onStepChange((safeStep + 1) % steps.size)
                }
            }
        }
    }

    val scene = steps.getOrNull(safeStep)
    val u = if (scene == null || !playing) 1f else (elapsed / scene.duration).coerceIn(0f, 1f)

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 1.dp,
    ) {
        Column {
            Box(
                Modifier
                    .fillMaxWidth()
                    .aspectRatio(16f / 10f)
                    .background(ink.bg),
            ) {
                if (scene != null) {
                    Canvas(Modifier.fillMaxSize()) {
                        drawSkillScene(animation.viewWidth, animation.viewHeight, scene.shapes, u, ink, labels, drawLabels = true)
                    }
                }
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = { onStepChange((safeStep - 1 + steps.size) % steps.size) }) {
                        Icon(Icons.Default.SkipPrevious, contentDescription = tr("Previous step"))
                    }
                    FilledIconButton(
                        onClick = {
                            if (!playing && elapsed >= (scene?.duration ?: 2.5f)) elapsed = 0f
                            playing = !playing
                        },
                        modifier = Modifier.size(38.dp),
                        colors = IconButtonDefaults.filledIconButtonColors(containerColor = MaterialTheme.colorScheme.primary),
                    ) {
                        Icon(if (playing) Icons.Default.Pause else Icons.Default.PlayArrow, contentDescription = tr(if (playing) "Pause" else "Play"))
                    }
                    IconButton(onClick = { onStepChange((safeStep + 1) % steps.size) }) {
                        Icon(Icons.Default.SkipNext, contentDescription = tr("Next step"))
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                    steps.indices.forEach { idx ->
                        val selected = idx == safeStep
                        Box(
                            Modifier
                                .height(7.dp)
                                .width(if (selected) 18.dp else 7.dp)
                                .clip(CircleShape)
                                .background(if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant)
                                .clickable { onStepChange(idx) },
                        )
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    androidx.compose.material3.Text(
                        text = "${safeStep + 1}/${steps.size}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.clickable { slowSpeed = !slowSpeed },
                    ) {
                        androidx.compose.material3.Text(
                            text = if (slowSpeed) "0.5x" else "1x",
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SkillMediaPlayer(mediaType: String, mediaUrl: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
    ) {
        if (mediaType == "video") {
            var loading by remember(mediaUrl) { mutableStateOf(true) }
            Box(Modifier.fillMaxWidth().aspectRatio(16f / 10f)) {
                AndroidView(
                    factory = { ctx ->
                        VideoView(ctx).apply {
                            val controller = MediaController(ctx)
                            controller.setAnchorView(this)
                            setMediaController(controller)
                            setVideoPath(mediaUrl)
                            setOnPreparedListener { mp ->
                                loading = false
                                mp.isLooping = true
                                start()
                            }
                            setOnErrorListener { _, _, _ -> loading = false; true }
                        }
                    },
                    modifier = Modifier.fillMaxSize(),
                )
                if (loading) CircularProgressIndicator(Modifier.align(Alignment.Center))
            }
        } else {
            var cachedFile by remember(mediaUrl) { mutableStateOf<File?>(null) }
            LaunchedEffect(mediaUrl) { cachedFile = SkillsSync.mediaFile(mediaUrl) }
            Box(Modifier.fillMaxWidth().height(210.dp), contentAlignment = Alignment.Center) {
                val file = cachedFile
                if (file == null) {
                    CircularProgressIndicator()
                } else {
                    CachedImageOrGif(file, Modifier.fillMaxSize())
                }
            }
        }
    }
}

@Composable
fun CachedImageOrGif(file: File, modifier: Modifier = Modifier) {
    AndroidView(
        factory = { ctx ->
            ImageView(ctx).apply {
                scaleType = ImageView.ScaleType.FIT_CENTER
            }
        },
        update = { view ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                runCatching {
                    val drawable = ImageDecoder.decodeDrawable(ImageDecoder.createSource(file))
                    view.setImageDrawable(drawable)
                    if (drawable is AnimatedImageDrawable) drawable.start()
                }.onFailure {
                    BitmapFactory.decodeFile(file.absolutePath)?.let(view::setImageBitmap)
                }
            } else {
                BitmapFactory.decodeFile(file.absolutePath)?.let(view::setImageBitmap)
            }
        },
        modifier = modifier,
    )
}

private fun DrawScope.drawSkillScene(
    viewW: Float,
    viewH: Float,
    shapes: List<VectorShape>,
    u: Float,
    ink: SkillInk,
    labels: Map<String, String>,
    drawLabels: Boolean,
) {
    val scale = min(size.width / viewW, size.height / viewH)
    val ox = (size.width - viewW * scale) / 2f
    val oy = (size.height - viewH * scale) / 2f

    fun tx(x: Float) = ox + x * scale
    fun ty(y: Float) = oy + y * scale

    for (s in shapes) {
        val p = when (s.animate) {
            "none" -> 1f
            else -> ((u - s.delay) / s.span.coerceAtLeast(0.05f)).coerceIn(0f, 1f)
        }
        val op = when (s.animate) {
            "fade" -> s.opacity * p
            "pulse" -> s.opacity * (0.72f + 0.28f * sin(u * 2f * PI.toFloat()))
            else -> s.opacity
        }
        if (op <= 0.01f) continue
        val col = ink.role(s.color).copy(alpha = op)

        when (s.kind) {
            "hook" -> drawHookShape(tx(s.x), ty(s.y), s.scale * scale, s.rotation, s.circle, col)
            "fish" -> drawFishShape(tx(s.x), ty(s.y), s.scale * scale, s.flip, col)
            "circle" -> {
                val strokeWidth = s.width * scale
                val radius = s.r * scale
                val center = Offset(tx(s.cx), ty(s.cy))
                if (s.fill) {
                    drawCircle(color = col, radius = radius, center = center)
                } else {
                    val effect = if (s.dashed) PathEffect.dashPathEffect(floatArrayOf(5f * scale, 4f * scale)) else null
                    val sweep = if (s.animate == "draw") 360f * p else 360f
                    drawArc(
                        color = col,
                        startAngle = 0f,
                        sweepAngle = sweep,
                        useCenter = false,
                        topLeft = Offset(center.x - radius, center.y - radius),
                        size = androidx.compose.ui.geometry.Size(radius * 2f, radius * 2f),
                        style = Stroke(width = strokeWidth, cap = StrokeCap.Round, pathEffect = effect),
                    )
                }
            }
            "path" -> {
                val sampled = samplePoints(s.points, s.smooth, s.closed).map { Offset(tx(it.first), ty(it.second)) }
                val active = if (s.animate == "draw") partialPolyline(sampled, p) else sampled
                if (active.size < 2) continue
                val path = Path().apply {
                    moveTo(active[0].x, active[0].y)
                    for (i in 1 until active.size) lineTo(active[i].x, active[i].y)
                    if (s.closed && p >= 0.99f) close()
                }
                if (s.fill && s.closed) drawPath(path, color = col)
                if (s.underGap) {
                    drawPath(
                        path,
                        color = ink.bg,
                        style = Stroke(width = (s.width + 5.5f) * scale, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                }
                val effect = if (s.dashed) PathEffect.dashPathEffect(floatArrayOf(6f * scale, 5f * scale)) else null
                drawPath(
                    path,
                    color = col,
                    style = Stroke(width = s.width * scale, cap = StrokeCap.Round, join = StrokeJoin.Round, pathEffect = effect),
                )
            }
            "arrow" -> {
                val sampled = s.points.map { Offset(tx(it.first), ty(it.second)) }
                val active = if (s.animate == "draw") partialPolyline(sampled, p) else sampled
                if (active.size < 2) continue
                val path = Path().apply {
                    moveTo(active[0].x, active[0].y)
                    for (i in 1 until active.size) lineTo(active[i].x, active[i].y)
                }
                val sw = s.width * scale
                drawPath(path, color = col, style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round))
                val a0 = active[active.size - 2]
                val a1 = active.last()
                val ang = atan2(a1.y - a0.y, a1.x - a0.x)
                val sz = 7f * scale
                val head = Path().apply {
                    moveTo(a1.x - sz * cos(ang - 0.55f), a1.y - sz * sin(ang - 0.55f))
                    lineTo(a1.x, a1.y)
                    lineTo(a1.x - sz * cos(ang + 0.55f), a1.y - sz * sin(ang + 0.55f))
                }
                drawPath(head, color = col, style = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
            "label" -> if (drawLabels) {
                val text = labels[s.text] ?: s.text
                drawIntoCanvas { canvas ->
                    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = (if (s.color.isNotBlank()) ink.role(s.color) else ink.text).copy(alpha = op).toArgb()
                        textSize = 11.5f * scale
                        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                        textAlign = when (s.align) {
                            "left" -> Paint.Align.LEFT
                            "right" -> Paint.Align.RIGHT
                            else -> Paint.Align.CENTER
                        }
                    }
                    canvas.nativeCanvas.drawText(text, tx(s.x), ty(s.y) + paint.textSize * 0.35f, paint)
                }
            }
        }
    }
}

private fun DrawScope.drawHookShape(x: Float, y: Float, sc: Float, rotationDeg: Float, circle: Boolean, color: Color) {
    val rad = rotationDeg * PI.toFloat() / 180f
    val c = cos(rad)
    val s = sin(rad)
    fun map(px: Float, py: Float): Offset {
        val rx = (px * c - py * s) * sc + x
        val ry = (px * s + py * c) * sc + y
        return Offset(rx, ry)
    }
    drawCircle(color = color, radius = 5.5f * sc, center = map(20f, -10f), style = Stroke(width = 3.2f * sc))
    val path = Path().apply {
        val p0 = map(14.5f, -10f)
        moveTo(p0.x, p0.y)
        val p1 = map(-14f, -10f)
        lineTo(p1.x, p1.y)
        val c1 = map(-28f, -10f)
        val c2 = map(-30f, 18f)
        val p2 = map(-12f, 18f)
        cubicTo(c1.x, c1.y, c2.x, c2.y, p2.x, p2.y)
        if (circle) {
            val c3 = map(2f, 18f)
            val c4 = map(6f, 4f)
            val p3 = map(-2f, -2f)
            cubicTo(c3.x, c3.y, c4.x, c4.y, p3.x, p3.y)
        } else {
            val c3 = map(2f, 18f)
            val c4 = map(4f, 2f)
            val p3 = map(0f, -4f)
            cubicTo(c3.x, c3.y, c4.x, c4.y, p3.x, p3.y)
            val barb = map(-5f, 2f)
            lineTo(barb.x, barb.y)
        }
    }
    drawPath(path, color = color, style = Stroke(width = 3.2f * sc, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

private fun DrawScope.drawFishShape(x: Float, y: Float, sc: Float, flip: Boolean, color: Color) {
    val fx = if (flip) -1f else 1f
    fun map(px: Float, py: Float) = Offset(x + px * sc * fx, y + py * sc)
    val body = Path().apply {
        val p0 = map(-36f, 0f)
        moveTo(p0.x, p0.y)
        val q1 = map(-12f, -18f)
        val p1 = map(22f, -6f)
        quadraticTo(q1.x, q1.y, p1.x, p1.y)
        val t1 = map(36f, -14f); lineTo(t1.x, t1.y)
        val t2 = map(31f, 0f); lineTo(t2.x, t2.y)
        val t3 = map(36f, 14f); lineTo(t3.x, t3.y)
        val p2 = map(22f, 6f); lineTo(p2.x, p2.y)
        val q2 = map(-12f, 18f)
        quadraticTo(q2.x, q2.y, p0.x, p0.y)
        close()
    }
    drawPath(body, color = color.copy(alpha = color.alpha * 0.14f))
    drawPath(body, color = color, style = Stroke(width = 2.4f * sc, cap = StrokeCap.Round, join = StrokeJoin.Round))
    val fin = Path().apply {
        val f0 = map(-10f, -11f); moveTo(f0.x, f0.y)
        val f1 = map(6f, -19f); lineTo(f1.x, f1.y)
        val f2 = map(10f, -8f); lineTo(f2.x, f2.y)
    }
    drawPath(fin, color = color, style = Stroke(width = 2.2f * sc, cap = StrokeCap.Round, join = StrokeJoin.Round))
    val gill = Path().apply {
        val g0 = map(-14f, -7f); moveTo(g0.x, g0.y)
        val gq = map(-11f, -2f)
        val g1 = map(-14f, 4f)
        quadraticTo(gq.x, gq.y, g1.x, g1.y)
    }
    drawPath(gill, color = color, style = Stroke(width = 2.0f * sc, cap = StrokeCap.Round))
    drawCircle(color = color, radius = 2.1f * sc, center = map(-25f, -3f))
}

private fun samplePoints(pts: List<Pair<Float, Float>>, smooth: Boolean, closed: Boolean): List<Pair<Float, Float>> {
    if (pts.size < 2) return pts
    if (!smooth || pts.size < 3) return pts
    val out = mutableListOf(pts[0])
    for (i in 1 until pts.size - 1) {
        val p0 = pts[i]
        val p1 = pts[i + 1]
        val mx = (p0.first + p1.first) / 2f
        val my = (p0.second + p1.second) / 2f
        val prev = out.last()
        for (s in 1..6) {
            val t = s / 6f
            val it = 1f - t
            out += (it * it * prev.first + 2f * it * t * p0.first + t * t * mx) to
                (it * it * prev.second + 2f * it * t * p0.second + t * t * my)
        }
    }
    out += pts.last()
    if (closed) out += pts.first()
    return out
}

private fun partialPolyline(pts: List<Offset>, frac: Float): List<Offset> {
    if (frac >= 0.999f || pts.size < 2) return pts
    if (frac <= 0.001f) return listOf(pts.first())
    val lens = FloatArray(pts.size)
    var total = 0f
    for (i in 1 until pts.size) {
        total += hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
        lens[i] = total
    }
    if (total <= 0f) return pts
    val target = total * frac
    val out = mutableListOf(pts.first())
    for (j in 1 until pts.size) {
        if (lens[j] <= target) {
            out += pts[j]
            continue
        }
        val seg = lens[j] - lens[j - 1]
        val t = if (seg > 0f) (target - lens[j - 1]) / seg else 0f
        out += Offset(
            pts[j - 1].x + (pts[j].x - pts[j - 1].x) * t,
            pts[j - 1].y + (pts[j].y - pts[j - 1].y) * t,
        )
        break
    }
    return out
}
