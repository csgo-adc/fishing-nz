import CryptoKit
import Foundation

@MainActor
final class SkillsStore: ObservableObject {
    static let shared = SkillsStore()

    private static let cacheKey = "skills_catalog.json"
    private static let etagKey = "skills_catalog_etag"
    private static let syncedAtKey = "skills_catalog_synced_at"
    private static let favoritesKey = "skills_favorites_slugs"
    private static let syncGap: TimeInterval = 6 * 3600

    @Published private(set) var catalog: SkillsCatalog
    @Published private(set) var favorites: Set<String>
    @Published private(set) var isSyncing = false
    private var syncingTask: Task<Void, Never>?

    private init() {
        let savedFavs = UserDefaults.standard.stringArray(forKey: Self.favoritesKey) ?? []
        self.favorites = Set(savedFavs)
        self.catalog = Self.loadInitialCatalog()
    }

    private static func loadInitialCatalog() -> SkillsCatalog {
        if let cached = OfflineCache.read(cacheKey)?.data,
           let parsed = try? JSONDecoder().decode(SkillsCatalog.self, from: cached) {
            return parsed.publishedSorted()
        }
        if let url = Bundle.main.url(forResource: "fishing_skills", withExtension: "json"),
           let data = try? Data(contentsOf: url),
           let parsed = try? JSONDecoder().decode(SkillsCatalog.self, from: data) {
            return parsed.publishedSorted()
        }
        return SkillsCatalog(version: "1", updatedAt: "", categories: [], skills: [])
    }

    func toggleFavorite(_ slug: String) {
        if favorites.contains(slug) {
            favorites.remove(slug)
        } else {
            favorites.insert(slug)
        }
        UserDefaults.standard.set(Array(favorites), forKey: Self.favoritesKey)
    }

    func sync(force: Bool = false) async {
        if let existing = syncingTask {
            await existing.value
            return
        }
        let task = Task { @MainActor in
            await performSync(force: force)
        }
        syncingTask = task
        await task.value
        syncingTask = nil
    }

    private func performSync(force: Bool) async {
        if !force {
            let last = UserDefaults.standard.double(forKey: Self.syncedAtKey)
            if last > 0, Date().timeIntervalSince1970 - last < Self.syncGap { return }
        }
        guard let url = URL(string: "\(RulesSync.baseURL)/v1/skills/catalog") else { return }
        isSyncing = true
        defer { isSyncing = false }

        var request = URLRequest(url: url, timeoutInterval: 15)
        request.setValue("CatchCheckNZ-iOS/1.0", forHTTPHeaderField: "User-Agent")
        if !force, let etag = UserDefaults.standard.string(forKey: Self.etagKey), !etag.isEmpty {
            request.setValue(etag, forHTTPHeaderField: "If-None-Match")
        }

        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse else { return }
            if http.statusCode == 304 {
                UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: Self.syncedAtKey)
                return
            }
            guard (200...299).contains(http.statusCode),
                  let parsed = try? JSONDecoder().decode(SkillsCatalog.self, from: data) else { return }
            OfflineCache.write(Self.cacheKey, data)
            self.catalog = parsed.publishedSorted()
            let nextEtag = http.value(forHTTPHeaderField: "ETag") ?? "\"skills-\(parsed.version)\""
            UserDefaults.standard.set(nextEtag, forKey: Self.etagKey)
            UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: Self.syncedAtKey)
        } catch {
            // Keep existing offline catalog quietly when network is unavailable.
        }
    }

    nonisolated static func cachedMediaData(for urlString: String) async -> Data? {
        guard let url = URL(string: urlString) else { return nil }
        let ext = url.pathExtension.lowercased().isEmpty ? "bin" : url.pathExtension.lowercased()
        let digest = SHA256.hash(data: Data(urlString.utf8)).map { String(format: "%02x", $0) }.joined()
        let key = "skills/media/\(digest).\(ext)"
        if let saved = OfflineCache.read(key)?.data { return saved }
        do {
            let (data, response) = try await URLSession.shared.data(from: url)
            guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
                  !data.isEmpty, data.count <= 15 * 1024 * 1024 else { return nil }
            OfflineCache.write(key, data)
            return data
        } catch {
            return nil
        }
    }
}
