import Foundation
import UIKit
import UserNotifications

struct InboxNotificationItem: Identifiable, Sendable {
    let id: String
    let category: String
    let title: String
    let body: String
    let actionType: String
    let actionTarget: String
    let readAt: String?
    let createdAt: String
}

/// Push registration (native APNs), suggestion preference sync, and the in-app notification inbox.
/// Uses its own random UUID stored in UserDefaults, independent of optional analytics settings.
@MainActor
final class NotificationService: ObservableObject {
    static let shared = NotificationService()

    @Published var allowSuggestions: Bool
    @Published var allowRulesAlerts: Bool
    @Published var allowAnnouncements: Bool
    @Published var daysMode: String
    @Published var preferredHourNz: Int
    @Published private(set) var inboxItems: [InboxNotificationItem] = []
    @Published private(set) var unreadCount: Int = 0
    @Published private(set) var isLoading = false
    @Published private(set) var isSyncing = false
    @Published private(set) var osAuthorized = false
    @Published var errorMessage: String?

    private static let deviceIDKey = "notification_device_id"
    private static let tokenKey = "notification_apns_token"
    private static let allowSuggestionsKey = "notification_allow_suggestions"
    private static let allowRulesKey = "notification_allow_rules"
    private static let allowAnnouncementsKey = "notification_allow_announcements"
    private static let daysModeKey = "notification_days_mode"
    private static let preferredHourKey = "notification_preferred_hour_nz"

    private let defaults = UserDefaults.standard

    private init() {
        allowSuggestions = defaults.bool(forKey: Self.allowSuggestionsKey)
        allowRulesAlerts = defaults.object(forKey: Self.allowRulesKey) as? Bool ?? true
        allowAnnouncements = defaults.object(forKey: Self.allowAnnouncementsKey) as? Bool ?? true
        daysMode = defaults.string(forKey: Self.daysModeKey) ?? "any"
        let storedHour = defaults.integer(forKey: Self.preferredHourKey)
        preferredHourNz = (7...21).contains(storedHour) ? storedHour : 18
    }

    private var baseURL: String {
        ((Bundle.main.object(forInfoDictionaryKey: "FishIdentificationAPIBaseURL") as? String) ?? "https://fishing.fishnz.space")
            .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    }

    func deviceID() -> String {
        if let existing = defaults.string(forKey: Self.deviceIDKey), !existing.isEmpty { return existing }
        let created = UUID().uuidString.lowercased()
        defaults.set(created, forKey: Self.deviceIDKey)
        return created
    }

    func refreshAuthorizationStatus() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        osAuthorized = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
        if osAuthorized {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    func requestPermissionAndRegister() async {
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        await refreshAuthorizationStatus()
        if granted {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    func registerToken(_ deviceToken: Data, rulesArea: String? = nil) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        guard !hex.isEmpty else { return }
        defaults.set(hex, forKey: Self.tokenKey)
        Task { await syncDevice(rulesArea: rulesArea) }
    }

    func setAllowSuggestions(_ enabled: Bool, vm: FishingViewModel) {
        allowSuggestions = enabled
        defaults.set(enabled, forKey: Self.allowSuggestionsKey)
        Task {
            if enabled { await requestPermissionAndRegister() }
            await syncDevice(rulesArea: vm.selectedRulesAreaID)
            await syncSuggestionPreferences(vm: vm)
        }
    }

    func setDaysMode(_ mode: String, vm: FishingViewModel) {
        let clean = mode == "weekends" ? "weekends" : "any"
        daysMode = clean
        defaults.set(clean, forKey: Self.daysModeKey)
        Task { await syncSuggestionPreferences(vm: vm) }
    }

    func setAllowRulesAlerts(_ enabled: Bool, rulesArea: String?) {
        allowRulesAlerts = enabled
        defaults.set(enabled, forKey: Self.allowRulesKey)
        Task {
            if enabled { await requestPermissionAndRegister() }
            await syncDevice(rulesArea: rulesArea)
        }
    }

    func setAllowAnnouncements(_ enabled: Bool, rulesArea: String?) {
        allowAnnouncements = enabled
        defaults.set(enabled, forKey: Self.allowAnnouncementsKey)
        Task {
            if enabled { await requestPermissionAndRegister() }
            await syncDevice(rulesArea: rulesArea)
        }
    }

    func syncDevice(rulesArea: String? = nil, unlinkUser: Bool = false) async {
        let id = deviceID()
        let token = defaults.string(forKey: Self.tokenKey) ?? ""
        var payload: [String: Any] = [
            "device_id": id,
            "platform": "ios",
            "language": I18n.language,
            "rules_area": rulesArea ?? "",
            "app_version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "",
            "allow_suggestions": allowSuggestions,
            "allow_rules_alerts": allowRulesAlerts,
            "allow_announcements": allowAnnouncements,
        ]
        if !token.isEmpty { payload["push_token"] = token }
        if unlinkUser { payload["unlink_user"] = true }
        _ = try? await requestJSON(method: "PUT", path: "/v1/notifications/device", body: payload, deviceID: id)
    }

    func syncSuggestionPreferences(vm: FishingViewModel) async {
        let id = deviceID()
        let hasSavedPlan = vm.hasSavedPlan
        let active = allowSuggestions && hasSavedPlan

        let shoreSetting: String = switch vm.landPreferences.setting {
        case .rocks: "ROCKS"
        case .beach: "BEACH"
        case .wharf: "WHARF"
        case .unknown: "GENERAL"
        }
        let landPriority: String = switch vm.landPreferences.priority {
        case .balanced: "BALANCED"
        case .casting: "CASTING"
        case .dry: "DRY"
        }
        let priority: String = switch vm.preference {
        case .weather: "WEATHER"
        case .tide: "TIDE"
        case .sun: "SUN"
        }
        let tidePhase: String = switch vm.tidePhase {
        case .incoming: "INCOMING"
        case .aroundHigh: "AROUND_HIGH"
        case .outgoing: "OUTGOING"
        case .aroundLow: "AROUND_LOW"
        }
        let hoursMode: String = switch vm.timeMode {
        case .daytime: "DAYTIME"
        case .morning: "MORNING"
        case .evening: "EVENING"
        case .anytime: "ANY"
        case .custom: "CUSTOM"
        }

        var payload: [String: Any] = [
            "device_id": id,
            "platform": "ios",
            "language": I18n.language,
            "rules_area": vm.selectedRulesAreaID ?? "",
            "app_version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "",
            "enabled": allowSuggestions,
            "has_saved_plan": hasSavedPlan,
            "boat": vm.isBoatFishing,
            "radius_km": vm.radiusKm,
            "shore_setting": shoreSetting,
            "comfort_band": vm.landPreferences.maxBand,
            "land_priority": landPriority,
            "walk_minutes": vm.landPreferences.arrivalMinutes ?? 0,
            "priority": priority,
            "tide_phase": tidePhase,
            "daylight_only": vm.timeMode == .daytime,
            "hours_mode": hoursMode,
            "session_hours": vm.sessionHours,
            "days_mode": daysMode,
            "preferred_hour_nz": preferredHourNz,
        ]
        if vm.timeMode == .custom {
            payload["hours_start"] = String(format: "%02d:%02d", vm.preferredStartMinute / 60, vm.preferredStartMinute % 60)
            payload["hours_end"] = String(format: "%02d:%02d", vm.preferredEndMinute / 60, vm.preferredEndMinute % 60)
        }
        if active {
            payload["location_mode"] = vm.searchesOnePlace ? "SPECIFIC_LOCATION" : "NEAR_ME"
            payload["origin_name"] = vm.homeCityLabel
            if vm.searchesOnePlace {
                if let spot = vm.selectedSearchSpot { payload["spot_name"] = spot.name }
                if let station = vm.selectedSearchStation { payload["station_id"] = station.id }
            } else if let origin = vm.planOrigin {
                payload["origin_lat"] = origin.latitude
                payload["origin_lon"] = origin.longitude
            }
        }

        isSyncing = true
        defer { isSyncing = false }
        _ = try? await requestJSON(method: "PUT", path: "/v1/notifications/preferences", body: payload, deviceID: id)
    }

    func refreshInbox() async {
        let id = deviceID()
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let json = try await requestJSON(method: "GET", path: "/v1/notifications/inbox", body: nil, deviceID: id)
            let rawItems = (json["items"] as? [[String: Any]]) ?? []
            let items = rawItems.compactMap { row -> InboxNotificationItem? in
                guard let rowID = row["id"] as? String, !rowID.isEmpty else { return nil }
                return InboxNotificationItem(
                    id: rowID,
                    category: (row["category"] as? String) ?? "announcement",
                    title: (row["title"] as? String) ?? "",
                    body: (row["body"] as? String) ?? "",
                    actionType: (row["action_type"] as? String) ?? "none",
                    actionTarget: (row["action_target"] as? String) ?? "",
                    readAt: row["read_at"] as? String,
                    createdAt: (row["created_at"] as? String) ?? ""
                )
            }
            inboxItems = items
            unreadCount = (json["unread_count"] as? Int) ?? items.filter { $0.readAt == nil }.count
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func markAllRead() {
        let id = deviceID()
        unreadCount = 0
        inboxItems = inboxItems.map { item in
            item.readAt == nil
                ? InboxNotificationItem(id: item.id, category: item.category, title: item.title, body: item.body,
                                        actionType: item.actionType, actionTarget: item.actionTarget, readAt: "now", createdAt: item.createdAt)
                : item
        }
        Task { _ = try? await requestJSON(method: "POST", path: "/v1/notifications/inbox/read-all", body: [:], deviceID: id) }
    }

    func markOpened(_ deliveryID: String) {
        guard !deliveryID.isEmpty else { return }
        let id = deviceID()
        inboxItems = inboxItems.map { item in
            item.id == deliveryID && item.readAt == nil
                ? InboxNotificationItem(id: item.id, category: item.category, title: item.title, body: item.body,
                                        actionType: item.actionType, actionTarget: item.actionTarget, readAt: "now", createdAt: item.createdAt)
                : item
        }
        unreadCount = inboxItems.filter { $0.readAt == nil }.count
        Task { _ = try? await requestJSON(method: "POST", path: "/v1/notifications/\(deliveryID)/open", body: [:], deviceID: id) }
    }

    private func requestJSON(method: String, path: String, body: [String: Any]?, deviceID: String) async throws -> [String: Any] {
        guard let url = URL(string: baseURL + path) else { throw URLError(.badURL) }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = 10
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(deviceID, forHTTPHeaderField: "X-Device-Id")
        request.setValue("ios", forHTTPHeaderField: "X-Client-Platform")
        if let token = FishingRepository.storedSessionToken() {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }
        if data.isEmpty { return [:] }
        return (try JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }
}
