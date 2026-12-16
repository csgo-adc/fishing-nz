import SwiftUI
import UIKit
import UserNotifications

struct NotificationsInboxView: View {
    @EnvironmentObject private var vm: FishingViewModel
    @ObservedObject private var service = NotificationService.shared
    @Environment(\.dismiss) private var dismiss
    @State private var showSettings = false

    var body: some View {
        NavigationStack {
            Group {
                if service.isLoading && service.inboxItems.isEmpty {
                    ProgressView("Loading notifications…")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if service.inboxItems.isEmpty {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 14) {
                            if let error = service.errorMessage {
                                Text(error).font(.caption).foregroundStyle(.red)
                            }
                            VStack(alignment: .leading, spacing: 8) {
                                Text("No messages yet").font(.headline).foregroundStyle(CatchCheckColor.navy)
                                Text("Fishing window suggestions, rules updates, and announcements will appear here.")
                                    .font(.subheadline).foregroundStyle(.secondary)
                                Button("Manage notification settings") { showSettings = true }
                                    .font(.subheadline.weight(.semibold))
                                    .padding(.top, 4)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(18)
                            .background(CatchCheckColor.surface, in: RoundedRectangle(cornerRadius: 18))
                        }
                        .padding(20)
                    }
                } else {
                    ScrollView {
                        LazyVStack(spacing: 10) {
                            if let error = service.errorMessage {
                                Text(error).font(.caption).foregroundStyle(.red)
                            }
                            ForEach(service.inboxItems) { item in
                                Button {
                                    service.markOpened(item.id)
                                    vm.openNotificationAction(type: item.actionType, target: item.actionTarget, deliveryID: item.id)
                                    if item.actionType != "none" { dismiss() }
                                } label: {
                                    HStack(alignment: .top, spacing: 12) {
                                        Image(systemName: iconName(for: item.category))
                                            .font(.title3)
                                            .foregroundStyle(CatchCheckColor.accent)
                                            .frame(width: 28)
                                        VStack(alignment: .leading, spacing: 4) {
                                            HStack {
                                                Text(item.title)
                                                    .font(.subheadline.weight(item.readAt == nil ? .bold : .semibold))
                                                    .foregroundStyle(CatchCheckColor.navy)
                                                    .multilineTextAlignment(.leading)
                                                Spacer()
                                                if item.readAt == nil {
                                                    Circle().fill(CatchCheckColor.accent).frame(width: 8, height: 8)
                                                }
                                            }
                                            Text(item.body)
                                                .font(.subheadline)
                                                .foregroundStyle(.secondary)
                                                .multilineTextAlignment(.leading)
                                            if item.createdAt.count >= 10 {
                                                Text(String(item.createdAt.prefix(10)))
                                                    .font(.caption2)
                                                    .foregroundStyle(.secondary)
                                            }
                                        }
                                    }
                                    .padding(16)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(CatchCheckColor.surface, in: RoundedRectangle(cornerRadius: 18))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(20)
                    }
                }
            }
            .background(CatchCheckColor.cream)
            .navigationTitle("Notifications")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { showSettings = true } label: {
                        Image(systemName: "gearshape")
                    }
                    .accessibilityLabel("Notification settings")
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    if service.unreadCount > 0 {
                        Button("Mark all read") { service.markAllRead() }
                    }
                    Button("Done") { dismiss() }
                }
            }
            .sheet(isPresented: $showSettings) {
                NotificationSettingsView()
            }
            .task {
                await service.refreshAuthorizationStatus()
                await service.refreshInbox()
            }
        }
    }

    private func iconName(for category: String) -> String {
        switch category {
        case "suggestion": "sun.max.fill"
        case "rules": "book.closed.fill"
        case "skills": "book.pages.fill"
        default: "bell.fill"
        }
    }
}

struct NotificationSettingsView: View {
    @EnvironmentObject private var vm: FishingViewModel
    @ObservedObject private var service = NotificationService.shared
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if !service.osAuthorized {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Push notifications are off on this phone")
                                .font(.headline).foregroundStyle(CatchCheckColor.navy)
                            Text("Turn them on to receive fishing window alerts and important rules updates. You can still read messages in your Inbox without turning push on.")
                                .font(.subheadline).foregroundStyle(.secondary)
                            HStack(spacing: 12) {
                                Button("Allow notifications") {
                                    Task {
                                        let settings = await UNUserNotificationCenter.current().notificationSettings()
                                        if settings.authorizationStatus == .denied,
                                           let url = URL(string: UIApplication.openSettingsURLString) {
                                            await UIApplication.shared.open(url)
                                        } else {
                                            await service.requestPermissionAndRegister()
                                        }
                                    }
                                }
                                .buttonStyle(.borderedProminent)
                            }
                        }
                        .padding(16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(CatchCheckColor.surface, in: RoundedRectangle(cornerRadius: 18))
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        Toggle(isOn: Binding(
                            get: { service.allowSuggestions },
                            set: { service.setAllowSuggestions($0, vm: vm) }
                        )) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text("Suggested fishing windows").font(.headline).foregroundStyle(CatchCheckColor.navy)
                                Text("Checked in the background using your saved plan and rounded location.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        .disabled(!vm.hasSavedPlan && !service.allowSuggestions)

                        if !vm.hasSavedPlan {
                            Text("Search and save a fishing plan on Home first so we know your area, radius, and land or boat preference. Until then, no suggestions are sent.")
                                .font(.caption).foregroundStyle(.secondary)
                        } else if let summary = vm.planSummary {
                            Text("Watching: \(summary)")
                                .font(.caption).foregroundStyle(CatchCheckColor.accent)
                        }

                        if service.allowSuggestions && vm.hasSavedPlan {
                            Divider()
                            Text("Days to suggest").font(.subheadline.weight(.semibold)).foregroundStyle(CatchCheckColor.navy)
                            HStack(spacing: 8) {
                                Button("Any day") {
                                    service.setDaysMode("any", vm: vm)
                                }
                                .buttonStyle(ChoiceButton(selected: service.daysMode == "any"))
                                Button("Weekends only") {
                                    service.setDaysMode("weekends", vm: vm)
                                }
                                .buttonStyle(ChoiceButton(selected: service.daysMode == "weekends"))
                            }
                        }
                    }
                    .padding(16)
                    .background(CatchCheckColor.surface, in: RoundedRectangle(cornerRadius: 18))

                    VStack(alignment: .leading, spacing: 12) {
                        Toggle(isOn: Binding(
                            get: { service.allowRulesAlerts },
                            set: { service.setAllowRulesAlerts($0, rulesArea: vm.selectedRulesAreaID) }
                        )) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text("Fishing rules & safety alerts").font(.headline).foregroundStyle(CatchCheckColor.navy)
                                Text("Regional rule changes and coastal safety notices.").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Divider()
                        Toggle(isOn: Binding(
                            get: { service.allowAnnouncements },
                            set: { service.setAllowAnnouncements($0, rulesArea: vm.selectedRulesAreaID) }
                        )) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text("New skills & announcements").font(.headline).foregroundStyle(CatchCheckColor.navy)
                                Text("New NZ fishing guides and app news.").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                    .padding(16)
                    .background(CatchCheckColor.surface, in: RoundedRectangle(cornerRadius: 18))
                }
                .padding(20)
            }
            .background(CatchCheckColor.cream)
            .navigationTitle("Notification settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
            .task { await service.refreshAuthorizationStatus() }
        }
    }
}
