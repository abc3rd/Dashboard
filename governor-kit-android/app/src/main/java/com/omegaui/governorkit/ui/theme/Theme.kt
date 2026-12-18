package com.omegaui.governorkit.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Official Omega UI Brand Palette
val OmegaMagenta = Color(0xFFEA00EA)
val OmegaSilver = Color(0xFFC3C3C3)
val OmegaGreen = Color(0xFF4ADE80)
val OmegaCharcoal = Color(0xFF1D1D1D)
val OmegaWhite = Color(0xFFFFFFFF)
val OmegaBlue = Color(0xFF2798FE)
val OmegaUmber = Color(0xFF312A21)
val OmegaCardDark = Color(0xFF262320)

private val GovernorColorScheme = darkColorScheme(
    primary = OmegaMagenta,
    onPrimary = OmegaWhite,
    secondary = OmegaGreen,
    onSecondary = OmegaCharcoal,
    tertiary = OmegaBlue,
    onTertiary = OmegaWhite,
    background = OmegaCharcoal,
    onBackground = OmegaWhite,
    surface = OmegaCardDark,
    onSurface = OmegaWhite,
    surfaceVariant = OmegaUmber,
    onSurfaceVariant = OmegaSilver,
    outline = OmegaSilver
)

@Composable
fun GovernorKitTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = GovernorColorScheme,
        content = content
    )
}
