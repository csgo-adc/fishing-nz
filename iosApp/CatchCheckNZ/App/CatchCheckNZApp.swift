import SwiftUI
import UIKit
import UserNotifications
import WidgetKit

@main
struct CatchCheckNZApp: App {
    @UIApplicationDelegateAdaptor(PushAppDelegate.self) private var pushDelegate
    @StateObject private var viewModel = FishingViewModel()
    @StateObject private var language = LanguageSettings.shared
    @Environment(\.scenePhase) private var scenePhase

    init() {
        TripReminders.register()
        UNUserNotificationCenter.current().delegate = NotificationHandler.shared
    }

    var body: some Scene {
        WindowGroup {
            CatchCheckRootView()
                .environmentObject(viewModel)
                // Everything is drawn again in a newly chosen language (docs/languages.md).
                .id(language.language)
                .environment(\.locale, Locale(identifier: language.language))
                // A shared fishing window: a Universal Link from Messages, WhatsApp and the like, or the app's own scheme.
                .onOpenURL { url in
                    // The Tides widget opens the Tide tab on its station; skill links open Skills; others are shared windows.
                    if url.scheme == "nz.fishingnz.catchcheck" && url.host == "tide" { viewModel.openTide(from: url) }
                    else if viewModel.openSharedSkill(url) { }
                    else { viewModel.openSharedWindow(url) }
                }
                .task {
                    NotificationHandler.shared.openTrips = { viewModel.openTripsRequest += 1 }
                    NotificationHandler.shared.openNotification = { type, target, deliveryID in
                        viewModel.openNotificationAction(type: type, target: target, deliveryID: deliveryID)
                    }
                    pushDelegate.onRegisterToken = { data in
                        NotificationService.shared.registerToken(data, rulesArea: viewModel.selectedRulesAreaID)
                    }
                }
                .onChange(of: scenePhase) { _, phase in
                    if phase == .background { Analytics.flush() }
                    // Keeps a booked trip check's text up to date with the latest forecast.
                    if phase == .active {
                        language.refresh()
                        // The AI services the photo consent names, as set in the CMS.
                        Task { await FishProviders.shared.refresh() }
                        // Windows found over an hour ago are refreshed (WindowCache).
                        viewModel.refreshWindowsIfOld()
                        Task { await TripReminders.refresh(force: false) }
                        Task {
                            await NotificationService.shared.refreshAuthorizationStatus()
                            await NotificationService.shared.refreshInbox()
                        }
                        // Every area's rules and the species pictures stay on the phone for use with no signal.
                        Task { await RulesSync.sync() }
                        Task { await SkillsStore.shared.sync() }
                        // The Tides widget reloads with the latest LINZ table whenever the app opens.
                        WidgetCenter.shared.reloadAllTimelines()
                        // A newer version in the App Store, at most every 12 hours (docs/in-app-updates.md).
                        Task { await AppUpdates.shared.check(language: I18n.language) }
                    }
                }
        }
    }
}

/// Receives the APNs device token from iOS and hands it to NotificationService.
final class PushAppDelegate: NSObject, UIApplicationDelegate {
    var onRegisterToken: ((Data) -> Void)?

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        onRegisterToken?(deviceToken)
    }
}

/// Shows trip checks and remote pushes while the app is open and routes taps into the app.
final class NotificationHandler: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    static let shared = NotificationHandler()
    @MainActor var openTrips: (() -> Void)?
    @MainActor var openNotification: ((String, String, String?) -> Void)?

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        Task { @MainActor in await NotificationService.shared.refreshInbox() }
        return [.banner, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let id = response.notification.request.identifier
        if [TripReminders.requestID, TripReminders.checkInID].contains(id) {
            await MainActor.run { openTrips?() }
            return
        }
        let info = response.notification.request.content.userInfo
        let actionType = (info["action_type"] as? String) ?? "none"
        let actionTarget = (info["action_target"] as? String) ?? ""
        let deliveryID = info["delivery_id"] as? String
        await MainActor.run { openNotification?(actionType, actionTarget, deliveryID) }
    }
}
