package nz.fishingnz.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class SkillsRepositoryTest {
    private fun loadBundledCatalog(): SkillsCatalog {
        val candidates = listOf(
            File("src/main/assets/fishing_skills.json"),
            File("app/src/main/assets/fishing_skills.json"),
        )
        val file = candidates.firstOrNull { it.isFile }
            ?: error("Could not locate fishing_skills.json from ${File(".").absolutePath}")
        return requireNotNull(SkillsCatalog.parse(file.readText()))
    }

    @Test fun parsesBundledCatalogWithAllStarterCategoriesAndSkills() {
        val catalog = loadBundledCatalog()
        assertEquals(3, catalog.categories.size)
        assertEquals(16, catalog.skills.size)
        assertTrue(catalog.skills.all { it.steps.isNotEmpty() })
        assertTrue(catalog.skills.filter { it.mediaType == "vector" }.all { it.animation?.steps?.size == it.steps.size })
    }

    @Test fun resolvesLocalizedTranslationsAndFallsBackToEnglish() {
        val catalog = loadBundledCatalog()
        val uni = catalog.skills.first { it.slug == "uni-knot" }
        assertEquals("Uni Knot", uni.localized("en").title)
        assertEquals("单结（Uni Knot）", uni.localized("zh-Hans").title)
        assertEquals("單結（Uni Knot）", uni.localized("zh-Hant").title)
        assertEquals("유니 매듭", uni.localized("ko").title)
        assertEquals("यूनी नॉट", uni.localized("hi").title)
        assertEquals("Uni Knot", uni.localized("fr").title)
        assertNotNull(uni.localized("zh-Hans").labels["Standing line"])

        val knots = catalog.categories.first { it.id == "knots" }
        assertEquals("鱼结", knots.localizedName("zh-Hans"))
        assertEquals("Knots", knots.localizedName("unknown"))
    }

    @Test fun parsesAndBuildsShareLinksAcrossAllSupportedSchemes() {
        assertEquals("https://fishing.fishnz.space/s/uni-knot", SkillShareLink.url("uni-knot", "en"))
        assertEquals("https://fishing.fishnz.space/s/uni-knot?lang=zh-Hans", SkillShareLink.url("uni-knot", "zh-Hans"))
        assertEquals("uni-knot", SkillShareLink.slugFromString("https://fishing.fishnz.space/s/uni-knot"))
        assertEquals("uni-knot", SkillShareLink.slugFromString("https://fishing.fishnz.space/s/uni-knot?lang=ko"))
        assertEquals("strayline-rig", SkillShareLink.slugFromString("nz.fishingnz.catchcheck://s/strayline-rig"))
        assertEquals("strayline-rig", SkillShareLink.slugFromString("nz.fishingnz.app://s/strayline-rig"))
        assertNull(SkillShareLink.slugFromString("https://fishing.fishnz.space/w/k3F9xQ2m"))
        assertNull(SkillShareLink.slugFromString("https://fishing.fishnz.space/s/INVALID_SLUG!"))
        assertNull(SkillShareLink.slugFromString("https://example.com/s/uni-knot"))
    }
}
