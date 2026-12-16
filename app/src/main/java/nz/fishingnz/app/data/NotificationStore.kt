package nz.fishingnz.app.data

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import nz.fishingnz.app.BuildConfig
import nz.fishingnz.app.model.TimeChoice
import nz.fishingnz.app.viewmodel.FishingUiState
import nz.fishingnz.app.viewmodel.SearchLocationMode
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

data class InboxNotification(
    val id: String,
    val category: String,
    val title: String,
    val body: String,
    val actionType: String,
    val actionTarget: String,
    val readAt: String?,
    val createdAt: String,
)

data class NotificationUiState(
    val allowSuggestions: Boolean = false,
    val allowRulesAlerts: Boolean = true,
    val allowAnnouncements: Boolean = true,
    val daysMode: String = "any",
    val preferredHourNz: Int = 18,
    val inboxItems: List<InboxNotification> = emptyList(),
    val unreadCount: Int = 0,
    val loading: Boolean = false,
    val syncing: Boolean = false,
    val error: String? = null,
)

/**
 * Push notification registration, suggestion preference sync, and the in-app notification inbox.
 * Uses its own random device UUID independent of optional analytics preferences.
 */
object NotificationStore {
    const val CHANNEL_SUGGESTIONS = "window_suggestions"
    const val CHANNEL_RULES = "rules_alerts"
    const val CHANNEL_ANNOUNCEMENTS = "announcements"

    const val EXTRA_DELIVERY_ID = "notification_delivery_id"
    const val EXTRA_ACTION_TYPE = "notification_action_type"
    const val EXTRA_ACTION_TARGET = "notification_action_target"

    private const val PREFS = "notifications_v1"
    private const val DEVICE_ID_KEY = "notification_device_id"
    private const val TOKEN_KEY = "fcm_token"
    private const val ALLOW_SUGGESTIONS_KEY = "allow_suggestions"
    private const val ALLOW_RULES_KEY = "allow_rules_alerts"
    private const val ALLOW_ANNOUNCEMENTS_KEY = "allow_announcements"
    private const val DAYS_MODE_KEY = "days_mode"
    private const val PREFERRED_HOUR_KEY = "preferred_hour_nz"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    @Volatile private var appContext: Context? = null
    private val _state = MutableStateFlow(NotificationUiState())
    val state: StateFlow<NotificationUiState> = _state.asStateFlow()

    private val baseUrl: String
        get() = BuildConfig.FISH_ID_API_BASE_URL.trimEnd('/').ifBlank { "https://fishing.fishnz.space" }

    private fun prefs(): SharedPreferences? = appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun initialize(context: Context) {
        appContext = context.applicationContext
        createChannels(context.applicationContext)
        val p = prefs()
        if (p != null) {
            _state.value = _state.value.copy(
                allowSuggestions = p.getBoolean(ALLOW_SUGGESTIONS_KEY, false),
                allowRulesAlerts = p.getBoolean(ALLOW_RULES_KEY, true),
                allowAnnouncements = p.getBoolean(ALLOW_ANNOUNCEMENTS_KEY, true),
                daysMode = p.getString(DAYS_MODE_KEY, "any") ?: "any",
                preferredHourNz = p.getInt(PREFERRED_HOUR_KEY, 18),
            )
        }
        refreshFcmToken()
    }

    private fun createChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannels(
            listOf(
                NotificationChannel(CHANNEL_SUGGESTIONS, "Suggested fishing windows", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Good weather and tide windows matching your saved fishing plan."
                },
                NotificationChannel(CHANNEL_RULES, "Fishing rules & safety alerts", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Updates to MPI recreational fishing rules and safety notices."
                },
                NotificationChannel(CHANNEL_ANNOUNCEMENTS, "New skills & announcements", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "New fishing guides, tips, and app updates."
                },
            )
        )
    }

    @Synchronized
    fun deviceId(): String? {
        val p = prefs() ?: return null
        p.getString(DEVICE_ID_KEY, null)?.let { return it }
        val created = UUID.randomUUID().toString()
        p.edit().putString(DEVICE_ID_KEY, created).apply()
        return created
    }

    fun refreshFcmToken(rulesArea: String? = null) {
        runCatching {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (!task.isSuccessful) return@addOnCompleteListener
                val token = task.result?.takeIf { it.isNotBlank() } ?: return@addOnCompleteListener
                prefs()?.edit()?.putString(TOKEN_KEY, token)?.apply()
                scope.launch { syncDevice(rulesArea = rulesArea) }
            }
        }
    }

    fun onNewToken(token: String) {
        if (token.isBlank()) return
        prefs()?.edit()?.putString(TOKEN_KEY, token)?.apply()
        scope.launch { syncDevice() }
    }

    fun setAllowSuggestions(enabled: Boolean, uiState: FishingUiState, hasSavedPlan: Boolean) {
        prefs()?.edit()?.putBoolean(ALLOW_SUGGESTIONS_KEY, enabled)?.apply()
        _state.value = _state.value.copy(allowSuggestions = enabled)
        scope.launch {
            syncDevice(rulesArea = uiState.fishRulesAreaId)
            syncSuggestionPreferences(uiState, hasSavedPlan)
        }
    }

    fun setDaysMode(mode: String, uiState: FishingUiState, hasSavedPlan: Boolean) {
        val clean = if (mode == "weekends") "weekends" else "any"
        prefs()?.edit()?.putString(DAYS_MODE_KEY, clean)?.apply()
        _state.value = _state.value.copy(daysMode = clean)
        scope.launch { syncSuggestionPreferences(uiState, hasSavedPlan) }
    }

    fun setAllowRulesAlerts(enabled: Boolean, rulesArea: String?) {
        prefs()?.edit()?.putBoolean(ALLOW_RULES_KEY, enabled)?.apply()
        _state.value = _state.value.copy(allowRulesAlerts = enabled)
        scope.launch { syncDevice(rulesArea = rulesArea) }
    }

    fun setAllowAnnouncements(enabled: Boolean, rulesArea: String?) {
        prefs()?.edit()?.putBoolean(ALLOW_ANNOUNCEMENTS_KEY, enabled)?.apply()
        _state.value = _state.value.copy(allowAnnouncements = enabled)
        scope.launch { syncDevice(rulesArea = rulesArea) }
    }

    suspend fun syncDevice(rulesArea: String? = null, unlinkUser: Boolean = false) {
        val id = deviceId() ?: return
        val token = prefs()?.getString(TOKEN_KEY, null).orEmpty()
        val current = _state.value
        val body = JSONObject()
            .put("device_id", id)
            .put("platform", "android")
            .put("language", I18n.language)
            .put("rules_area", rulesArea.orEmpty())
            .put("app_version", BuildConfig.VERSION_NAME)
            .put("allow_suggestions", current.allowSuggestions)
            .put("allow_rules_alerts", current.allowRulesAlerts)
            .put("allow_announcements", current.allowAnnouncements)
        if (token.isNotBlank()) body.put("push_token", token)
        if (unlinkUser) body.put("unlink_user", true)

        runCatching { requestJson("PUT", "/v1/notifications/device", body, id) }
    }

    suspend fun syncSuggestionPreferences(uiState: FishingUiState, hasSavedPlan: Boolean) {
        val id = deviceId() ?: return
        val current = _state.value
        val enabled = current.allowSuggestions
        val active = enabled && hasSavedPlan

        val body = JSONObject()
            .put("device_id", id)
            .put("platform", "android")
            .put("language", I18n.language)
            .put("rules_area", uiState.fishRulesAreaId.orEmpty())
            .put("app_version", BuildConfig.VERSION_NAME)
            .put("enabled", enabled)
            .put("has_saved_plan", hasSavedPlan)
            .put("boat", uiState.boat)
            .put("radius_km", uiState.radiusKm)
            .put("shore_setting", uiState.landPreferences.setting.name)
            .put("comfort_band", uiState.landPreferences.maxBand)
            .put("land_priority", uiState.landPreferences.priority.name)
            .put("walk_minutes", uiState.landPreferences.arrivalMinutes ?: 0)
            .put("priority", uiState.preference.name)
            .put("tide_phase", uiState.tidePhase.name)
            .put("daylight_only", uiState.timeChoice == TimeChoice.DAYTIME)
            .put("hours_mode", uiState.timeChoice.name)
            .put("session_hours", uiState.sessionHours)
            .put("days_mode", current.daysMode)
            .put("preferred_hour_nz", current.preferredHourNz)

        if (uiState.timeChoice == TimeChoice.CUSTOM && uiState.customHours != null) {
            body.put("hours_start", uiState.customHours.start.toString().take(5))
            body.put("hours_end", uiState.customHours.end.toString().take(5))
        }

        if (active) {
            body.put("location_mode", uiState.searchLocationMode.name)
            body.put("origin_name", uiState.originName.orEmpty())
            if (uiState.searchLocationMode == SearchLocationMode.SPECIFIC_LOCATION) {
                uiState.selectedSearchSpot?.let { body.put("spot_name", it.name) }
                uiState.selectedSearchStation?.let { body.put("station_id", it.id) }
            } else {
                body.put("origin_lat", uiState.location.latitude)
                body.put("origin_lon", uiState.location.longitude)
            }
        }

        _state.value = _state.value.copy(syncing = true)
        try {
            requestJson("PUT", "/v1/notifications/preferences", body, id)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // Best-effort background sync; retried on next search or launch.
        } finally {
            _state.value = _state.value.copy(syncing = false)
        }
    }

    suspend fun refreshInbox() {
        val id = deviceId() ?: return
        _state.value = _state.value.copy(loading = true, error = null)
        try {
            val response = requestJson("GET", "/v1/notifications/inbox", null, id)
            val arr = response.optJSONArray("items")
            val list = buildList {
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val o = arr.optJSONObject(i) ?: continue
                        add(
                            InboxNotification(
                                id = o.optString("id"),
                                category = o.optString("category", "announcement"),
                                title = o.optString("title"),
                                body = o.optString("body"),
                                actionType = o.optString("action_type", "none"),
                                actionTarget = o.optString("action_target", ""),
                                readAt = o.optString("read_at").takeIf { it.isNotBlank() && it != "null" },
                                createdAt = o.optString("created_at"),
                            )
                        )
                    }
                }
            }
            _state.value = _state.value.copy(
                inboxItems = list,
                unreadCount = response.optInt("unread_count", list.count { it.readAt == null }),
                loading = false,
            )
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            _state.value = _state.value.copy(loading = false, error = e.message ?: "Could not load notifications.")
        }
    }

    fun markAllRead() {
        val id = deviceId() ?: return
        _state.value = _state.value.copy(
            unreadCount = 0,
            inboxItems = _state.value.inboxItems.map { if (it.readAt == null) it.copy(readAt = "now") else it },
        )
        scope.launch { runCatching { requestJson("POST", "/v1/notifications/inbox/read-all", JSONObject(), id) } }
    }

    fun markOpened(deliveryId: String) {
        val id = deviceId() ?: return
        if (deliveryId.isBlank()) return
        val updated = _state.value.inboxItems.map {
            if (it.id == deliveryId && it.readAt == null) it.copy(readAt = "now") else it
        }
        _state.value = _state.value.copy(
            inboxItems = updated,
            unreadCount = updated.count { it.readAt == null },
        )
        scope.launch { runCatching { requestJson("POST", "/v1/notifications/$deliveryId/open", JSONObject(), id) } }
    }

    private suspend fun requestJson(method: String, path: String, body: JSONObject?, deviceId: String): JSONObject =
        withContext(Dispatchers.IO) {
            val conn = (URL("$baseUrl$path").openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 8_000
                readTimeout = 10_000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("X-Device-Id", deviceId)
                setRequestProperty("X-Client-Platform", "android")
                AccountSessionStore.token()?.let { setRequestProperty("Authorization", "Bearer $it") }
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                }
            }
            try {
                val code = conn.responseCode
                val text = (if (code in 200..299) conn.inputStream else conn.errorStream)
                    ?.bufferedReader()?.use { it.readText() }.orEmpty()
                if (code !in 200..299) throw IllegalStateException("HTTP $code")
                if (text.isBlank()) JSONObject() else JSONObject(text)
            } finally {
                conn.disconnect()
            }
        }
}
