package nz.fishingnz.app.ui

import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color

/**
 * Material's FilterChip in the app's calm style: a soft grey fill with no outline, and the pale accent blue when
 * selected. Declared in this package, like [Text], so every `FilterChip(…)` here picks it over the star-imported
 * `androidx.compose.material3.FilterChip`; don't import that one by name. The iPhone app's `ChoiceButton` matches.
 */
@Composable
fun FilterChip(
    selected: Boolean,
    onClick: () -> Unit,
    label: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
) {
    val scheme = MaterialTheme.colorScheme
    androidx.compose.material3.FilterChip(
        selected = selected, onClick = onClick, label = label, modifier = modifier, enabled = enabled,
        leadingIcon = leadingIcon, trailingIcon = trailingIcon,
        colors = FilterChipDefaults.filterChipColors(
            containerColor = scheme.surfaceVariant, labelColor = scheme.onSurfaceVariant,
            iconColor = scheme.onSurfaceVariant,
            selectedContainerColor = scheme.primaryContainer, selectedLabelColor = scheme.onPrimaryContainer,
            selectedLeadingIconColor = scheme.onPrimaryContainer, selectedTrailingIconColor = scheme.onPrimaryContainer,
        ),
        border = FilterChipDefaults.filterChipBorder(enabled = enabled, selected = selected,
            borderColor = Color.Transparent, selectedBorderColor = Color.Transparent,
            disabledBorderColor = Color.Transparent, disabledSelectedBorderColor = Color.Transparent),
    )
}
