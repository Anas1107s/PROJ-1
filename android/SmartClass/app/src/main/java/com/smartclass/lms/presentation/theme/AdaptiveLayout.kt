package com.smartclass.lms.presentation.theme

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

enum class SmartClassWidthSizeClass {
    COMPACT,
    MEDIUM,
    EXPANDED
}

enum class SmartClassNavigationType {
    MODAL_DRAWER,
    NAVIGATION_RAIL,
    PERMANENT_DRAWER
}

@Immutable
data class SmartClassWindowInfo(
    val widthClass: SmartClassWidthSizeClass,
    val navigationType: SmartClassNavigationType,
    val screenWidthDp: Int,
    val screenHeightDp: Int,
    val isLandscape: Boolean,
    val isCompactHeight: Boolean,
    val gridColumns: Int,
    val contentMaxWidth: Dp,
    val horizontalPadding: Dp
)

@Composable
fun rememberSmartClassWindowInfo(): SmartClassWindowInfo {
    val config = LocalConfiguration.current
    val widthDp = config.screenWidthDp
    val heightDp = config.screenHeightDp

    return remember(widthDp, heightDp) {
        val widthClass = when {
            widthDp >= 840 -> SmartClassWidthSizeClass.EXPANDED
            widthDp >= 600 -> SmartClassWidthSizeClass.MEDIUM
            else -> SmartClassWidthSizeClass.COMPACT
        }
        val navigationType = when (widthClass) {
            SmartClassWidthSizeClass.COMPACT -> SmartClassNavigationType.MODAL_DRAWER
            SmartClassWidthSizeClass.MEDIUM -> SmartClassNavigationType.NAVIGATION_RAIL
            SmartClassWidthSizeClass.EXPANDED -> SmartClassNavigationType.PERMANENT_DRAWER
        }
        val gridColumns = when {
            widthDp >= 1120 -> 3
            widthDp >= 600 -> 2
            else -> 1
        }
        val contentMaxWidth = when (widthClass) {
            SmartClassWidthSizeClass.EXPANDED -> 1080.dp
            SmartClassWidthSizeClass.MEDIUM -> 800.dp
            SmartClassWidthSizeClass.COMPACT -> Dp.Unspecified
        }
        val horizontalPadding = when (widthClass) {
            SmartClassWidthSizeClass.EXPANDED -> 28.dp
            SmartClassWidthSizeClass.MEDIUM -> 22.dp
            SmartClassWidthSizeClass.COMPACT -> 16.dp
        }
        SmartClassWindowInfo(
            widthClass = widthClass,
            navigationType = navigationType,
            screenWidthDp = widthDp,
            screenHeightDp = heightDp,
            isLandscape = widthDp > heightDp,
            isCompactHeight = heightDp < 480,
            gridColumns = gridColumns,
            contentMaxWidth = contentMaxWidth,
            horizontalPadding = horizontalPadding
        )
    }
}

/**
 * Centers screen content cleanly inside an optimal readable column on tablets, foldables,
 * and landscape viewports while expanding edge-to-edge on compact phones.
 */
@Composable
fun AdaptiveContentBox(
    modifier: Modifier = Modifier,
    maxWidth: Dp = 880.dp,
    horizontalPadding: Dp = 0.dp,
    content: @Composable BoxScope.() -> Unit
) {
    val windowInfo = rememberSmartClassWindowInfo()
    val effectiveMaxWidth = if (windowInfo.widthClass == SmartClassWidthSizeClass.COMPACT) Dp.Unspecified else maxWidth

    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (effectiveMaxWidth != Dp.Unspecified) Modifier.widthIn(max = effectiveMaxWidth) else Modifier)
                .padding(horizontal = horizontalPadding),
            content = content
        )
    }
}
