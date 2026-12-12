package nz.fishingnz.app.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import nz.fishingnz.app.data.FishingSkill
import nz.fishingnz.app.data.I18n
import nz.fishingnz.app.data.SkillShareLink
import nz.fishingnz.app.data.SkillsFavoritesStore
import nz.fishingnz.app.data.SkillsSync
import nz.fishingnz.app.data.tr
import nz.fishingnz.app.viewmodel.FishingUiState
import nz.fishingnz.app.viewmodel.FishingViewModel
import java.io.File

@Composable
fun SkillsScreen(modifier: Modifier = Modifier, state: FishingUiState, vm: FishingViewModel) {
    val revision by SkillsSync.revision
    val favorites by SkillsFavoritesStore.favorites
    val catalog = remember(revision) { SkillsSync.catalog() }
    val language = I18n.language
    var selectedCategory by remember { mutableStateOf("all") }
    var refreshing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        SkillsSync.sync(force = false)
    }

    val selectedSkill = state.selectedSkillSlug?.let { slug ->
        catalog.skills.firstOrNull { it.slug == slug }
    }

    if (selectedSkill != null) {
        val catName = catalog.categories.firstOrNull { it.id == selectedSkill.categoryId }?.localizedName(language)
            ?: selectedSkill.categoryId
        SkillDetailContent(
            skill = selectedSkill,
            categoryName = catName,
            language = language,
            isFavorite = favorites.contains(selectedSkill.slug),
            onToggleFavorite = { SkillsFavoritesStore.toggle(selectedSkill.slug) },
            modifier = modifier,
        )
        return
    }

    val effectiveCategory = if (selectedCategory == "saved" && favorites.isEmpty()) "all" else selectedCategory
    val visibleSkills = remember(catalog, effectiveCategory, favorites) {
        catalog.skills.filter { skill ->
            when (effectiveCategory) {
                "all" -> true
                "saved" -> favorites.contains(skill.slug)
                else -> skill.categoryId == effectiveCategory
            }
        }
    }
    val categoryNames = remember(catalog, language) {
        catalog.categories.associate { it.id to it.localizedName(language) }
    }

    Column(modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                "Knots, NZ rigs, and safe fish handling",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.weight(1f),
            )
            IconButton(
                enabled = !refreshing,
                onClick = {
                    scope.launch {
                        refreshing = true
                        SkillsSync.sync(force = true)
                        refreshing = false
                    }
                },
            ) {
                if (refreshing) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Default.Refresh, contentDescription = tr("Refresh skills"))
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FilterChip(
                selected = effectiveCategory == "all",
                onClick = { selectedCategory = "all" },
                label = { Text("All") },
            )
            if (favorites.isNotEmpty()) {
                FilterChip(
                    selected = effectiveCategory == "saved",
                    onClick = { selectedCategory = "saved" },
                    label = { Text("Saved") },
                    leadingIcon = { Icon(Icons.Default.Bookmark, contentDescription = null, modifier = Modifier.size(16.dp)) },
                )
            }
            catalog.categories.forEach { cat ->
                FilterChip(
                    selected = effectiveCategory == cat.id,
                    onClick = { selectedCategory = cat.id },
                    label = { androidx.compose.material3.Text(cat.localizedName(language)) },
                )
            }
        }

        if (state.selectedSkillSlug != null && refreshing) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
        } else if (visibleSkills.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                Text("No skills found in this category.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(visibleSkills, key = { it.id }) { skill ->
                    val loc = skill.localized(language)
                    val isFav = favorites.contains(skill.slug)
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { vm.selectSkill(skill.slug) },
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            if (skill.mediaType == "vector" && skill.animation != null) {
                                SkillVectorThumbnail(
                                    animation = skill.animation,
                                    modifier = Modifier.width(88.dp).height(58.dp),
                                )
                            } else {
                                Box(
                                    modifier = Modifier
                                        .width(88.dp)
                                        .height(58.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(MaterialTheme.colorScheme.surfaceVariant),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(
                                        if (skill.mediaType == "video") Icons.Default.PlayCircle else Icons.Default.Image,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                    )
                                }
                            }

                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                androidx.compose.material3.Text(
                                    text = loc.title,
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                androidx.compose.material3.Text(
                                    text = loc.summary,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    androidx.compose.material3.Text(
                                        text = categoryNames[skill.categoryId] ?: skill.categoryId,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                    Text(
                                        "${skill.steps.size} steps",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }

                            Column(horizontalAlignment = Alignment.End) {
                                IconButton(onClick = { SkillsFavoritesStore.toggle(skill.slug) }) {
                                    Icon(
                                        if (isFav) Icons.Default.Bookmark else Icons.Default.BookmarkBorder,
                                        contentDescription = tr(if (isFav) "Remove bookmark" else "Save skill"),
                                        tint = if (isFav) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                Icon(
                                    Icons.Default.ChevronRight,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SkillDetailContent(
    skill: FishingSkill,
    categoryName: String,
    language: String,
    isFavorite: Boolean,
    onToggleFavorite: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val loc = remember(skill, language) { skill.localized(language) }
    var activeStep by remember(skill.id) { mutableIntStateOf(0) }

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                androidx.compose.material3.Text(
                    text = loc.title,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                )
                androidx.compose.material3.Text(
                    text = loc.summary,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Row {
                IconButton(onClick = onToggleFavorite) {
                    Icon(
                        if (isFavorite) Icons.Default.Bookmark else Icons.Default.BookmarkBorder,
                        contentDescription = tr(if (isFavorite) "Remove bookmark" else "Save skill"),
                        tint = if (isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = { shareSkill(context, loc.title, loc.summary, skill.slug, language) }) {
                    Icon(Icons.Default.Share, contentDescription = tr("Share skill"))
                }
            }
        }

        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Surface(shape = CircleShape, color = MaterialTheme.colorScheme.primaryContainer) {
                androidx.compose.material3.Text(
                    text = categoryName,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    fontWeight = FontWeight.SemiBold,
                )
            }
            Surface(shape = CircleShape, color = MaterialTheme.colorScheme.surfaceVariant) {
                Text(
                    text = difficultyLabel(skill.difficulty),
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            loc.bestFor.forEach { tag ->
                Surface(shape = CircleShape, color = MaterialTheme.colorScheme.surfaceVariant) {
                    androidx.compose.material3.Text(
                        text = tag,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        if (skill.mediaType == "vector" && skill.animation != null) {
            SkillAnimationPlayer(
                animation = skill.animation,
                labels = loc.labels,
                activeStep = activeStep,
                onStepChange = { activeStep = it },
            )
        } else if (!skill.mediaUrl.isNullOrBlank()) {
            SkillMediaPlayer(mediaType = skill.mediaType, mediaUrl = skill.mediaUrl)
        }

        Text("Steps", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            loc.steps.forEachIndexed { idx, step ->
                val isSelected = skill.mediaType == "vector" && idx == activeStep
                val borderColor = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant
                val containerColor = if (isSelected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f) else MaterialTheme.colorScheme.surface
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = containerColor,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(if (isSelected) 1.5.dp else 1.dp, borderColor, RoundedCornerShape(16.dp))
                        .clickable { activeStep = idx },
                ) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                            Box(
                                modifier = Modifier
                                    .size(28.dp)
                                    .clip(CircleShape)
                                    .background(if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant),
                                contentAlignment = Alignment.Center,
                            ) {
                                androidx.compose.material3.Text(
                                    text = "${idx + 1}",
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                androidx.compose.material3.Text(
                                    text = step.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                androidx.compose.material3.Text(
                                    text = step.description,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                        val stepMedia = step.mediaUrl
                        if (!stepMedia.isNullOrBlank()) {
                            var stepFile by remember(stepMedia) { mutableStateOf<File?>(null) }
                            LaunchedEffect(stepMedia) { stepFile = SkillsSync.mediaFile(stepMedia) }
                            stepFile?.let { file ->
                                CachedImageOrGif(
                                    file = file,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(160.dp)
                                        .clip(RoundedCornerShape(12.dp)),
                                )
                            }
                        }
                    }
                }
            }
        }

        if (loc.tips.isNotEmpty()) {
            Text("Practical tips", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f)),
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    loc.tips.forEach { tip ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                            androidx.compose.material3.Text("•", fontWeight = FontWeight.Bold)
                            androidx.compose.material3.Text(
                                text = tip,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(16.dp))
    }
}

private fun difficultyLabel(difficulty: String): String = when (difficulty) {
    "intermediate" -> "Intermediate"
    "advanced" -> "Advanced"
    else -> "Beginner"
}

private fun shareSkill(context: Context, title: String, summary: String, slug: String, language: String) {
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, title)
        putExtra(Intent.EXTRA_TEXT, SkillShareLink.shareText(title, summary, slug, language))
    }
    try {
        context.startActivity(Intent.createChooser(send, tr("Share skill")))
    } catch (_: ActivityNotFoundException) {
        /* No app can share text on this device. */
    }
}
