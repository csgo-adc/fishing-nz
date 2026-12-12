import SwiftUI

struct SkillsView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = SkillsStore.shared
    @ObservedObject private var languageSettings = LanguageSettings.shared
    @State private var selectedCategory = "all"
    @State private var activeSlug: String?
    @State private var didApplyInitialSlug = false

    let initialSlug: String?

    init(initialSlug: String? = nil) {
        self.initialSlug = initialSlug
    }

    private var effectiveCategory: String {
        selectedCategory == "saved" && store.favorites.isEmpty ? "all" : selectedCategory
    }

    private var visibleSkills: [FishingSkill] {
        store.catalog.skills.filter { skill in
            switch effectiveCategory {
            case "all": return true
            case "saved": return store.favorites.contains(skill.slug)
            default: return skill.categoryId == effectiveCategory
            }
        }
    }

    private var categoryNames: [String: String] {
        Dictionary(uniqueKeysWithValues: store.catalog.categories.map { ($0.id, $0.localizedName(language: languageSettings.language)) })
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Knots, NZ rigs, and safe fish handling")
                        .font(.subheadline)
                        .foregroundStyle(CatchCheckColor.tileText)
                        .padding(.horizontal, 20)

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            SkillFilterChip(title: tr("All"), selected: effectiveCategory == "all") {
                                selectedCategory = "all"
                            }
                            if !store.favorites.isEmpty {
                                SkillFilterChip(title: tr("Saved"), systemImage: "bookmark.fill", selected: effectiveCategory == "saved") {
                                    selectedCategory = "saved"
                                }
                            }
                            ForEach(store.catalog.categories) { cat in
                                SkillFilterChip(
                                    title: cat.localizedName(language: languageSettings.language),
                                    selected: effectiveCategory == cat.id
                                ) {
                                    selectedCategory = cat.id
                                }
                            }
                        }
                        .padding(.horizontal, 20)
                    }

                    if visibleSkills.isEmpty {
                        Text("No skills found in this category.")
                            .foregroundStyle(CatchCheckColor.tileText)
                            .frame(maxWidth: .infinity, alignment: .center)
                            .padding(.top, 36)
                    } else {
                        LazyVStack(spacing: 12) {
                            ForEach(visibleSkills) { skill in
                                let loc = skill.localized(language: languageSettings.language)
                                let isFav = store.favorites.contains(skill.slug)
                                Button {
                                    activeSlug = skill.slug
                                } label: {
                                    HStack(spacing: 14) {
                                        if skill.mediaType == "vector", let anim = skill.animation {
                                            SkillVectorThumbnail(animation: anim)
                                                .frame(width: 88, height: 58)
                                        } else {
                                            ZStack {
                                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                                    .fill(CatchCheckColor.tile)
                                                Image(systemName: skill.mediaType == "video" ? "play.circle.fill" : "photo")
                                                    .font(.title3)
                                                    .foregroundStyle(CatchCheckColor.accent)
                                            }
                                            .frame(width: 88, height: 58)
                                        }

                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(verbatim: loc.title)
                                                .font(.headline)
                                                .foregroundStyle(CatchCheckColor.navy)
                                                .lineLimit(1)
                                            Text(verbatim: loc.summary)
                                                .font(.caption)
                                                .foregroundStyle(CatchCheckColor.tileText)
                                                .lineLimit(2)
                                                .multilineTextAlignment(.leading)
                                            HStack(spacing: 8) {
                                                Text(verbatim: categoryNames[skill.categoryId] ?? skill.categoryId)
                                                    .font(.caption2.weight(.semibold))
                                                    .foregroundStyle(CatchCheckColor.accent)
                                                Text("\(skill.steps.count) steps")
                                                    .font(.caption2)
                                                    .foregroundStyle(CatchCheckColor.tileText)
                                            }
                                        }

                                        Spacer(minLength: 4)

                                        Button {
                                            store.toggleFavorite(skill.slug)
                                        } label: {
                                            Image(systemName: isFav ? "bookmark.fill" : "bookmark")
                                                .foregroundStyle(isFav ? CatchCheckColor.accent : CatchCheckColor.tileText)
                                                .padding(6)
                                        }
                                        .buttonStyle(.plain)

                                        Image(systemName: "chevron.right")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(CatchCheckColor.tileText)
                                    }
                                    .padding(14)
                                    .background(CatchCheckColor.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, 20)
                    }
                }
                .padding(.vertical, 12)
            }
            .background(CatchCheckColor.cream)
            .navigationTitle("Fishing skills")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Done") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Task { await store.sync(force: true) }
                    } label: {
                        if store.isSyncing {
                            ProgressView()
                        } else {
                            Image(systemName: "arrow.clockwise")
                        }
                    }
                }
            }
            .refreshable {
                await store.sync(force: true)
            }
            .navigationDestination(item: $activeSlug) { slug in
                if let skill = store.catalog.skills.first(where: { $0.slug == slug }) {
                    SkillDetailView(
                        skill: skill,
                        categoryName: categoryNames[skill.categoryId] ?? skill.categoryId
                    )
                } else {
                    VStack(spacing: 12) {
                        ProgressView("Loading skill guide…")
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(CatchCheckColor.cream)
                }
            }
            .onAppear {
                if !didApplyInitialSlug, let initialSlug {
                    didApplyInitialSlug = true
                    activeSlug = initialSlug
                }
                Task {
                    await store.sync(force: initialSlug != nil && !store.catalog.skills.contains { $0.slug == initialSlug })
                }
            }
            .onChange(of: initialSlug) { _, next in
                if let next { activeSlug = next }
            }
        }
    }
}

private struct SkillFilterChip: View {
    let title: String
    var systemImage: String? = nil
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                if let systemImage {
                    Image(systemName: systemImage).font(.caption)
                }
                Text(verbatim: title).font(.subheadline.weight(.semibold))
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(selected ? CatchCheckColor.selectedFill : CatchCheckColor.tile, in: Capsule())
            .foregroundStyle(selected ? CatchCheckColor.selectedText : CatchCheckColor.tileText)
        }
        .buttonStyle(.plain)
    }
}

private struct SkillDetailView: View {
    let skill: FishingSkill
    let categoryName: String

    @ObservedObject private var store = SkillsStore.shared
    @ObservedObject private var languageSettings = LanguageSettings.shared
    @State private var activeStep = 0

    var body: some View {
        let lang = languageSettings.language
        let loc = skill.localized(language: lang)
        let isFav = store.favorites.contains(skill.slug)
        let shareBody = SkillShareLink.shareText(title: loc.title, summary: loc.summary, slug: skill.slug, language: lang)

        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(verbatim: loc.title)
                        .font(.title2.bold())
                        .foregroundStyle(CatchCheckColor.navy)
                    Text(verbatim: loc.summary)
                        .font(.body)
                        .foregroundStyle(CatchCheckColor.tileText)
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Text(verbatim: categoryName)
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 6)
                            .background(CatchCheckColor.selectedFill, in: Capsule())
                            .foregroundStyle(CatchCheckColor.selectedText)

                        Text(difficultyLabel(skill.difficulty))
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 6)
                            .background(CatchCheckColor.tile, in: Capsule())
                            .foregroundStyle(CatchCheckColor.tileText)

                        ForEach(loc.bestFor, id: \.self) { tag in
                            Text(verbatim: tag)
                                .font(.caption)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .background(CatchCheckColor.tile, in: Capsule())
                                .foregroundStyle(CatchCheckColor.tileText)
                        }
                    }
                }

                if skill.mediaType == "vector", let animation = skill.animation {
                    SkillAnimationPlayerView(animation: animation, labels: loc.labels, activeStep: $activeStep)
                } else if let mediaUrl = skill.mediaUrl, !mediaUrl.isEmpty {
                    SkillMediaPlayerView(mediaType: skill.mediaType, mediaURL: mediaUrl)
                }

                Text("Steps")
                    .font(.headline)
                    .foregroundStyle(CatchCheckColor.navy)

                VStack(spacing: 10) {
                    ForEach(loc.steps.indices, id: \.self) { idx in
                        let step = loc.steps[idx]
                        let isSelected = skill.mediaType == "vector" && idx == activeStep
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(alignment: .top, spacing: 12) {
                                Text(verbatim: "\(idx + 1)")
                                    .font(.subheadline.bold())
                                    .frame(width: 28, height: 28)
                                    .background(isSelected ? CatchCheckColor.accent : CatchCheckColor.tile, in: Circle())
                                    .foregroundStyle(isSelected ? .white : CatchCheckColor.tileText)

                                VStack(alignment: .leading, spacing: 3) {
                                    Text(verbatim: step.title)
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(CatchCheckColor.navy)
                                    Text(verbatim: step.description)
                                        .font(.subheadline)
                                        .foregroundStyle(CatchCheckColor.tileText)
                                }
                            }
                            if let stepMedia = step.mediaUrl, !stepMedia.isEmpty {
                                CachedMediaImageView(urlString: stepMedia)
                                    .frame(height: 160)
                                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                        .background(
                            isSelected ? CatchCheckColor.selectedFill.opacity(0.65) : CatchCheckColor.surface,
                            in: RoundedRectangle(cornerRadius: 16, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .stroke(isSelected ? CatchCheckColor.accent : CatchCheckColor.outline, lineWidth: isSelected ? 1.5 : 1)
                        )
                        .contentShape(Rectangle())
                        .onTapGesture {
                            activeStep = idx
                        }
                    }
                }

                if !loc.tips.isEmpty {
                    Text("Practical tips")
                        .font(.headline)
                        .foregroundStyle(CatchCheckColor.navy)
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(loc.tips, id: \.self) { tip in
                            HStack(alignment: .top, spacing: 8) {
                                Text(verbatim: "•").bold()
                                Text(verbatim: tip)
                                    .font(.subheadline)
                                    .foregroundStyle(CatchCheckColor.navy)
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .background(CatchCheckColor.tile, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .padding(20)
        }
        .background(CatchCheckColor.cream)
        .navigationTitle(Text(verbatim: loc.title))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button {
                    store.toggleFavorite(skill.slug)
                } label: {
                    Image(systemName: isFav ? "bookmark.fill" : "bookmark")
                }
                ShareLink(item: shareBody, subject: Text(verbatim: loc.title)) {
                    Image(systemName: "square.and.arrow.up")
                }
            }
        }
    }

    private func difficultyLabel(_ difficulty: String) -> String {
        switch difficulty {
        case "intermediate": return "Intermediate"
        case "advanced": return "Advanced"
        default: return "Beginner"
        }
    }
}
