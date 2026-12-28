package com.smartclass.lms.presentation.home

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.automirrored.filled.Grading
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

@Immutable
internal data class RoleDashboardPalette(
    val screenBg: Color,
    val topBarBg: Color,
    val cardBg: Color,
    val softCardBg: Color,
    val cardBorder: Color,
    val primary: Color,
    val primarySoft: Color,
    val secondary: Color,
    val textPrimary: Color,
    val textMuted: Color,
    val heroColors: List<Color>,
    val fabBg: Color,
    val fabContent: Color,
    val accent1: Color,
    val accent1Bg: Color,
    val accent2: Color,
    val accent2Bg: Color,
    val accent3: Color,
    val accent3Bg: Color,
    val accent4: Color,
    val accent4Bg: Color,
)

@Composable
internal fun rememberRoleDashboardPalette(role: DashboardRole): RoleDashboardPalette {
    val isDark = LocalScholarisColors.current.isDark
    return remember(role, isDark) {
        when (role) {
            // STUDENT: Vibrant, colorful, attractive, energetic
            DashboardRole.STUDENT -> if (!isDark) {
                RoleDashboardPalette(
                    screenBg = Color(0xFFF5F3FF),
                    topBarBg = Color(0xFFFFFFFF),
                    cardBg = Color(0xFFFFFFFF),
                    softCardBg = Color(0xFFEDE9FE),
                    cardBorder = Color(0xFFE4DFFF),
                    primary = Color(0xFF5B21B6),
                    primarySoft = Color(0xFFEDE9FE),
                    secondary = Color(0xFFEC4899),
                    textPrimary = Color(0xFF1E1B4B),
                    textMuted = Color(0xFF5B5675),
                    heroColors = listOf(Color(0xFF4F46E5), Color(0xFF7C3AED), Color(0xFFEC4899)),
                    fabBg = Color(0xFF6D28D9),
                    fabContent = Color.White,
                    accent1 = Color(0xFFD97706), accent1Bg = Color(0xFFFEF3C7), // Amber
                    accent2 = Color(0xFF0284C7), accent2Bg = Color(0xFFE0F2FE), // Sky
                    accent3 = Color(0xFF059669), accent3Bg = Color(0xFFD1FAE5), // Emerald
                    accent4 = Color(0xFFE11D48), accent4Bg = Color(0xFFFFE4E6), // Rose
                )
            } else {
                RoleDashboardPalette(
                    screenBg = Color(0xFF110E22),
                    topBarBg = Color(0xFF17132E),
                    cardBg = Color(0xFF1C1836),
                    softCardBg = Color(0xFF28214F),
                    cardBorder = Color(0xFF332B61),
                    primary = Color(0xFFC4B5FD),
                    primarySoft = Color(0xFF2D235A),
                    secondary = Color(0xFFF472B6),
                    textPrimary = Color(0xFFF5F3FF),
                    textMuted = Color(0xFFBDB6D9),
                    heroColors = listOf(Color(0xFF3730A3), Color(0xFF6D28D9), Color(0xFFBE185D)),
                    fabBg = Color(0xFF8B5CF6),
                    fabContent = Color.White,
                    accent1 = Color(0xFFFBBF24), accent1Bg = Color(0xFF3A2C0A),
                    accent2 = Color(0xFF38BDF8), accent2Bg = Color(0xFF0D2D42),
                    accent3 = Color(0xFF34D399), accent3Bg = Color(0xFF0D3326),
                    accent4 = Color(0xFFFB7185), accent4Bg = Color(0xFF3F1320),
                )
            }

            // TEACHER: Calm, composed, serene sage & muted slate-teal
            DashboardRole.TEACHER -> if (!isDark) {
                RoleDashboardPalette(
                    screenBg = Color(0xFFF1F5F3),
                    topBarBg = Color(0xFFFAFBF9),
                    cardBg = Color(0xFFFAFBF9),
                    softCardBg = Color(0xFFE7EFEA),
                    cardBorder = Color(0xFFD7E2DC),
                    primary = Color(0xFF2E6155),
                    primarySoft = Color(0xFFE3EEE9),
                    secondary = Color(0xFF53756C),
                    textPrimary = Color(0xFF1D2C28),
                    textMuted = Color(0xFF526660),
                    heroColors = listOf(Color(0xFF356358), Color(0xFF4F7D72)),
                    fabBg = Color(0xFF2E6155),
                    fabContent = Color.White,
                    accent1 = Color(0xFF2E6155), accent1Bg = Color(0xFFE5EFEA),
                    accent2 = Color(0xFF416B7A), accent2Bg = Color(0xFFE6EFF2),
                    accent3 = Color(0xFF7B6A4A), accent3Bg = Color(0xFFF3EFE6),
                    accent4 = Color(0xFF9A524D), accent4Bg = Color(0xFFF4EAE8),
                )
            } else {
                RoleDashboardPalette(
                    screenBg = Color(0xFF111816),
                    topBarBg = Color(0xFF16201D),
                    cardBg = Color(0xFF192420),
                    softCardBg = Color(0xFF21302B),
                    cardBorder = Color(0xFF2B3D37),
                    primary = Color(0xFF93C7B7),
                    primarySoft = Color(0xFF21352E),
                    secondary = Color(0xFF9EC0B6),
                    textPrimary = Color(0xFFEBF2EF),
                    textMuted = Color(0xFFA7B8B2),
                    heroColors = listOf(Color(0xFF214239), Color(0xFF2C544B)),
                    fabBg = Color(0xFF79B3A1),
                    fabContent = Color(0xFF0F211B),
                    accent1 = Color(0xFF93C7B7), accent1Bg = Color(0xFF1E332C),
                    accent2 = Color(0xFF93C2D1), accent2Bg = Color(0xFF1C2D33),
                    accent3 = Color(0xFFD1BF97), accent3Bg = Color(0xFF2F2A1F),
                    accent4 = Color(0xFFD69A94), accent4Bg = Color(0xFF33201E),
                )
            }

            // PARENT / GUARDIAN: Calm, warm, reassuring mist-teal & soft sea-glass
            DashboardRole.GUARDIAN -> if (!isDark) {
                RoleDashboardPalette(
                    screenBg = Color(0xFFF1F5F6),
                    topBarBg = Color(0xFFFAFCFC),
                    cardBg = Color(0xFFFAFCFC),
                    softCardBg = Color(0xFFE6EFF1),
                    cardBorder = Color(0xFFD7E3E6),
                    primary = Color(0xFF33626E),
                    primarySoft = Color(0xFFE4EEF0),
                    secondary = Color(0xFF567D84),
                    textPrimary = Color(0xFF1C2B30),
                    textMuted = Color(0xFF52666D),
                    heroColors = listOf(Color(0xFF366370), Color(0xFF538088)),
                    fabBg = Color(0xFF33626E),
                    fabContent = Color.White,
                    accent1 = Color(0xFF33626E), accent1Bg = Color(0xFFE4EEF0),
                    accent2 = Color(0xFF477363), accent2Bg = Color(0xFFE6F0EC),
                    accent3 = Color(0xFF836847), accent3Bg = Color(0xFFF4EFE7),
                    accent4 = Color(0xFF9A5454), accent4Bg = Color(0xFFF5EAEB),
                )
            } else {
                RoleDashboardPalette(
                    screenBg = Color(0xFF10171A),
                    topBarBg = Color(0xFF151F23),
                    cardBg = Color(0xFF192429),
                    softCardBg = Color(0xFF213036),
                    cardBorder = Color(0xFF2B3D45),
                    primary = Color(0xFF90C3CE),
                    primarySoft = Color(0xFF20343B),
                    secondary = Color(0xFFA0C2C9),
                    textPrimary = Color(0xFFEBF1F2),
                    textMuted = Color(0xFFA6B6BA),
                    heroColors = listOf(Color(0xFF1F3E47), Color(0xFF2D535B)),
                    fabBg = Color(0xFF7CB2BE),
                    fabContent = Color(0xFF0E2025),
                    accent1 = Color(0xFF90C3CE), accent1Bg = Color(0xFF1D3136),
                    accent2 = Color(0xFF91C7B2), accent2Bg = Color(0xFF1D332B),
                    accent3 = Color(0xFFD4BE96), accent3Bg = Color(0xFF2F291E),
                    accent4 = Color(0xFFD69A9A), accent4Bg = Color(0xFF332020),
                )
            }

            // ADMIN: Professional, simple, crisp executive slate-navy
            DashboardRole.ADMIN -> if (!isDark) {
                RoleDashboardPalette(
                    screenBg = Color(0xFFF4F6F9),
                    topBarBg = Color(0xFFFFFFFF),
                    cardBg = Color(0xFFFFFFFF),
                    softCardBg = Color(0xFFEEF2F6),
                    cardBorder = Color(0xFFE2E8F0),
                    primary = Color(0xFF1E293B),
                    primarySoft = Color(0xFFE8EEF5),
                    secondary = Color(0xFF2563EB),
                    textPrimary = Color(0xFF0F172A),
                    textMuted = Color(0xFF475569),
                    heroColors = listOf(Color(0xFF0F172A), Color(0xFF1E293B)),
                    fabBg = Color(0xFF1E293B),
                    fabContent = Color.White,
                    accent1 = Color(0xFF1E293B), accent1Bg = Color(0xFFF1F5F9),
                    accent2 = Color(0xFF1D4ED8), accent2Bg = Color(0xFFEFF6FF),
                    accent3 = Color(0xFF15803D), accent3Bg = Color(0xFFF0FDF4),
                    accent4 = Color(0xFFB45309), accent4Bg = Color(0xFFFFFBEB),
                )
            } else {
                RoleDashboardPalette(
                    screenBg = Color(0xFF0D1117),
                    topBarBg = Color(0xFF141A23),
                    cardBg = Color(0xFF161C25),
                    softCardBg = Color(0xFF1E2633),
                    cardBorder = Color(0xFF2A3444),
                    primary = Color(0xFFE2E8F0),
                    primarySoft = Color(0xFF242F40),
                    secondary = Color(0xFF60A5FA),
                    textPrimary = Color(0xFFF1F5F9),
                    textMuted = Color(0xFF94A3B8),
                    heroColors = listOf(Color(0xFF111827), Color(0xFF1E293B)),
                    fabBg = Color(0xFF3B82F6),
                    fabContent = Color.White,
                    accent1 = Color(0xFFE2E8F0), accent1Bg = Color(0xFF1E2633),
                    accent2 = Color(0xFF60A5FA), accent2Bg = Color(0xFF17253B),
                    accent3 = Color(0xFF4ADE80), accent3Bg = Color(0xFF132A1E),
                    accent4 = Color(0xFFFBBF24), accent4Bg = Color(0xFF2E2411),
                )
            }
        }
    }
}

private fun firstNameOf(fullName: String, fallback: String): String {
    val clean = fullName.trim().substringBefore(' ')
    return clean.ifBlank { fallback }
}

private fun formatCurrency(amount: Double, @Suppress("UNUSED_PARAMETER") currency: String = "INR"): String =
    formatRupee(amount)

private fun parseMonthDay(iso: String?): Pair<String, String> {
    if (iso.isNullOrBlank()) return "TBD" to "--"
    val zdt = runCatching { Instant.parse(iso).atZone(ZoneId.systemDefault()) }
        .getOrElse {
            runCatching { LocalDateTime.parse(iso.take(19)).atZone(ZoneId.systemDefault()) }.getOrNull()
        } ?: return "EXAM" to "--"
    return zdt.format(DateTimeFormatter.ofPattern("MMM")).uppercase(Locale.ROOT) to
        zdt.format(DateTimeFormatter.ofPattern("d"))
}

@Composable
private fun StyledCard(
    palette: RoleDashboardPalette,
    modifier: Modifier = Modifier,
    containerColor: Color = palette.cardBg,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        modifier = if (onClick != null) modifier.clip(RoundedCornerShape(18.dp)).clickable { onClick() } else modifier,
        shape = RoundedCornerShape(18.dp),
        color = containerColor,
        border = BorderStroke(1.dp, palette.cardBorder),
        shadowElevation = 0.dp
    ) {
        Column(content = content)
    }
}

@Composable
private fun TintedKpiTile(
    label: String,
    value: String,
    subtitle: String? = null,
    accent: Color,
    bg: Color,
    border: Color,
    icon: ImageVector? = null,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        color = bg,
        border = BorderStroke(1.dp, border.copy(alpha = 0.6f))
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    label,
                    style = MaterialTheme.typography.labelSmall,
                    color = accent.copy(alpha = 0.9f),
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                if (icon != null) {
                    Icon(icon, null, tint = accent, modifier = Modifier.size(16.dp))
                }
            }
            Text(
                value,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = accent,
                maxLines = 1
            )
            if (!subtitle.isNullOrBlank()) {
                Text(
                    subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = accent.copy(alpha = 0.78f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun RoleSectionHeader(
    title: String,
    palette: RoleDashboardPalette,
    icon: ImageVector? = null,
    trailing: (@Composable () -> Unit)? = null
) {
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.weight(1f)
        ) {
            if (icon != null) {
                Box(
                    Modifier
                        .size(30.dp)
                        .clip(RoundedCornerShape(9.dp))
                        .background(palette.primarySoft),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, null, tint = palette.primary, modifier = Modifier.size(17.dp))
                }
            }
            Text(
                title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = palette.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        trailing?.invoke()
    }
}

@Composable
internal fun RoleDashboardSwitcherRow(
    availableRoles: List<DashboardRole>,
    selectedRole: DashboardRole,
    palette: RoleDashboardPalette,
    onSelectRole: (DashboardRole) -> Unit
) {
    if (availableRoles.size <= 1) return
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        availableRoles.forEach { role ->
            val selected = role == selectedRole
            FilterChip(
                selected = selected,
                onClick = { onSelectRole(role) },
                label = {
                    Text(
                        role.label,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal
                    )
                },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = palette.primary,
                    selectedLabelColor = Color.White,
                    containerColor = palette.cardBg,
                    labelColor = palette.textPrimary
                ),
                border = FilterChipDefaults.filterChipBorder(
                    enabled = true,
                    selected = selected,
                    borderColor = palette.cardBorder,
                    selectedBorderColor = palette.primary
                )
            )
        }
    }
}

// ============================================================================
// 1. STUDENT DASHBOARD — Vibrant, Colourful, Attractive & Energetic
// ============================================================================

@Composable
internal fun StudentRoleDashboardContent(
    displayName: String,
    sd: StudentDashboardDto,
    palette: RoleDashboardPalette,
    onOpenClass: (String) -> Unit,
    onOpenTodo: () -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenNotifications: () -> Unit
) {
    val s = LocalAppStrings.current
    val firstName = firstNameOf(displayName, s.roleStudent)
    val completionPct = sd.academicProgress.completionRatePercent.toFloat().coerceIn(0f, 100f)

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // Colourful gradient hero banner with playful Canvas circles + completion ring
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(Brush.linearGradient(palette.heroColors))
        ) {
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(
                    color = Color.White.copy(alpha = 0.14f),
                    radius = size.height * 0.65f,
                    center = Offset(size.width * 0.92f, size.height * 0.15f)
                )
                drawCircle(
                    color = Color.White.copy(alpha = 0.10f),
                    radius = size.height * 0.42f,
                    center = Offset(size.width * 0.72f, size.height * 0.95f)
                )
                drawCircle(
                    color = Color(0xFFFDE68A).copy(alpha = 0.28f),
                    radius = 14f,
                    center = Offset(size.width * 0.58f, size.height * 0.24f)
                )
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 20.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Surface(
                        color = Color.White.copy(alpha = 0.22f),
                        shape = CircleShape
                    ) {
                        Text(
                            s.studentHub,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Text(
                        "Hey, $firstName!",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                    Text(
                        if (sd.pendingSubmissions.isEmpty()) "All caught up — enjoy your day!"
                        else "${sd.pendingSubmissions.size} to-do · ${sd.upcomingExams.size} upcoming exams",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.92f)
                    )
                    Spacer(Modifier.height(4.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Surface(
                            color = Color.White,
                            shape = CircleShape,
                            modifier = Modifier.clickable { onOpenTodo() }
                        ) {
                            Text(
                                "My To-Do",
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.heroColors.first(),
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Surface(
                            color = Color.White.copy(alpha = 0.22f),
                            shape = CircleShape,
                            modifier = Modifier.clickable { onOpenAnalytics() }
                        ) {
                            Text(
                                "Progress",
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                style = MaterialTheme.typography.labelMedium,
                                color = Color.White,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }
                Spacer(Modifier.width(12.dp))
                // Circular Progress Ring
                Box(modifier = Modifier.size(76.dp), contentAlignment = Alignment.Center) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        drawArc(
                            color = Color.White.copy(alpha = 0.25f),
                            startAngle = -90f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = Stroke(width = 9.dp.toPx(), cap = StrokeCap.Round)
                        )
                        drawArc(
                            color = Color(0xFFFDE68A),
                            startAngle = -90f,
                            sweepAngle = (completionPct / 100f) * 360f,
                            useCenter = false,
                            style = Stroke(width = 9.dp.toPx(), cap = StrokeCap.Round)
                        )
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            "${completionPct.toInt()}%",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Text(
                            "Done",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White.copy(alpha = 0.85f)
                        )
                    }
                }
            }
        }

        // Colorful 4-card KPI grid
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            TintedKpiTile(
                label = "Pending",
                value = "${sd.pendingSubmissions.size}",
                subtitle = "To finish",
                accent = palette.accent1,
                bg = palette.accent1Bg,
                border = palette.accent1,
                icon = Icons.AutoMirrored.Filled.Assignment,
                modifier = Modifier.weight(1f)
            )
            TintedKpiTile(
                label = "Missing",
                value = "${sd.missingAssignments.size}",
                subtitle = if (sd.missingAssignments.isEmpty()) "Great job!" else "Action due",
                accent = palette.accent4,
                bg = palette.accent4Bg,
                border = palette.accent4,
                icon = Icons.Default.WarningAmber,
                modifier = Modifier.weight(1f)
            )
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            TintedKpiTile(
                label = "Upcoming Exams",
                value = "${sd.upcomingExams.size}",
                subtitle = "Scheduled",
                accent = palette.accent2,
                bg = palette.accent2Bg,
                border = palette.accent2,
                icon = Icons.Default.Event,
                modifier = Modifier.weight(1f)
            )
            TintedKpiTile(
                label = "Attendance",
                value = "${sd.attendanceOverview.attendanceRatePercent.toInt()}%",
                subtitle = "Avg ${sd.academicProgress.averageScorePercent}%",
                accent = palette.accent3,
                bg = palette.accent3Bg,
                border = palette.accent3,
                icon = Icons.Default.EmojiEvents,
                modifier = Modifier.weight(1f)
            )
        }

        // Upcoming Exam Dates & Times with colourful calendar badges
        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                RoleSectionHeader(
                    title = "Upcoming Exams & Dates",
                    palette = palette,
                    icon = Icons.Default.Event,
                    trailing = {
                        Surface(color = palette.accent2Bg, shape = CircleShape) {
                            Text(
                                "${sd.upcomingExams.size} scheduled",
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.accent2,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                )
                if (sd.upcomingExams.isEmpty()) {
                    Text(
                        "No upcoming exams scheduled right now — keep shining!",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    sd.upcomingExams.take(5).forEachIndexed { idx, exam ->
                        val (mon, day) = parseMonthDay(exam.startsAt)
                        val badgeColor = when (idx % 3) {
                            0 -> palette.accent2
                            1 -> palette.primary
                            else -> palette.secondary
                        }
                        val badgeBg = when (idx % 3) {
                            0 -> palette.accent2Bg
                            1 -> palette.primarySoft
                            else -> palette.accent4Bg
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(palette.screenBg.copy(alpha = 0.7f))
                                .clickable { onOpenClass(exam.courseId) }
                                .padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = badgeBg,
                                modifier = Modifier.size(width = 48.dp, height = 50.dp)
                            ) {
                                Column(
                                    verticalArrangement = Arrangement.Center,
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Text(mon, style = MaterialTheme.typography.labelSmall, color = badgeColor, fontWeight = FontWeight.Bold)
                                    Text(day, style = MaterialTheme.typography.titleMedium, color = badgeColor, fontWeight = FontWeight.Bold)
                                }
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    exam.title,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = palette.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    "${formatFriendlyDateTime(exam.startsAt, "TBD")} · ${exam.durationMinutes} min",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = palette.textMuted
                                )
                            }
                            StatusChip(
                                exam.status,
                                isPositive = exam.status == "ACTIVE",
                                isWarning = exam.status == "SCHEDULED"
                            )
                        }
                    }
                }
            }
        }

        // Assignments & Next Class
        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                RoleSectionHeader(
                    title = "Assignments & Deadlines",
                    palette = palette,
                    icon = Icons.AutoMirrored.Filled.Assignment,
                    trailing = {
                        TextButton(onClick = onOpenTodo, contentPadding = PaddingValues(horizontal = 8.dp)) {
                            Text("See all", color = palette.primary, fontWeight = FontWeight.SemiBold)
                        }
                    }
                )
                if (sd.unreadNotifications > 0) {
                    Surface(
                        color = palette.accent1Bg,
                        shape = CircleShape,
                        modifier = Modifier.clickable { onOpenNotifications() }
                    ) {
                        Row(
                            Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Default.NotificationsActive, null, tint = palette.accent1, modifier = Modifier.size(14.dp))
                            Text(
                                "${sd.unreadNotifications} new updates waiting",
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.accent1,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                val previewItems = (sd.missingAssignments + sd.upcomingAssignments).take(5)
                if (previewItems.isEmpty()) {
                    Text(
                        "You're all caught up — no upcoming or missing assignments!",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    previewItems.forEach { a ->
                        val isMissing = sd.missingAssignments.any { it.id == a.id }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (isMissing) palette.accent4Bg.copy(alpha = 0.6f) else palette.primarySoft.copy(alpha = 0.45f))
                                .clickable { onOpenClass(a.courseId) }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Box(
                                Modifier
                                    .size(8.dp)
                                    .clip(CircleShape)
                                    .background(if (isMissing) palette.accent4 else palette.primary)
                            )
                            Text(
                                a.title,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Medium,
                                color = palette.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                formatFriendlyDue(a.dueAt),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = if (isMissing) palette.accent4 else palette.primary
                            )
                        }
                    }
                }

                if (sd.upcomingClasses.isNotEmpty()) {
                    val nextSlot = sd.upcomingClasses.first()
                    Surface(color = palette.accent2Bg.copy(alpha = 0.7f), shape = RoundedCornerShape(12.dp)) {
                        Row(
                            Modifier.fillMaxWidth().padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Default.Schedule, null, tint = palette.accent2, modifier = Modifier.size(16.dp))
                            Text(
                                "Next: ${nextSlot.courseName} · ${nextSlot.startTime}–${nextSlot.endTime}${nextSlot.room?.let { " ($it)" }.orEmpty()}",
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.accent2,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                if (sd.recentGrades.isNotEmpty()) {
                    val g = sd.recentGrades.first()
                    Surface(color = palette.accent3Bg.copy(alpha = 0.8f), shape = RoundedCornerShape(12.dp)) {
                        Row(
                            Modifier.fillMaxWidth().padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Default.Star, null, tint = palette.accent3, modifier = Modifier.size(16.dp))
                            Text(
                                "Latest mark: ${g.assignmentTitle ?: "Assignment"} · ${g.earnedPoints ?: "-"}/${g.possiblePoints?.toInt() ?: "-"}",
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.accent3,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }
    }
}

// ============================================================================
// 2. TEACHER DASHBOARD — Calm, Composed, Thoughtful + Efficient Search
// ============================================================================

@Composable
internal fun TeacherRoleDashboardContent(
    displayName: String,
    td: TeacherDashboardDto,
    palette: RoleDashboardPalette,
    searchQuery: String,
    searchFilter: String,
    isSearching: Boolean,
    searchResult: TeacherSearchResponseDto?,
    onSearchQueryChange: (String) -> Unit,
    onSearchFilterChange: (String) -> Unit,
    onClearSearch: () -> Unit,
    onOpenClass: (String) -> Unit,
    onOpenAssignment: (String, String) -> Unit,
    onOpenTodo: () -> Unit
) {
    val s = LocalAppStrings.current
    val firstName = firstNameOf(displayName, s.roleTeacher)
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // Calm, serene sage header — gentle and grounded
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(Brush.linearGradient(palette.heroColors))
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 18.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    s.teacherWorkspace,
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.80f),
                    fontWeight = FontWeight.Medium
                )
                Text(
                    "Welcome back, $firstName",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    "${td.classes.size} classes · ${td.totalAssignedStudents} students · ${td.pendingReviewCount} submissions awaiting review",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.88f)
                )
            }
        }

        // Efficient Teacher Search (Students, Assignments, Marks)
        TeacherEfficientSearchPanel(
            palette = palette,
            query = searchQuery,
            filter = searchFilter,
            isSearching = isSearching,
            result = searchResult,
            onQueryChange = onSearchQueryChange,
            onFilterChange = onSearchFilterChange,
            onClear = onClearSearch,
            onOpenClass = onOpenClass,
            onOpenAssignment = onOpenAssignment
        )

        // Calm, uncluttered KPI tiles
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            TintedKpiTile(
                label = "Classes",
                value = "${td.classes.size}",
                subtitle = "Active",
                accent = palette.accent1,
                bg = palette.accent1Bg,
                border = palette.cardBorder,
                modifier = Modifier.weight(1f)
            )
            TintedKpiTile(
                label = "Students",
                value = "${td.totalAssignedStudents}",
                subtitle = "Att ${td.attendanceOverview.attendanceRatePercent.toInt()}%",
                accent = palette.accent2,
                bg = palette.accent2Bg,
                border = palette.cardBorder,
                modifier = Modifier.weight(1f)
            )
            TintedKpiTile(
                label = "To Review",
                value = "${td.pendingReviewCount}",
                subtitle = "Avg ${td.studentPerformanceOverview.averagePercent}%",
                accent = palette.accent3,
                bg = palette.accent3Bg,
                border = palette.cardBorder,
                modifier = Modifier.weight(1f)
            )
        }

        // Submissions awaiting teacher review
        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                RoleSectionHeader(
                    title = "Submissions to Review",
                    palette = palette,
                    icon = Icons.AutoMirrored.Filled.Grading,
                    trailing = {
                        TextButton(onClick = onOpenTodo, contentPadding = PaddingValues(horizontal = 8.dp)) {
                            Text("Open Queue", color = palette.primary)
                        }
                    }
                )
                if (td.submissionsToGrade.isEmpty()) {
                    Text(
                        "Everything is calmly up to date — no pending submissions.",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    td.submissionsToGrade.take(4).forEach { item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { onOpenClass(item.courseId) }
                                .padding(vertical = 6.dp, horizontal = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                "${item.studentName ?: "Student"} · ${item.assignmentTitle ?: "Assignment"}",
                                style = MaterialTheme.typography.bodySmall,
                                color = palette.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Surface(color = palette.accent3Bg, shape = CircleShape) {
                                Text(
                                    "Review",
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 2.dp),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = palette.accent3,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }
                    }
                }
            }
        }

        // Assignment Completion by Students
        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                RoleSectionHeader(
                    title = "Assignment Completion",
                    palette = palette,
                    icon = Icons.Default.TaskAlt
                )
                if (td.assignmentCompletion.isEmpty()) {
                    Text(
                        "No published assignments in your classes yet.",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    td.assignmentCompletion.take(6).forEach { ac ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { onOpenClass(ac.courseId) }
                                .padding(vertical = 3.dp),
                            verticalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(
                                    ac.title,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Medium,
                                    color = palette.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                Text(
                                    "${ac.submittedCount}/${ac.totalStudents} (${ac.completionRatePercent.toInt()}%)",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = palette.primary,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                            LinearProgressIndicator(
                                progress = { (ac.completionRatePercent / 100.0).toFloat().coerceIn(0f, 1f) },
                                color = palette.primary,
                                trackColor = palette.softCardBg,
                                modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape)
                            )
                            Text(
                                "${ac.courseName} · Graded: ${ac.gradedCount} · Missing: ${ac.missingCount} · ${formatFriendlyDue(ac.dueAt)}",
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.textMuted
                            )
                        }
                    }
                }
            }
        }

        // Enrolled Students Details (Scoped strictly to THIS teacher's classes)
        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                RoleSectionHeader(
                    title = "Students in Your Classes (${td.studentDetails.size})",
                    palette = palette,
                    icon = Icons.Default.PeopleOutline
                )
                if (td.studentDetails.isEmpty()) {
                    Text(
                        "No students enrolled in your classes yet.",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    td.studentDetails.take(10).forEachIndexed { idx, st ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            ScholarisAvatar(
                                name = st.displayName,
                                modifier = Modifier.size(34.dp),
                                containerColor = palette.primarySoft,
                                contentColor = palette.primary
                            )
                            Column(Modifier.weight(1f)) {
                                Text(
                                    st.displayName,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Medium,
                                    color = palette.textPrimary
                                )
                                Text(
                                    "${st.courseNames.joinToString(", ")} · ${st.completedAssignments}/${st.totalAssignments} done · Att ${st.attendanceRatePercent.toInt()}%",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = palette.textMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Surface(
                                color = if (st.missingAssignments == 0) palette.accent1Bg else palette.accent4Bg,
                                shape = CircleShape
                            ) {
                                Text(
                                    "${st.averageScorePercent}%",
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (st.missingAssignments == 0) palette.accent1 else palette.accent4
                                )
                            }
                        }
                        if (idx < td.studentDetails.take(10).lastIndex) {
                            HorizontalDivider(color = palette.cardBorder.copy(alpha = 0.7f))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TeacherEfficientSearchPanel(
    palette: RoleDashboardPalette,
    query: String,
    filter: String,
    isSearching: Boolean,
    result: TeacherSearchResponseDto?,
    onQueryChange: (String) -> Unit,
    onFilterChange: (String) -> Unit,
    onClear: () -> Unit,
    onOpenClass: (String) -> Unit,
    onOpenAssignment: (String, String) -> Unit
) {
    StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            val s = LocalAppStrings.current
            OutlinedTextField(
                value = query,
                onValueChange = onQueryChange,
                placeholder = { Text(s.searchTeacherPlaceholder) },
                leadingIcon = { Icon(Icons.Default.Search, null, tint = palette.primary) },
                trailingIcon = {
                    if (query.isNotEmpty()) {
                        IconButton(onClick = onClear) {
                            Icon(Icons.Default.Close, "Clear search", tint = palette.textMuted)
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = palette.primary,
                    unfocusedBorderColor = palette.cardBorder,
                    focusedContainerColor = palette.screenBg.copy(alpha = 0.6f),
                    unfocusedContainerColor = palette.screenBg.copy(alpha = 0.5f)
                ),
                modifier = Modifier.fillMaxWidth()
            )
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf("all" to "All", "students" to "Students", "assignments" to "Assignments", "marks" to "Marks").forEach { (key, label) ->
                    val selected = filter == key
                    FilterChip(
                        selected = selected,
                        onClick = { onFilterChange(key) },
                        label = { Text(label, style = MaterialTheme.typography.labelSmall) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = palette.primarySoft,
                            selectedLabelColor = palette.primary
                        )
                    )
                }
            }

            if (query.trim().length >= 2 && result != null && !isSearching) {
                HorizontalDivider(color = palette.cardBorder)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(
                        "${result.totalMatches} match${if (result.totalMatches == 1) "" else "es"}",
                        style = MaterialTheme.typography.labelSmall,
                        color = palette.textMuted,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        "${result.latencyMs}ms${if (result.cached) " · cached" else ""}",
                        style = MaterialTheme.typography.labelSmall,
                        color = palette.textMuted
                    )
                }
                if (result.totalMatches == 0) {
                    Text(
                        "No matching students, assignments, or marks found in your classes.",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    if (result.students.isNotEmpty()) {
                        Text("Students", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.students.take(5).forEach { st ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.softCardBg.copy(alpha = 0.6f))
                                    .clickable { st.courseIds.firstOrNull()?.let(onOpenClass) }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                ScholarisAvatar(name = st.displayName, modifier = Modifier.size(30.dp), containerColor = palette.primary, contentColor = Color.White)
                                Column(Modifier.weight(1f)) {
                                    Text(st.displayName, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary)
                                    Text(
                                        "${st.email} · ${st.courseNames.joinToString(", ")}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = palette.textMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Text("${st.averageScorePercent}%", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = palette.primary)
                            }
                        }
                    }
                    if (result.assignments.isNotEmpty()) {
                        Text("Assignments", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.assignments.take(5).forEach { a ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.accent2Bg.copy(alpha = 0.6f))
                                    .clickable { onOpenAssignment(a.courseId, a.assignmentId) }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(a.title, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${a.courseName} · ${a.submittedCount}/${a.totalStudents} submitted", style = MaterialTheme.typography.labelSmall, color = palette.textMuted)
                                }
                                Text(a.status, style = MaterialTheme.typography.labelSmall, color = palette.accent2, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                    if (result.marks.isNotEmpty()) {
                        Text("Marks & Grades", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.marks.take(6).forEach { m ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.accent3Bg.copy(alpha = 0.6f))
                                    .clickable { onOpenAssignment(m.courseId, m.assignmentId) }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text("${m.studentName} · ${m.assignmentTitle}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${m.courseName} · ${m.status}", style = MaterialTheme.typography.labelSmall, color = palette.textMuted)
                                }
                                Text(
                                    if (m.earnedPoints != null) "${m.earnedPoints}/${m.possiblePoints?.toInt() ?: "-"}" else "Ungraded",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = palette.primary
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

// ============================================================================
// 3. PARENT / GUARDIAN DASHBOARD — Calm, Warm, Reassuring & Clear
// ============================================================================

@Composable
internal fun ParentRoleDashboardContent(
    displayName: String,
    dashboard: GuardianDashboardDto?,
    selectedChildId: String?,
    palette: RoleDashboardPalette,
    onSelectChild: (String) -> Unit,
    onOpenParentPortal: () -> Unit
) {
    val s = LocalAppStrings.current
    val firstName = firstNameOf(displayName, s.roleParent)
    val overview = dashboard?.selectedChildOverview

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // Calm mist-teal header matching the serene teacher aesthetic
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(Brush.linearGradient(palette.heroColors))
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 18.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    s.parentCorner,
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.80f),
                    fontWeight = FontWeight.Medium
                )
                Text(
                    "Hello, $firstName",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
                Text(
                    overview?.let { "Peace of mind on ${it.student.displayName}'s learning journey." }
                        ?: "Stay gently updated with your child's progress and school life.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.88f)
                )
            }
        }

        if (!dashboard?.linkedChildren.isNullOrEmpty()) {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                dashboard!!.linkedChildren.forEach { child ->
                    val selected = child.studentId == (overview?.student?.id ?: selectedChildId)
                    FilterChip(
                        selected = selected,
                        onClick = { onSelectChild(child.studentId) },
                        leadingIcon = {
                            ScholarisAvatar(
                                name = child.displayName,
                                modifier = Modifier.size(20.dp),
                                containerColor = if (selected) palette.primary else palette.primarySoft,
                                contentColor = if (selected) Color.White else palette.primary
                            )
                        },
                        label = { Text(child.displayName) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = palette.primarySoft,
                            selectedLabelColor = palette.primary
                        )
                    )
                }
            }
        }

        if (overview == null) {
            StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "No linked child reports yet",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.textPrimary
                    )
                    Text(
                        "Open the Parent Portal to request a link to your child's account for school approval.",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                    Button(
                        onClick = onOpenParentPortal,
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = palette.primary)
                    ) {
                        Text("Open Parent Portal")
                    }
                }
            }
            return
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            TintedKpiTile(
                label = "Completion",
                value = "${overview.academics.completionRatePercent.toInt()}%",
                subtitle = "${overview.academics.completedCount}/${overview.academics.totalAssignments} done",
                accent = palette.accent2,
                bg = palette.accent2Bg,
                border = palette.cardBorder,
                modifier = Modifier.weight(1f)
            )
            TintedKpiTile(
                label = "Missing",
                value = "${overview.academics.missingCount}",
                subtitle = "Items",
                accent = if (overview.academics.missingCount > 0) palette.accent4 else palette.accent2,
                bg = if (overview.academics.missingCount > 0) palette.accent4Bg else palette.accent2Bg,
                border = palette.cardBorder,
                modifier = Modifier.weight(1f)
            )
            TintedKpiTile(
                label = "Attendance",
                value = "${overview.attendance.attendanceRatePercent.toInt()}%",
                subtitle = "Avg ${overview.academics.averageScorePercent}%",
                accent = palette.accent1,
                bg = palette.accent1Bg,
                border = palette.cardBorder,
                modifier = Modifier.weight(1f)
            )
        }

        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                RoleSectionHeader(
                    title = "${overview.student.displayName}'s Assignments & To-Do",
                    palette = palette,
                    icon = Icons.AutoMirrored.Filled.Assignment,
                    trailing = {
                        TextButton(onClick = onOpenParentPortal, contentPadding = PaddingValues(horizontal = 8.dp)) {
                            Text("Full Report", color = palette.primary)
                        }
                    }
                )
                val combined = overview.academics.missingWork.map { it to true } +
                    overview.academics.upcomingAssignments.map { it to false }
                if (combined.isEmpty()) {
                    Text(
                        "No pending or missing assignments — everything looks steady.",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    combined.take(6).forEach { (item, isMissing) ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (isMissing) palette.accent4Bg.copy(alpha = 0.55f) else palette.softCardBg.copy(alpha = 0.55f))
                                .padding(horizontal = 12.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(item.title, style = MaterialTheme.typography.bodyMedium, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    "${item.courseName} · ${formatFriendlyDue(item.dueAt)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isMissing) palette.accent4 else palette.textMuted
                                )
                            }
                            Surface(
                                color = if (isMissing) palette.accent4Bg else palette.accent3Bg,
                                shape = CircleShape
                            ) {
                                Text(
                                    if (isMissing) "Missing" else "To-Do",
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isMissing) palette.accent4 else palette.accent3,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }
                    }
                }
            }
        }

        if (overview.exams.upcomingExams.isNotEmpty()) {
            StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RoleSectionHeader("Upcoming Exams", palette, Icons.Default.Event)
                    overview.exams.upcomingExams.take(4).forEach { ex ->
                        Text(
                            "${ex.title} (${ex.courseName}) · ${formatFriendlyDateTime(ex.startsAt)} · ${ex.durationMinutes} min",
                            style = MaterialTheme.typography.bodySmall,
                            color = palette.textMuted
                        )
                    }
                }
            }
        }

        if (overview.teacherFeedback.isNotEmpty()) {
            StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RoleSectionHeader("Teacher Notes & Feedback", palette, Icons.Default.ChatBubbleOutline)
                    overview.teacherFeedback.take(3).forEach { fb ->
                        Surface(color = palette.softCardBg.copy(alpha = 0.6f), shape = RoundedCornerShape(10.dp)) {
                            Text(
                                "${fb.authorName} · ${fb.assignmentTitle}: ${fb.message}",
                                style = MaterialTheme.typography.bodySmall,
                                color = palette.textPrimary,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

// ============================================================================
// 4. ADMIN DASHBOARD — Professional, Simple, Crisp + Efficient Search
// ============================================================================

@Composable
internal fun AdminRoleDashboardContent(
    admin: AdminDashboardDto,
    palette: RoleDashboardPalette,
    searchQuery: String,
    searchFilter: String,
    isSearching: Boolean,
    searchResult: AdminSearchResponseDto?,
    onSearchQueryChange: (String) -> Unit,
    onSearchFilterChange: (String) -> Unit,
    onClearSearch: () -> Unit,
    onOpenAdmin: () -> Unit,
    onOpenPermissions: () -> Unit
) {
    val s = LocalAppStrings.current
    val fin = admin.financialSummary
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Simple, crisp executive header
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(Brush.linearGradient(palette.heroColors))
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        s.administration,
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.72f),
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        s.institutionOverview,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = Color.White
                    )
                    Text(
                        "${admin.totalUsers} users · ${admin.activeCourses} active classes · ${fin.recordsCount} ledger entries",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.80f)
                    )
                }
                Surface(
                    color = Color.White.copy(alpha = 0.14f),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.clickable { onOpenAdmin() }
                ) {
                    Text(
                        "Console",
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        style = MaterialTheme.typography.labelMedium,
                        color = Color.White,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }

        // Efficient Admin Search (Students, Teachers, Parents, Classrooms, Financials)
        AdminEfficientSearchPanel(
            palette = palette,
            query = searchQuery,
            filter = searchFilter,
            isSearching = isSearching,
            result = searchResult,
            onQueryChange = onSearchQueryChange,
            onFilterChange = onSearchFilterChange,
            onClear = onClearSearch,
            onOpenAdmin = onOpenAdmin
        )

        // Clean, professional KPI grid
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TintedKpiTile("Students", "${admin.totalStudents}", "Enrolled", palette.accent1, palette.cardBg, palette.cardBorder, modifier = Modifier.weight(1f))
            TintedKpiTile("Teachers", "${admin.totalTeachers}", "${admin.pendingTeacherApprovals} pending", palette.accent2, palette.cardBg, palette.cardBorder, modifier = Modifier.weight(1f))
            TintedKpiTile("Parents", "${admin.totalParents}", "Linked", palette.accent1, palette.cardBg, palette.cardBorder, modifier = Modifier.weight(1f))
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TintedKpiTile("Classrooms", "${admin.activeCourses}", "${admin.totalCourses} total", palette.accent1, palette.cardBg, palette.cardBorder, modifier = Modifier.weight(1f))
            TintedKpiTile("Attendance", "${admin.attendanceOverview.attendanceRatePercent}%", "${admin.attendanceOverview.sessionsCount} sessions", palette.accent3, palette.cardBg, palette.cardBorder, modifier = Modifier.weight(1f))
            TintedKpiTile("Exam Avg", "${admin.examPerformance.averageScore}%", "${admin.examPerformance.totalExams} exams", palette.accent4, palette.cardBg, palette.cardBorder, modifier = Modifier.weight(1f))
        }

        // Financial Records Summary — crisp executive table-style cards
        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                RoleSectionHeader(
                    title = s.financialRecords,
                    palette = palette,
                    icon = Icons.Default.AccountBalanceWallet,
                    trailing = {
                        Surface(color = palette.softCardBg, shape = RoundedCornerShape(6.dp)) {
                            Text(
                                "${fin.recordsCount} records",
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.textMuted,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                )
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TintedKpiTile(s.collected, formatCurrency(fin.totalCollected), "Paid income", palette.accent3, palette.accent3Bg, palette.cardBorder, modifier = Modifier.weight(1f))
                    TintedKpiTile(s.pending, formatCurrency(fin.totalPending + fin.totalOverdue), "${formatCurrency(fin.totalOverdue)} ${s.overdue.lowercase()}", palette.accent4, palette.accent4Bg, palette.cardBorder, modifier = Modifier.weight(1f))
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TintedKpiTile(s.payrollExpenses, formatCurrency(fin.totalPayroll + fin.totalExpenses), "Outflow", palette.accent1, palette.softCardBg, palette.cardBorder, modifier = Modifier.weight(1f))
                    TintedKpiTile(s.netBalance, formatCurrency(fin.netBalance), "INR (₹)", palette.accent2, palette.accent2Bg, palette.cardBorder, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = onOpenAdmin,
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.primary)
                    ) { Text(s.adminConsole) }
                    OutlinedButton(
                        onClick = onOpenPermissions,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, palette.cardBorder)
                    ) { Text(s.permissions, color = palette.textPrimary) }
                }
            }
        }

        // Academic Operations & Recent Activity
        StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Academic Snapshot", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary)
                Text(
                    "Assignments: ${admin.assignmentCompletion.totalAssignments} · Completion: ${admin.assignmentCompletion.completionRatePercent}% · Missing: ${admin.assignmentCompletion.missingCount}",
                    style = MaterialTheme.typography.bodySmall,
                    color = palette.textMuted
                )
            }
        }

        if (admin.recentActivities.isNotEmpty()) {
            StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Recent Audit Activity", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary)
                    admin.recentActivities.take(5).forEachIndexed { idx, ev ->
                        Row(
                            Modifier.fillMaxWidth().padding(vertical = 3.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                ev.eventType.replace('_', ' '),
                                style = MaterialTheme.typography.bodySmall,
                                color = palette.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                ev.actorEmail ?: "System",
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.textMuted,
                                maxLines = 1
                            )
                        }
                        if (idx < admin.recentActivities.take(5).lastIndex) {
                            HorizontalDivider(color = palette.cardBorder.copy(alpha = 0.6f))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminEfficientSearchPanel(
    palette: RoleDashboardPalette,
    query: String,
    filter: String,
    isSearching: Boolean,
    result: AdminSearchResponseDto?,
    onQueryChange: (String) -> Unit,
    onFilterChange: (String) -> Unit,
    onClear: () -> Unit,
    onOpenAdmin: () -> Unit
) {
    StyledCard(palette = palette, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            val s = LocalAppStrings.current
            OutlinedTextField(
                value = query,
                onValueChange = onQueryChange,
                placeholder = { Text(s.searchAdminPlaceholder) },
                leadingIcon = { Icon(Icons.Default.Search, null, tint = palette.primary) },
                trailingIcon = {
                    if (query.isNotEmpty()) {
                        IconButton(onClick = onClear) {
                            Icon(Icons.Default.Close, "Clear search", tint = palette.textMuted)
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = palette.secondary,
                    unfocusedBorderColor = palette.cardBorder,
                    focusedContainerColor = palette.screenBg.copy(alpha = 0.5f),
                    unfocusedContainerColor = palette.screenBg.copy(alpha = 0.4f)
                ),
                modifier = Modifier.fillMaxWidth()
            )
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf(
                    "all" to "All",
                    "students" to "Students",
                    "teachers" to "Teachers",
                    "financials" to "Financials",
                    "classrooms" to "Classes",
                    "parents" to "Parents"
                ).forEach { (key, label) ->
                    val selected = filter == key
                    FilterChip(
                        selected = selected,
                        onClick = { onFilterChange(key) },
                        label = { Text(label, style = MaterialTheme.typography.labelSmall) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = palette.primary,
                            selectedLabelColor = Color.White
                        )
                    )
                }
            }

            if (query.trim().length >= 2 && result != null && !isSearching) {
                HorizontalDivider(color = palette.cardBorder)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(
                        "${result.totalMatches} record${if (result.totalMatches == 1) "" else "s"} found",
                        style = MaterialTheme.typography.labelSmall,
                        color = palette.textMuted,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        "${result.latencyMs}ms${if (result.cached) " · cached" else ""}",
                        style = MaterialTheme.typography.labelSmall,
                        color = palette.textMuted
                    )
                }

                if (result.totalMatches == 0) {
                    Text(
                        "No matching students, teachers, classes, or financial records.",
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.textMuted
                    )
                } else {
                    if (result.students.isNotEmpty()) {
                        Text("Students", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.students.take(5).forEach { u ->
                            AdminSearchUserRow(u, palette, onClick = onOpenAdmin)
                        }
                    }
                    if (result.teachers.isNotEmpty()) {
                        Text("Teachers", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.teachers.take(5).forEach { u ->
                            AdminSearchUserRow(u, palette, onClick = onOpenAdmin)
                        }
                    }
                    if (result.parents.isNotEmpty()) {
                        Text("Parents", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.parents.take(4).forEach { u ->
                            AdminSearchUserRow(u, palette, onClick = onOpenAdmin)
                        }
                    }
                    if (result.financials.isNotEmpty()) {
                        Text("Financial Records", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.financials.take(6).forEach { f ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(palette.softCardBg.copy(alpha = 0.7f))
                                    .clickable { onOpenAdmin() }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(f.title, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        "${f.recordType.replace('_', ' ')}${f.userName?.let { " · $it" }.orEmpty()}${f.referenceNumber?.let { " · #$it" }.orEmpty()}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = palette.textMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text(formatCurrency(f.amount, f.currency), style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = palette.textPrimary)
                                    Text(
                                        f.status,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = when (f.status) {
                                            "PAID" -> palette.accent3
                                            "OVERDUE" -> MaterialTheme.colorScheme.error
                                            else -> palette.accent4
                                        },
                                        fontWeight = FontWeight.Medium
                                    )
                                }
                            }
                        }
                    }
                    if (result.classrooms.isNotEmpty()) {
                        Text("Classrooms", style = MaterialTheme.typography.labelMedium, color = palette.primary, fontWeight = FontWeight.SemiBold)
                        result.classrooms.take(4).forEach { c ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(palette.accent2Bg.copy(alpha = 0.55f))
                                    .clickable { onOpenAdmin() }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(c.name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary)
                                    Text(
                                        listOfNotNull(c.subject, c.section, c.classCode?.let { "Code: $it" }).joinToString(" · "),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = palette.textMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Text(c.status, style = MaterialTheme.typography.labelSmall, color = palette.accent2)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminSearchUserRow(
    u: AdminSearchUserDto,
    palette: RoleDashboardPalette,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(palette.softCardBg.copy(alpha = 0.65f))
            .clickable { onClick() }
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        ScholarisAvatar(name = u.displayName, modifier = Modifier.size(30.dp), containerColor = palette.primarySoft, contentColor = palette.primary)
        Column(Modifier.weight(1f)) {
            Text(u.displayName, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = palette.textPrimary)
            Text(
                "${u.email}${if (u.classNames.isNotEmpty()) " · ${u.classNames.take(2).joinToString(", ")}" else ""}",
                style = MaterialTheme.typography.labelSmall,
                color = palette.textMuted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        Text(
            if (u.isActive) u.approvalStatus else "SUSPENDED",
            style = MaterialTheme.typography.labelSmall,
            color = if (u.isActive && u.approvalStatus == "APPROVED") palette.accent3 else palette.accent4,
            fontWeight = FontWeight.Medium
        )
    }
}
