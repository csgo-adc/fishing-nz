import Foundation

struct SkillCategory: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let slug: String
    let name: String
    let icon: String
    let sortOrder: Int
    let translations: [String: CategoryTranslation]?

    struct CategoryTranslation: Codable, Hashable, Sendable {
        let name: String?
    }

    enum CodingKeys: String, CodingKey {
        case id, slug, name, icon
        case sortOrder = "sort_order"
        case translations
    }

    func localizedName(language: String) -> String {
        if language == "en" { return name }
        if let translated = translations?[language]?.name, !translated.isEmpty { return translated }
        return name
    }
}

struct SkillStep: Codable, Hashable, Sendable {
    let title: String
    let description: String
    let mediaUrl: String?
    let mediaType: String?

    enum CodingKeys: String, CodingKey {
        case title, description
        case mediaUrl = "media_url"
        case mediaType = "media_type"
    }
}

struct VectorShape: Codable, Hashable, Sendable {
    let kind: String
    let points: [[Double]]?
    let smooth: Bool?
    let closed: Bool?
    let dashed: Bool?
    let fill: Bool?
    let opacity: Double?
    let underGap: Bool?
    let width: Double?
    let color: String?
    let animate: String?
    let delay: Double?
    let span: Double?
    let cx: Double?
    let cy: Double?
    let r: Double?
    let x: Double?
    let y: Double?
    let scale: Double?
    let rotation: Double?
    let circle: Bool?
    let flip: Bool?
    let text: String?
    let align: String?
}

struct VectorStepScene: Codable, Hashable, Sendable {
    let duration: Double?
    let shapes: [VectorShape]
}

struct SkillAnimation: Codable, Hashable, Sendable {
    let viewBox: [Double]?
    let steps: [VectorStepScene]

    var viewWidth: Double { viewBox?.first ?? 320 }
    var viewHeight: Double { (viewBox?.count ?? 0) >= 2 ? viewBox![1] : 200 }
}

struct SkillTranslation: Codable, Hashable, Sendable {
    let title: String?
    let summary: String?
    let bestFor: [String]?
    let tips: [String]?
    let steps: [StepText]?
    let labels: [String: String]?

    struct StepText: Codable, Hashable, Sendable {
        let title: String?
        let description: String?
    }

    enum CodingKeys: String, CodingKey {
        case title, summary, tips, steps, labels
        case bestFor = "best_for"
    }
}

struct LocalizedSkillContent: Hashable, Sendable {
    let title: String
    let summary: String
    let bestFor: [String]
    let tips: [String]
    let steps: [SkillStep]
    let labels: [String: String]
}

struct FishingSkill: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let slug: String
    let categoryId: String
    let status: String
    let sortOrder: Int
    let title: String
    let summary: String
    let difficulty: String
    let bestFor: [String]
    let tips: [String]
    let mediaType: String
    let mediaUrl: String?
    let animation: SkillAnimation?
    let steps: [SkillStep]
    let translations: [String: SkillTranslation]?

    enum CodingKeys: String, CodingKey {
        case id, slug, status, title, summary, difficulty, tips, animation, steps, translations
        case categoryId = "category_id"
        case sortOrder = "sort_order"
        case bestFor = "best_for"
        case mediaType = "media_type"
        case mediaUrl = "media_url"
    }

    func localized(language: String) -> LocalizedSkillContent {
        guard language != "en", let tr = translations?[language] else {
            return LocalizedSkillContent(title: title, summary: summary, bestFor: bestFor, tips: tips, steps: steps, labels: [:])
        }
        let locSteps = steps.enumerated().map { idx, step in
            let tStep = (tr.steps?.indices.contains(idx) == true) ? tr.steps?[idx] : nil
            let nextTitle = (tStep?.title?.isEmpty == false) ? tStep!.title! : step.title
            let nextDesc = (tStep?.description?.isEmpty == false) ? tStep!.description! : step.description
            return SkillStep(title: nextTitle, description: nextDesc, mediaUrl: step.mediaUrl, mediaType: step.mediaType)
        }
        let nextBest = (tr.bestFor?.count == bestFor.count) ? tr.bestFor! : bestFor
        let nextTips = (tr.tips?.count == tips.count) ? tr.tips! : tips
        return LocalizedSkillContent(
            title: (tr.title?.isEmpty == false) ? tr.title! : title,
            summary: (tr.summary?.isEmpty == false) ? tr.summary! : summary,
            bestFor: nextBest,
            tips: nextTips,
            steps: locSteps,
            labels: tr.labels ?? [:]
        )
    }
}

struct SkillsCatalog: Codable, Sendable {
    let version: String
    let updatedAt: String
    let categories: [SkillCategory]
    let skills: [FishingSkill]

    enum CodingKeys: String, CodingKey {
        case version, categories, skills
        case updatedAt = "updated_at"
    }

    func publishedSorted() -> SkillsCatalog {
        SkillsCatalog(
            version: version,
            updatedAt: updatedAt,
            categories: categories.sorted { ($0.sortOrder, $0.name) < ($1.sortOrder, $1.name) },
            skills: skills.filter { $0.status == "published" }.sorted { ($0.sortOrder, $0.title) < ($1.sortOrder, $1.title) }
        )
    }
}

enum SkillShareLink {
    static let origin = SharedWindowLink.origin

    static func url(slug: String, language: String = "en") -> URL? {
        var comps = URLComponents(string: "\(origin)/s/\(slug)")
        if language != "en" && !language.isEmpty {
            comps?.queryItems = [URLQueryItem(name: "lang", value: language)]
        }
        return comps?.url
    }

    static func shareText(title: String, summary: String, slug: String, language: String) -> String {
        let link = url(slug: slug, language: language)?.absoluteString ?? "\(origin)/s/\(slug)"
        return "\(title)\n\(summary)\n\(link)\n\n\(tr("Get Fishdays - NZ:"))\n\(StoreLinks.lines)"
    }

    static func slug(from url: URL) -> String? {
        let scheme = url.scheme?.lowercased() ?? ""
        let host = url.host?.lowercased() ?? ""
        let path = url.path
        let candidate: String
        if scheme == "https", host == "fishing.fishnz.space", path.hasPrefix("/s/") {
            candidate = String(path.dropFirst(3)).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        } else if (scheme == SharedWindowLink.appScheme || scheme == "nz.fishingnz.app"), host == "s" {
            candidate = path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        } else {
            return nil
        }
        let lower = candidate.lowercased()
        guard !lower.isEmpty, lower.count <= 80,
              lower.range(of: "^[a-z0-9]+(?:-[a-z0-9]+)*$", options: .regularExpression) != nil else {
            return nil
        }
        return lower
    }
}
