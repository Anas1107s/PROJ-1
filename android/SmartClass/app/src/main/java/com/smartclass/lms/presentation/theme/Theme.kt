package com.smartclass.lms.presentation.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import com.smartclass.lms.R
import com.smartclass.lms.data.local.ThemeMode

// Formal Academic Sans-Serif Family (Inter variable font bundled offline in res/font)
@OptIn(ExperimentalTextApi::class)
val SmartClassFontFamily = FontFamily(
    Font(
        resId = R.font.inter_regular,
        weight = FontWeight.Normal,
        variationSettings = FontVariation.Settings(FontVariation.weight(400))
    ),
    Font(
        resId = R.font.inter_regular,
        weight = FontWeight.Medium,
        variationSettings = FontVariation.Settings(FontVariation.weight(500))
    ),
    Font(
        resId = R.font.inter_regular,
        weight = FontWeight.SemiBold,
        variationSettings = FontVariation.Settings(FontVariation.weight(600))
    ),
    Font(
        resId = R.font.inter_regular,
        weight = FontWeight.Bold,
        variationSettings = FontVariation.Settings(FontVariation.weight(700))
    )
)

// Google Classroom & Material 3 Workspace Palette
val ClassroomGreen = Color(0xFF137333)
val ClassroomGreenVibrant = Color(0xFF1E8E3E)
val GoogleBlue = Color(0xFF1A73E8)
val ClassroomBlueTheme = Color(0xFF1967D2)
val ClassroomTealTheme = Color(0xFF007B83)
val ClassroomPurpleTheme = Color(0xFF7627BB)
val ClassroomPinkTheme = Color(0xFFB80672)
val ClassroomOrangeTheme = Color(0xFFE37400)
val ClassroomSlateTheme = Color(0xFF455A64)
val ClassroomCyanTheme = Color(0xFF129EAF)

val ClassroomSuccess = Color(0xFF137333)
val ClassroomSuccessContainer = Color(0xFFE6F4EA)
val ClassroomOnSuccessContainer = Color(0xFF0D652D)

val ClassroomWarning = Color(0xFFB06000)
val ClassroomWarningContainer = Color(0xFFFEF7E0)
val ClassroomOnWarningContainer = Color(0xFF7A3E00)

@Immutable
data class ScholarisExtendedColors(
    val isDark: Boolean = false,
    val success: Color = ClassroomSuccess,
    val onSuccess: Color = Color.White,
    val successContainer: Color = ClassroomSuccessContainer,
    val onSuccessContainer: Color = ClassroomOnSuccessContainer,
    val warning: Color = ClassroomWarning,
    val onWarning: Color = Color.White,
    val warningContainer: Color = ClassroomWarningContainer,
    val onWarningContainer: Color = ClassroomOnWarningContainer,
    val cardSurface: Color = Color.White,
    val mutedSurface: Color = Color(0xFFE8EEF5),
    val googleBlue: Color = GoogleBlue,
    val googleBlueContainer: Color = Color(0xFFE8F0FE),
    val onGoogleBlueContainer: Color = Color(0xFF174EA6),
    val bannerIndigo: Color = ClassroomBlueTheme,
    val bannerTeal: Color = ClassroomGreen,
    val bannerSlate: Color = ClassroomSlateTheme,
    val bannerAmber: Color = ClassroomOrangeTheme
)

val LocalScholarisColors = staticCompositionLocalOf { ScholarisExtendedColors() }

private val LightColors = lightColorScheme(
    primary = Color(0xFF137333),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE6F4EA),
    onPrimaryContainer = Color(0xFF0D652D),
    secondary = Color(0xFF1A73E8),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE8F0FE),
    onSecondaryContainer = Color(0xFF174EA6),
    tertiary = Color(0xFFE37400),
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFFEF7E0),
    onTertiaryContainer = Color(0xFF7A3E00),
    error = Color(0xFFD93025),
    onError = Color.White,
    errorContainer = Color(0xFFFCE8E6),
    onErrorContainer = Color(0xFFA50E0E),
    background = Color(0xFFF3F6FA),
    onBackground = Color(0xFF181C20),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF181C20),
    surfaceVariant = Color(0xFFE9EEF6),
    onSurfaceVariant = Color(0xFF42474E),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF8FAFD),
    surfaceContainer = Color(0xFFF0F4F9),
    surfaceContainerHigh = Color(0xFFE6ECF4),
    surfaceContainerHighest = Color(0xFFDCE3ED),
    outline = Color(0xFF72777F),
    outlineVariant = Color(0xFFD8DEE6),
    inverseSurface = Color(0xFF2E3136),
    inverseOnSurface = Color(0xFFF2F3F5),
    inversePrimary = Color(0xFF81C995)
)

// High-contrast dark palette with crisp surface separation, legible secondary labels, and sharp outlines
private val DarkColors = darkColorScheme(
    primary = Color(0xFF81C995),
    onPrimary = Color(0xFF072B12),
    primaryContainer = Color(0xFF1A3D26),
    onPrimaryContainer = Color(0xFFD2F5DC),
    secondary = Color(0xFF8AB4F8),
    onSecondary = Color(0xFF06255B),
    secondaryContainer = Color(0xFF1E3760),
    onSecondaryContainer = Color(0xFFDCE8FD),
    tertiary = Color(0xFFFDD663),
    onTertiary = Color(0xFF3F2800),
    tertiaryContainer = Color(0xFF563900),
    onTertiaryContainer = Color(0xFFFFF0C7),
    error = Color(0xFFF28B82),
    onError = Color(0xFF56100C),
    errorContainer = Color(0xFF5C1917),
    onErrorContainer = Color(0xFFFCD8D5),
    background = Color(0xFF0E1116),
    onBackground = Color(0xFFF1F3F5),
    surface = Color(0xFF171B22),
    onSurface = Color(0xFFF1F3F5),
    surfaceVariant = Color(0xFF232933),
    onSurfaceVariant = Color(0xFFC8CFD8),
    surfaceContainerLowest = Color(0xFF13171D),
    surfaceContainerLow = Color(0xFF1B2028),
    surfaceContainer = Color(0xFF202630),
    surfaceContainerHigh = Color(0xFF282F3C),
    surfaceContainerHighest = Color(0xFF323A49),
    outline = Color(0xFF8C94A0),
    outlineVariant = Color(0xFF3A4250),
    inverseSurface = Color(0xFFE9ECEF),
    inverseOnSurface = Color(0xFF181C20),
    inversePrimary = Color(0xFF137333)
)

private val ClassroomShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

private fun TextStyle.scaled(factor: Float): TextStyle =
    copy(
        fontSize = (fontSize.value * factor).sp,
        lineHeight = if (lineHeight.isSp) (lineHeight.value * factor).sp else lineHeight
    )

@Composable
fun SmartClassTheme(
    themeMode: ThemeMode = ThemeMode.SYSTEM,
    fontScale: Float = 1.0f,
    highContrast: Boolean = false,
    content: @Composable () -> Unit
) {
    val isDark = when (themeMode) {
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
    }

    val baseScheme = if (isDark) DarkColors else LightColors
    val colorScheme = if (highContrast) {
        baseScheme.copy(
            background = if (isDark) Color.Black else Color.White,
            onBackground = if (isDark) Color.White else Color.Black,
            surface = if (isDark) Color(0xFF0C0E12) else Color.White,
            onSurface = if (isDark) Color.White else Color.Black,
            onSurfaceVariant = if (isDark) Color(0xFFE2E6EC) else Color(0xFF1F2328),
            outline = if (isDark) Color(0xFFE8EAED) else Color(0xFF1F1F1F),
            outlineVariant = if (isDark) Color(0xFF6B7280) else Color(0xFF57606A)
        )
    } else baseScheme

    val extendedColors = if (isDark) {
        ScholarisExtendedColors(
            isDark = true,
            success = Color(0xFF81C995),
            onSuccess = Color(0xFF072B12),
            successContainer = Color(0xFF1A3D26),
            onSuccessContainer = Color(0xFFD2F5DC),
            warning = Color(0xFFFDD663),
            onWarning = Color(0xFF3F2800),
            warningContainer = Color(0xFF563900),
            onWarningContainer = Color(0xFFFFF0C7),
            cardSurface = if (highContrast) Color(0xFF111419) else Color(0xFF191E26),
            mutedSurface = Color(0xFF242B36),
            googleBlue = Color(0xFF8AB4F8),
            googleBlueContainer = Color(0xFF1E3760),
            onGoogleBlueContainer = Color(0xFFDCE8FD),
            bannerIndigo = Color(0xFF1A56B0),
            bannerTeal = Color(0xFF137333),
            bannerSlate = Color(0xFF37474F),
            bannerAmber = Color(0xFFB06000)
        )
    } else {
        ScholarisExtendedColors(isDark = false)
    }

    val scaledTypography = Typography(
        displayLarge = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 30.sp,
            lineHeight = 38.sp,
            letterSpacing = (-0.3).sp
        ).scaled(fontScale),
        headlineMedium = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 24.sp,
            lineHeight = 32.sp,
            letterSpacing = (-0.2).sp
        ).scaled(fontScale),
        headlineSmall = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 20.sp,
            lineHeight = 28.sp,
            letterSpacing = (-0.1).sp
        ).scaled(fontScale),
        titleLarge = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 19.sp,
            lineHeight = 26.sp,
            letterSpacing = 0.sp
        ).scaled(fontScale),
        titleMedium = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 16.sp,
            lineHeight = 24.sp,
            letterSpacing = 0.05.sp
        ).scaled(fontScale),
        titleSmall = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 14.5.sp,
            lineHeight = 20.sp,
            letterSpacing = 0.1.sp
        ).scaled(fontScale),
        bodyLarge = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 16.sp,
            lineHeight = 24.sp,
            letterSpacing = 0.1.sp
        ).scaled(fontScale),
        bodyMedium = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 14.5.sp,
            lineHeight = 22.sp,
            letterSpacing = 0.15.sp
        ).scaled(fontScale),
        bodySmall = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 13.sp,
            lineHeight = 19.sp,
            letterSpacing = 0.2.sp
        ).scaled(fontScale),
        labelLarge = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 14.sp,
            lineHeight = 20.sp,
            letterSpacing = 0.1.sp
        ).scaled(fontScale),
        labelMedium = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 12.5.sp,
            lineHeight = 18.sp,
            letterSpacing = 0.25.sp
        ).scaled(fontScale),
        labelSmall = TextStyle(
            fontFamily = SmartClassFontFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 11.5.sp,
            lineHeight = 16.sp,
            letterSpacing = 0.3.sp
        ).scaled(fontScale)
    )

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window
            if (window != null) {
                val controller = WindowCompat.getInsetsController(window, view)
                controller.isAppearanceLightStatusBars = !isDark
                controller.isAppearanceLightNavigationBars = !isDark
            }
        }
    }

    CompositionLocalProvider(LocalScholarisColors provides extendedColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            shapes = ClassroomShapes,
            typography = scaledTypography,
            content = content
        )
    }
}
