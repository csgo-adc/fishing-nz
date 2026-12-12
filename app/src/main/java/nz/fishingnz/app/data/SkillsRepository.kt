package nz.fishingnz.app.data

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.time.Duration
import java.time.Instant

data class SkillCategory(
    val id: String,
    val slug: String,
    val name: String,
    val icon: String,
    val sortOrder: Int,
    val translations: Map<String, String>,
) {
    fun localizedName(language: String): String =
        if (language == "en") name else translations[language]?.takeIf { it.isNotBlank() } ?: name
}

data class SkillStep(
    val title: String,
    val description: String,
    val mediaUrl: String?,
    val mediaType: String?,
)

data class VectorShape(
    val kind: String,
    val points: List<Pair<Float, Float>>,
    val smooth: Boolean,
    val closed: Boolean,
    val dashed: Boolean,
    val fill: Boolean,
    val opacity: Float,
    val underGap: Boolean,
    val width: Float,
    val color: String,
    val animate: String,
    val delay: Float,
    val span: Float,
    val cx: Float,
    val cy: Float,
    val r: Float,
    val x: Float,
    val y: Float,
    val scale: Float,
    val rotation: Float,
    val circle: Boolean,
    val flip: Boolean,
    val text: String,
    val align: String,
)

data class VectorStepScene(
    val duration: Float,
    val shapes: List<VectorShape>,
)

data class SkillAnimation(
    val viewWidth: Float,
    val viewHeight: Float,
    val steps: List<VectorStepScene>,
)

data class SkillTranslation(
    val title: String?,
    val summary: String?,
    val bestFor: List<String>?,
    val tips: List<String>?,
    val steps: List<Pair<String?, String?>>?,
    val labels: Map<String, String>,
)

data class LocalizedSkill(
    val title: String,
    val summary: String,
    val bestFor: List<String>,
    val tips: List<String>,
    val steps: List<SkillStep>,
    val labels: Map<String, String>,
)

data class FishingSkill(
    val id: String,
    val slug: String,
    val categoryId: String,
    val status: String,
    val sortOrder: Int,
    val title: String,
    val summary: String,
    val difficulty: String,
    val bestFor: List<String>,
    val tips: List<String>,
    val mediaType: String,
    val mediaUrl: String?,
    val animation: SkillAnimation?,
    val steps: List<SkillStep>,
    val translations: Map<String, SkillTranslation>,
) {
    fun localized(language: String): LocalizedSkill {
        if (language == "en") {
            return LocalizedSkill(title, summary, bestFor, tips, steps, emptyMap())
        }
        val tr = translations[language] ?: return LocalizedSkill(title, summary, bestFor, tips, steps, emptyMap())
        val locSteps = steps.mapIndexed { index, step ->
            val tStep = tr.steps?.getOrNull(index)
            step.copy(
                title = tStep?.first?.takeIf { it.isNotBlank() } ?: step.title,
                description = tStep?.second?.takeIf { it.isNotBlank() } ?: step.description,
            )
        }
        return LocalizedSkill(
            title = tr.title?.takeIf { it.isNotBlank() } ?: title,
            summary = tr.summary?.takeIf { it.isNotBlank() } ?: summary,
            bestFor = tr.bestFor?.takeIf { it.size == bestFor.size } ?: bestFor,
            tips = tr.tips?.takeIf { it.size == tips.size } ?: tips,
            steps = locSteps,
            labels = tr.labels,
        )
    }
}

data class SkillsCatalog(
    val version: String,
    val updatedAt: String,
    val categories: List<SkillCategory>,
    val skills: List<FishingSkill>,
) {
    companion object {
        fun parse(raw: String): SkillsCatalog? = runCatching { parseObject(JSONObject(raw)) }.getOrNull()

        fun parseObject(root: JSONObject): SkillsCatalog {
            val categories = mutableListOf<SkillCategory>()
            val catArr = root.optJSONArray("categories") ?: JSONArray()
            for (i in 0 until catArr.length()) {
                val obj = catArr.optJSONObject(i) ?: continue
                val trMap = mutableMapOf<String, String>()
                val trObj = obj.optJSONObject("translations")
                trObj?.keys()?.forEach { lang ->
                    val name = trObj.optJSONObject(lang)?.optString("name").orEmpty()
                    if (name.isNotBlank()) trMap[lang] = name
                }
                categories += SkillCategory(
                    id = obj.optString("id"),
                    slug = obj.optString("slug"),
                    name = obj.optString("name"),
                    icon = obj.optString("icon", "knot"),
                    sortOrder = obj.optInt("sort_order", i),
                    translations = trMap,
                )
            }
            val skills = mutableListOf<FishingSkill>()
            val skillArr = root.optJSONArray("skills") ?: JSONArray()
            for (i in 0 until skillArr.length()) {
                val obj = skillArr.optJSONObject(i) ?: continue
                val status = obj.optString("status", "published")
                if (status != "published") continue
                skills += parseSkill(obj, i)
            }
            return SkillsCatalog(
                version = root.optString("version", "1"),
                updatedAt = root.optString("updated_at", ""),
                categories = categories.sortedWith(compareBy({ it.sortOrder }, { it.name })),
                skills = skills.sortedWith(compareBy({ it.sortOrder }, { it.title })),
            )
        }

        private fun parseSkill(obj: JSONObject, index: Int): FishingSkill {
            val bestFor = parseStringArray(obj.optJSONArray("best_for"))
            val tips = parseStringArray(obj.optJSONArray("tips"))
            val steps = mutableListOf<SkillStep>()
            val stepsArr = obj.optJSONArray("steps") ?: JSONArray()
            for (j in 0 until stepsArr.length()) {
                val s = stepsArr.optJSONObject(j) ?: continue
                steps += SkillStep(
                    title = s.optString("title"),
                    description = s.optString("description"),
                    mediaUrl = s.optString("media_url").takeIf { it.isNotBlank() && it != "null" },
                    mediaType = s.optString("media_type").takeIf { it.isNotBlank() && it != "null" },
                )
            }
            val anim = obj.optJSONObject("animation")?.let(::parseAnimation)
            val translations = mutableMapOf<String, SkillTranslation>()
            val trObj = obj.optJSONObject("translations")
            trObj?.keys()?.forEach { lang ->
                val t = trObj.optJSONObject(lang) ?: return@forEach
                val tSteps = t.optJSONArray("steps")?.let { arr ->
                    (0 until arr.length()).map { idx ->
                        val item = arr.optJSONObject(idx)
                        item?.optString("title")?.takeIf { it.isNotBlank() } to
                            item?.optString("description")?.takeIf { it.isNotBlank() }
                    }
                }
                val labels = mutableMapOf<String, String>()
                t.optJSONObject("labels")?.let { lObj ->
                    lObj.keys().forEach { k ->
                        val v = lObj.optString(k)
                        if (v.isNotBlank()) labels[k] = v
                    }
                }
                translations[lang] = SkillTranslation(
                    title = t.optString("title").takeIf { it.isNotBlank() },
                    summary = t.optString("summary").takeIf { it.isNotBlank() },
                    bestFor = t.optJSONArray("best_for")?.let(::parseStringArray),
                    tips = t.optJSONArray("tips")?.let(::parseStringArray),
                    steps = tSteps,
                    labels = labels,
                )
            }
            return FishingSkill(
                id = obj.optString("id"),
                slug = obj.optString("slug"),
                categoryId = obj.optString("category_id"),
                status = obj.optString("status", "published"),
                sortOrder = obj.optInt("sort_order", index),
                title = obj.optString("title"),
                summary = obj.optString("summary"),
                difficulty = obj.optString("difficulty", "beginner"),
                bestFor = bestFor,
                tips = tips,
                mediaType = obj.optString("media_type", "vector"),
                mediaUrl = obj.optString("media_url").takeIf { it.isNotBlank() && it != "null" },
                animation = anim,
                steps = steps,
                translations = translations,
            )
        }

        private fun parseStringArray(arr: JSONArray?): List<String> {
            if (arr == null) return emptyList()
            return (0 until arr.length()).mapNotNull { i -> arr.optString(i).takeIf { it.isNotBlank() } }
        }

        private fun parseAnimation(obj: JSONObject): SkillAnimation? {
            val vb = obj.optJSONArray("viewBox")
            val vw = vb?.optDouble(0, 320.0)?.toFloat() ?: 320f
            val vh = vb?.optDouble(1, 200.0)?.toFloat() ?: 200f
            val stepsArr = obj.optJSONArray("steps") ?: return null
            val scenes = mutableListOf<VectorStepScene>()
            for (i in 0 until stepsArr.length()) {
                val st = stepsArr.optJSONObject(i) ?: continue
                val dur = st.optDouble("duration", 2.5).toFloat().coerceAtLeast(0.8f)
                val shapesArr = st.optJSONArray("shapes") ?: JSONArray()
                val shapes = mutableListOf<VectorShape>()
                for (j in 0 until shapesArr.length()) {
                    val sh = shapesArr.optJSONObject(j) ?: continue
                    val ptsArr = sh.optJSONArray("points")
                    val pts = mutableListOf<Pair<Float, Float>>()
                    if (ptsArr != null) {
                        for (k in 0 until ptsArr.length()) {
                            val pair = ptsArr.optJSONArray(k) ?: continue
                            if (pair.length() >= 2) {
                                pts += pair.optDouble(0).toFloat() to pair.optDouble(1).toFloat()
                            }
                        }
                    }
                    shapes += VectorShape(
                        kind = sh.optString("kind", "path"),
                        points = pts,
                        smooth = sh.optBoolean("smooth", false),
                        closed = sh.optBoolean("closed", false),
                        dashed = sh.optBoolean("dashed", false),
                        fill = sh.optBoolean("fill", false),
                        opacity = sh.optDouble("opacity", 1.0).toFloat(),
                        underGap = sh.optBoolean("underGap", false),
                        width = sh.optDouble("width", 3.4).toFloat(),
                        color = sh.optString("color", "line"),
                        animate = sh.optString("animate", "none"),
                        delay = sh.optDouble("delay", 0.0).toFloat(),
                        span = sh.optDouble("span", 0.7).toFloat(),
                        cx = sh.optDouble("cx", 0.0).toFloat(),
                        cy = sh.optDouble("cy", 0.0).toFloat(),
                        r = sh.optDouble("r", 8.0).toFloat(),
                        x = sh.optDouble("x", 0.0).toFloat(),
                        y = sh.optDouble("y", 0.0).toFloat(),
                        scale = sh.optDouble("scale", 1.0).toFloat(),
                        rotation = sh.optDouble("rotation", 0.0).toFloat(),
                        circle = sh.optBoolean("circle", false),
                        flip = sh.optBoolean("flip", false),
                        text = sh.optString("text", ""),
                        align = sh.optString("align", "center"),
                    )
                }
                scenes += VectorStepScene(dur, shapes)
            }
            return if (scenes.isEmpty()) null else SkillAnimation(vw, vh, scenes)
        }
    }
}

/**
 * Keeps the Fishing Skills catalog offline-first: starts from bundled `fishing_skills.json`,
 * overlays cached CMS updates in `OfflineCache`, and syncs `/v1/skills/catalog` with ETag checks.
 */
object SkillsSync {
    private const val BUNDLED_ASSET = "fishing_skills.json"
    private const val CACHE_FILE = "skills_catalog.json"
    private const val STATE_FILE = "skills_sync_state.json"
    private val syncGap = Duration.ofHours(6)
    private val mutex = Mutex()
    @Volatile private var appContext: Context? = null
    @Volatile private var memoryCatalog: SkillsCatalog? = null
    private val _revision = mutableIntStateOf(0)
    val revision: State<Int> get() = _revision

    fun initialize(context: Context) {
        appContext = context.applicationContext
    }

    fun catalog(): SkillsCatalog {
        memoryCatalog?.let { return it }
        OfflineCache.read(CACHE_FILE)?.first?.let { raw ->
            SkillsCatalog.parse(raw)?.let {
                memoryCatalog = it
                return it
            }
        }
        val bundled = appContext?.let { ctx ->
            runCatching { ctx.assets.open(BUNDLED_ASSET).bufferedReader().use { it.readText() } }.getOrNull()
        }?.let(SkillsCatalog::parse)
        if (bundled != null) {
            memoryCatalog = bundled
            return bundled
        }
        return SkillsCatalog("1", "", emptyList(), emptyList())
    }

    suspend fun sync(force: Boolean = false): Boolean = mutex.withLock {
        withContext(Dispatchers.IO) {
            val state = readState()
            if (!force && state.syncedAt?.let { Duration.between(it, Instant.now()) < syncGap } == true) {
                return@withContext false
            }
            val url = "${RulesSync.baseUrl}/v1/skills/catalog"
            val conn = runCatching { (URL(url).openConnection() as HttpURLConnection) }.getOrNull() ?: return@withContext false
            try {
                conn.connectTimeout = 10_000
                conn.readTimeout = 20_000
                conn.setRequestProperty("User-Agent", "CatchCheckNZ-Android/1.0")
                if (!force && state.etag.isNotBlank()) conn.setRequestProperty("If-None-Match", state.etag)
                PrivacyPreferences.analyticsDeviceId()?.let { conn.setRequestProperty("X-Device-Id", it) }
                val code = conn.responseCode
                if (code == 304) {
                    writeState(state.copy(syncedAt = Instant.now()))
                    return@withContext false
                }
                if (code !in 200..299) return@withContext false
                val raw = conn.inputStream.use { it.bufferedReader().readText() }
                val parsed = SkillsCatalog.parse(raw) ?: return@withContext false
                OfflineCache.write(CACHE_FILE, raw)
                memoryCatalog = parsed
                val nextEtag = conn.getHeaderField("ETag") ?: "\"skills-${parsed.version}\""
                writeState(SyncState(Instant.now(), nextEtag))
                _revision.intValue += 1
                true
            } catch (_: Throwable) {
                false
            } finally {
                conn.disconnect()
            }
        }
    }

    suspend fun mediaFile(url: String): File? = withContext(Dispatchers.IO) {
        val ext = url.substringBefore('?').substringAfterLast('.', "bin").lowercase()
            .takeIf { it in setOf("gif", "webp", "png", "jpg", "jpeg", "mp4", "webm") } ?: "bin"
        val key = "skills/media/${sha256(url.toByteArray())}.$ext"
        OfflineCache.file(key)?.let { return@withContext it }
        runCatching {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10_000
                readTimeout = 25_000
                setRequestProperty("User-Agent", "CatchCheckNZ-Android/1.0")
            }
            try {
                if (conn.responseCode !in 200..299) return@runCatching null
                val bytes = conn.inputStream.use { it.readBytes() }
                if (bytes.isEmpty() || bytes.size > 15 * 1024 * 1024) return@runCatching null
                OfflineCache.writeBytes(key, bytes)
                OfflineCache.file(key)
            } finally {
                conn.disconnect()
            }
        }.getOrNull()
    }

    private fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    private data class SyncState(val syncedAt: Instant?, val etag: String)

    private fun readState(): SyncState {
        val obj = OfflineCache.read(STATE_FILE)?.first?.let { runCatching { JSONObject(it) }.getOrNull() } ?: JSONObject()
        return SyncState(
            syncedAt = obj.optLong("synced_at").takeIf { it > 0 }?.let(Instant::ofEpochMilli),
            etag = obj.optString("etag", ""),
        )
    }

    private fun writeState(state: SyncState) {
        OfflineCache.write(
            STATE_FILE,
            JSONObject()
                .put("synced_at", state.syncedAt?.toEpochMilli() ?: 0)
                .put("etag", state.etag)
                .toString(),
        )
    }
}

object SkillsFavoritesStore {
    private const val PREFS = "skills_favorites"
    private const val KEY = "slugs"
    @Volatile private var appContext: Context? = null
    private val _favorites = mutableStateOf<Set<String>>(emptySet())
    val favorites: State<Set<String>> get() = _favorites

    fun initialize(context: Context) {
        appContext = context.applicationContext
        val saved = appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)?.getStringSet(KEY, emptySet()) ?: emptySet()
        _favorites.value = saved.toSet()
    }

    fun toggle(slug: String) {
        val next = _favorites.value.toMutableSet()
        if (!next.add(slug)) next.remove(slug)
        _favorites.value = next
        appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)?.edit()?.putStringSet(KEY, next)?.apply()
    }
}

object SkillShareLink {
    const val ORIGIN = "https://fishing.fishnz.space"
    private val slugRegex = Regex("^[a-z0-9]+(?:-[a-z0-9]+)*$")

    fun url(slug: String, language: String = "en"): String {
        val base = "$ORIGIN/s/$slug"
        return if (language == "en" || language.isBlank()) base else "$base?lang=${java.net.URLEncoder.encode(language, "UTF-8")}"
    }

    fun shareText(title: String, summary: String, slug: String, language: String): String {
        val link = url(slug, language)
        return "$title\n$summary\n$link\n\n${tr("Get Fishdays - NZ:")}\n${AppShare.storeLines()}"
    }

    fun slugFrom(uri: Uri?): String? = slugFromString(uri?.toString())

    fun slugFromString(raw: String?): String? {
        val text = raw?.trim() ?: return null
        val parsed = runCatching { java.net.URI(text) }.getOrNull() ?: return null
        val scheme = parsed.scheme?.lowercase() ?: return null
        val host = parsed.host?.lowercase() ?: return null
        val path = parsed.path ?: ""
        val candidate = when {
            scheme == "https" && host == "fishing.fishnz.space" && path.startsWith("/s/") ->
                path.removePrefix("/s/").trimEnd('/')
            (scheme == "nz.fishingnz.catchcheck" || scheme == "nz.fishingnz.app") && host == "s" ->
                path.trim('/')
            else -> return null
        }.lowercase()
        return candidate.takeIf { it.isNotEmpty() && it.length <= 80 && slugRegex.matches(it) }
    }
}
