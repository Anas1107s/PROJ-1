package com.smartclass.lms.presentation.common

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Inbox
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.smartclass.lms.presentation.theme.*
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import kotlin.math.abs

sealed class UiState<out T> {
    object Loading : UiState<Nothing>()
    data class Success<T>(val data: T) : UiState<T>()
    data class Error(val message: String) : UiState<Nothing>()
    data class Empty(val title: String, val subtitle: String = "") : UiState<Nothing>()
}

/**
 * Formats ISO-8601 server timestamps into human-friendly calendar labels
 * ("Today, 11:59 PM", "Tomorrow", "Dec 10, 11:59 PM") — never raw ISO strings.
 */
fun formatFriendlyDateTime(isoString: String?, fallback: String = "No due date"): String {
    if (isoString.isNullOrBlank()) return fallback
    val zdt = runCatching {
        Instant.parse(isoString).atZone(ZoneId.systemDefault())
    }.getOrElse {
        runCatching {
            LocalDateTime.parse(isoString.take(19)).atZone(ZoneId.systemDefault())
        }.getOrNull()
    } ?: return isoString.take(10)

    val date = zdt.toLocalDate()
    val today = LocalDate.now()
    val timeStr = zdt.format(DateTimeFormatter.ofPattern("h:mm a"))
    return when {
        date == today -> "Today, $timeStr"
        date == today.plusDays(1) -> "Tomorrow, $timeStr"
        date == today.minusDays(1) -> "Yesterday, $timeStr"
        date.year == today.year -> "${zdt.format(DateTimeFormatter.ofPattern("MMM d"))}, $timeStr"
        else -> zdt.format(DateTimeFormatter.ofPattern("MMM d, yyyy"))
    }
}

fun formatFriendlyDue(isoString: String?): String {
    if (isoString.isNullOrBlank()) return "No due date"
    val zdt = runCatching {
        Instant.parse(isoString).atZone(ZoneId.systemDefault())
    }.getOrNull() ?: return "Due ${isoString.take(10)}"
    val date = zdt.toLocalDate()
    val today = LocalDate.now()
    val days = ChronoUnit.DAYS.between(today, date)
    val timeStr = zdt.format(DateTimeFormatter.ofPattern("h:mm a"))
    return when (days) {
        0L -> "Due Today, $timeStr"
        1L -> "Due Tomorrow, $timeStr"
        -1L -> "Due Yesterday"
        in 2L..6L -> "Due ${date.format(DateTimeFormatter.ofPattern("EEE"))}, $timeStr"
        else -> "Due ${zdt.format(DateTimeFormatter.ofPattern("MMM d"))}"
    }
}

/**
 * Google Classroom style course theme palette: deterministic color + bespoke artwork motif.
 */
data class CourseVisualTheme(
    val primary: Color,
    val darkAccent: Color,
    val lightAccent: Color,
    val motifIndex: Int
)

fun classroomCourseTheme(courseId: String, subject: String? = null, fallbackIndex: Int = 0): CourseVisualTheme {
    val palettes = listOf(
        CourseVisualTheme(ClassroomBlueTheme, Color(0xFF124EA3), Color(0xFF8AB4F8), 0),
        CourseVisualTheme(ClassroomGreen, Color(0xFF0A4D22), Color(0xFF81C995), 1),
        CourseVisualTheme(ClassroomTealTheme, Color(0xFF004F55), Color(0xFF80CBC4), 2),
        CourseVisualTheme(ClassroomPurpleTheme, Color(0xFF4F1387), Color(0xFFC58AF9), 3),
        CourseVisualTheme(ClassroomPinkTheme, Color(0xFF80034E), Color(0xFFF48FB1), 4),
        CourseVisualTheme(ClassroomOrangeTheme, Color(0xFFA85200), Color(0xFFFDD663), 5),
        CourseVisualTheme(ClassroomSlateTheme, Color(0xFF263238), Color(0xFF90A4AE), 6),
        CourseVisualTheme(ClassroomCyanTheme, Color(0xFF0A6673), Color(0xFF80DEEA), 7)
    )
    val seed = "${courseId}_${subject.orEmpty()}"
    val idx = if (courseId.isNotBlank()) abs(seed.hashCode()) % palettes.size else fallbackIndex % palettes.size
    return palettes[idx]
}

/**
 * Multi-layered vector academic illustrations for Google Classroom style banners.
 */
@Composable
fun CourseBannerArtwork(
    theme: CourseVisualTheme,
    modifier: Modifier = Modifier
) {
    Canvas(
        modifier = modifier.background(
            Brush.linearGradient(
                colors = listOf(theme.primary, theme.darkAccent),
                start = Offset(0f, 0f),
                end = Offset(1100f, 450f)
            )
        )
    ) {
        val w = size.width
        val h = size.height

        // Sweeping layered wave backdrop
        val waveBack = Path().apply {
            moveTo(w * 0.42f, h)
            cubicTo(w * 0.54f, h * 0.45f, w * 0.70f, h * 0.55f, w * 0.85f, 0f)
            lineTo(w, 0f)
            lineTo(w, h)
            close()
        }
        drawPath(waveBack, color = Color.White.copy(alpha = 0.08f))

        val waveFront = Path().apply {
            moveTo(w * 0.58f, h)
            cubicTo(w * 0.68f, h * 0.65f, w * 0.84f, h * 0.60f, w, h * 0.15f)
            lineTo(w, h)
            close()
        }
        drawPath(waveFront, color = theme.lightAccent.copy(alpha = 0.16f))

        // Ambient bokeh circle
        drawCircle(
            color = theme.lightAccent.copy(alpha = 0.22f),
            radius = h * 0.52f,
            center = Offset(w * 0.90f, h * 0.22f)
        )

        // Detailed Google Classroom style motif illustration in right third
        when (theme.motifIndex % 7) {
            0 -> {
                // Laptop + tablet coding workspace motif (like Classroom tech banner)
                // Tilted laptop screen
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.20f),
                    topLeft = Offset(w * 0.68f, h * 0.14f),
                    size = Size(h * 0.56f, h * 0.36f),
                    cornerRadius = CornerRadius(6.dp.toPx())
                )
                drawRoundRect(
                    color = Color(0xFF0F172A).copy(alpha = 0.32f),
                    topLeft = Offset(w * 0.695f, h * 0.18f),
                    size = Size(h * 0.50f, h * 0.28f),
                    cornerRadius = CornerRadius(3.dp.toPx())
                )
                // Code / lesson lines on screen
                drawLine(Color(0xFF8AB4F8).copy(alpha = 0.78f), Offset(w * 0.715f, h * 0.25f), Offset(w * 0.80f, h * 0.25f), 2.2.dp.toPx(), StrokeCap.Round)
                drawLine(Color.White.copy(alpha = 0.55f), Offset(w * 0.715f, h * 0.33f), Offset(w * 0.83f, h * 0.33f), 2.2.dp.toPx(), StrokeCap.Round)
                drawLine(Color(0xFF81C995).copy(alpha = 0.70f), Offset(w * 0.715f, h * 0.40f), Offset(w * 0.78f, h * 0.40f), 2.2.dp.toPx(), StrokeCap.Round)
                // Side mobile / tablet card
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.26f),
                    topLeft = Offset(w * 0.86f, h * 0.44f),
                    size = Size(h * 0.24f, h * 0.38f),
                    cornerRadius = CornerRadius(5.dp.toPx())
                )
                drawCircle(Color(0xFF8AB4F8).copy(alpha = 0.55f), radius = 3.5.dp.toPx(), center = Offset(w * 0.86f + h * 0.12f, h * 0.72f))
            }
            1 -> {
                // Award medals + diploma scroll ribbon (matching Classroom achievement banner)
                val gold = Color(0xFFFDD663)
                val c1 = Offset(w * 0.78f, h * 0.34f)
                drawCircle(color = gold.copy(alpha = 0.32f), radius = h * 0.18f, center = c1)
                drawCircle(color = gold.copy(alpha = 0.75f), radius = h * 0.12f, center = c1, style = Stroke(2.2.dp.toPx()))
                val c2 = Offset(w * 0.88f, h * 0.60f)
                drawPath(
                    Path().apply {
                        moveTo(c2.x - h * 0.08f, c2.y + h * 0.06f)
                        lineTo(c2.x - h * 0.18f, c2.y + h * 0.30f)
                        lineTo(c2.x - h * 0.02f, c2.y + h * 0.18f)
                        close()
                    },
                    color = Color.White.copy(alpha = 0.30f)
                )
                drawCircle(color = gold.copy(alpha = 0.82f), radius = h * 0.17f, center = c2)
                drawCircle(color = Color.White.copy(alpha = 0.55f), radius = h * 0.10f, center = c2, style = Stroke(1.8.dp.toPx()))
                // Scroll tube top right
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.24f),
                    topLeft = Offset(w * 0.86f, h * 0.10f),
                    size = Size(h * 0.34f, h * 0.16f),
                    cornerRadius = CornerRadius(8.dp.toPx())
                )
            }
            2 -> {
                // Open book + lab/notebook pencil illustration
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.20f),
                    topLeft = Offset(w * 0.71f, h * 0.20f),
                    size = Size(h * 0.32f, h * 0.50f),
                    cornerRadius = CornerRadius(6.dp.toPx())
                )
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.28f),
                    topLeft = Offset(w * 0.71f + h * 0.34f, h * 0.20f),
                    size = Size(h * 0.32f, h * 0.50f),
                    cornerRadius = CornerRadius(6.dp.toPx())
                )
                drawLine(Color.White.copy(alpha = 0.50f), Offset(w * 0.74f, h * 0.34f), Offset(w * 0.71f + h * 0.26f, h * 0.34f), 2.4.dp.toPx(), StrokeCap.Round)
                drawLine(Color.White.copy(alpha = 0.42f), Offset(w * 0.74f, h * 0.46f), Offset(w * 0.71f + h * 0.22f, h * 0.46f), 2.4.dp.toPx(), StrokeCap.Round)
                drawRoundRect(
                    color = Color(0xFFFBBC04).copy(alpha = 0.75f),
                    topLeft = Offset(w * 0.73f + h * 0.42f, h * 0.30f),
                    size = Size(h * 0.18f, h * 0.08f),
                    cornerRadius = CornerRadius(3.dp.toPx())
                )
            }
            3 -> {
                // STEM atom + orbital nodes
                val c = Offset(w * 0.83f, h * 0.48f)
                drawCircle(color = Color.White.copy(alpha = 0.24f), radius = h * 0.35f, center = c, style = Stroke(2.2.dp.toPx()))
                drawCircle(color = Color.White.copy(alpha = 0.34f), radius = h * 0.19f, center = c, style = Stroke(2.2.dp.toPx()))
                drawCircle(color = Color.White.copy(alpha = 0.78f), radius = 6.dp.toPx(), center = c)
                drawCircle(color = Color(0xFFFBBC04).copy(alpha = 0.85f), radius = 4.5.dp.toPx(), center = Offset(c.x + h * 0.24f, c.y - h * 0.24f))
                drawCircle(color = Color(0xFF8AB4F8).copy(alpha = 0.80f), radius = 4.dp.toPx(), center = Offset(c.x - h * 0.26f, c.y + h * 0.20f))
            }
            4 -> {
                // Architectural drafting triangle + compass circle
                val tri = Path().apply {
                    moveTo(w * 0.84f, h * 0.14f)
                    lineTo(w * 0.94f, h * 0.74f)
                    lineTo(w * 0.73f, h * 0.74f)
                    close()
                }
                drawPath(tri, color = Color.White.copy(alpha = 0.22f))
                drawCircle(
                    color = Color.White.copy(alpha = 0.44f),
                    radius = h * 0.15f,
                    center = Offset(w * 0.84f, h * 0.54f),
                    style = Stroke(2.2.dp.toPx())
                )
                drawCircle(color = Color(0xFFFBBC04).copy(alpha = 0.72f), radius = 3.5.dp.toPx(), center = Offset(w * 0.84f, h * 0.14f))
            }
            5 -> {
                // Humanities globe + graduation cap diamond
                val c = Offset(w * 0.85f, h * 0.52f)
                val r = h * 0.30f
                drawCircle(color = Color.White.copy(alpha = 0.24f), radius = r, center = c, style = Stroke(2.2.dp.toPx()))
                drawLine(color = Color.White.copy(alpha = 0.26f), start = Offset(c.x - r, c.y), end = Offset(c.x + r, c.y), strokeWidth = 2.dp.toPx())
                drawLine(color = Color.White.copy(alpha = 0.26f), start = Offset(c.x, c.y - r), end = Offset(c.x, c.y + r), strokeWidth = 2.dp.toPx())
                val cap = Path().apply {
                    moveTo(w * 0.72f, h * 0.28f)
                    lineTo(w * 0.81f, h * 0.18f)
                    lineTo(w * 0.90f, h * 0.28f)
                    lineTo(w * 0.81f, h * 0.38f)
                    close()
                }
                drawPath(cap, color = Color.White.copy(alpha = 0.36f))
            }
            else -> {
                // Books shelf + award rosette + gold trophy (like Classroom trophy shelf banner)
                val gold = Color(0xFFFDD663)
                val shelfY = h * 0.86f
                drawLine(Color(0xFF8AB4F8).copy(alpha = 0.72f), Offset(0f, shelfY), Offset(w, shelfY), 5.dp.toPx())
                val spineXs = listOf(0.50f, 0.56f, 0.62f, 0.68f, 0.73f)
                spineXs.forEachIndexed { i, sx ->
                    val bh = h * (0.40f + (i % 3) * 0.08f)
                    drawRect(
                        color = Color(0xFF8AB4F8).copy(alpha = 0.26f),
                        topLeft = Offset(w * sx, shelfY - bh),
                        size = Size(w * 0.045f, bh),
                        style = Stroke(1.6.dp.toPx())
                    )
                }
                // Blue rosette badge
                val ros = Offset(w * 0.75f, h * 0.36f)
                drawCircle(color = Color(0xFF4285F4).copy(alpha = 0.75f), radius = h * 0.16f, center = ros)
                drawCircle(color = gold.copy(alpha = 0.90f), radius = h * 0.07f, center = ros)
                // Gold trophy cup on right
                drawRoundRect(
                    color = gold.copy(alpha = 0.86f),
                    topLeft = Offset(w * 0.84f, h * 0.26f),
                    size = Size(h * 0.32f, h * 0.36f),
                    cornerRadius = CornerRadius(6.dp.toPx())
                )
                drawRoundRect(
                    color = gold.copy(alpha = 0.80f),
                    topLeft = Offset(w * 0.84f + h * 0.08f, h * 0.62f),
                    size = Size(h * 0.16f, h * 0.20f),
                    cornerRadius = CornerRadius(3.dp.toPx())
                )
            }
        }

        // Bottom subtle readability gradient scrim
        drawRect(
            brush = Brush.verticalGradient(
                colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.24f)),
                startY = h * 0.45f,
                endY = h
            )
        )
    }
}

/**
 * Draws Google's iconic 4-color ring / "G" badge cleanly without external PNG dependencies.
 */
@Composable
fun GoogleGIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val strokeWidth = size.minDimension * 0.20f
        val inset = strokeWidth / 2f
        val arcSize = Size(size.width - strokeWidth, size.height - strokeWidth)
        val topLeft = Offset(inset, inset)

        drawArc(Color(0xFF4285F4), startAngle = -10f, sweepAngle = 65f, useCenter = false, topLeft = topLeft, size = arcSize, style = Stroke(strokeWidth, cap = StrokeCap.Butt))
        drawArc(Color(0xFF34A853), startAngle = 55f, sweepAngle = 95f, useCenter = false, topLeft = topLeft, size = arcSize, style = Stroke(strokeWidth, cap = StrokeCap.Butt))
        drawArc(Color(0xFFFBBC05), startAngle = 150f, sweepAngle = 60f, useCenter = false, topLeft = topLeft, size = arcSize, style = Stroke(strokeWidth, cap = StrokeCap.Butt))
        drawArc(Color(0xFFEA4335), startAngle = 210f, sweepAngle = 105f, useCenter = false, topLeft = topLeft, size = arcSize, style = Stroke(strokeWidth, cap = StrokeCap.Butt))

        drawLine(
            color = Color(0xFF4285F4),
            start = Offset(size.width * 0.52f, size.height * 0.50f),
            end = Offset(size.width * 0.90f, size.height * 0.50f),
            strokeWidth = strokeWidth
        )
    }
}

/**
 * Elevated Material 3 Card with soft drop shadow on #F0F4F9 background (no harsh wireframe outline).
 */
@Composable
fun ScholarisCard(
    modifier: Modifier = Modifier,
    containerColor: Color = LocalScholarisColors.current.cardSurface,
    borderColor: Color? = null,
    elevation: Dp = 1.dp,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val clickableMod = if (onClick != null) modifier.clickable(onClick = onClick) else modifier
    val ext = LocalScholarisColors.current
    val resolvedBorder = borderColor ?: if (ext.isDark) MaterialTheme.colorScheme.outlineVariant else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f)
    Surface(
        modifier = clickableMod,
        shape = RoundedCornerShape(16.dp),
        color = containerColor,
        border = if (resolvedBorder != Color.Transparent) BorderStroke(1.dp, resolvedBorder) else null,
        shadowElevation = if (ext.isDark) 0.dp else elevation,
        tonalElevation = 0.dp
    ) {
        Column(content = content)
    }
}

@Composable
fun ScholarisStatCard(
    label: String,
    value: String,
    subtitle: String,
    valueColor: Color = MaterialTheme.colorScheme.primary,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null
) {
    ScholarisCard(
        modifier = modifier,
        onClick = onClick
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = value,
                style = MaterialTheme.typography.headlineSmall.copy(fontFeatureSettings = "tnum"),
                color = valueColor,
                maxLines = 1
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun ScholarisAvatar(
    name: String,
    modifier: Modifier = Modifier,
    containerColor: Color = MaterialTheme.colorScheme.primary,
    contentColor: Color = MaterialTheme.colorScheme.onPrimary,
    showGoogleRing: Boolean = false
) {
    val initials = name
        .trim()
        .split(Regex("\\s+"))
        .filter { it.isNotBlank() }
        .take(2)
        .joinToString("") { it.first().uppercaseChar().toString() }
        .ifBlank { "SC" }
    Box(
        modifier = modifier,
        contentAlignment = Alignment.Center
    ) {
        if (showGoogleRing) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val sw = 2.2.dp.toPx()
                val arcSize = Size(size.width - sw, size.height - sw)
                val tl = Offset(sw / 2f, sw / 2f)
                drawArc(Color(0xFFEA4335), -90f, 90f, false, tl, arcSize, style = Stroke(sw))
                drawArc(Color(0xFF4285F4), 0f, 90f, false, tl, arcSize, style = Stroke(sw))
                drawArc(Color(0xFF34A853), 90f, 90f, false, tl, arcSize, style = Stroke(sw))
                drawArc(Color(0xFFFBBC05), 180f, 90f, false, tl, arcSize, style = Stroke(sw))
            }
        }
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(if (showGoogleRing) 3.5.dp else 0.dp)
                .clip(CircleShape)
                .background(containerColor),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = initials,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Medium,
                color = contentColor
            )
        }
    }
}

@Composable
fun ShimmerClassCardList(count: Int = 3) {
    val transition = rememberInfiniteTransition(label = "class_shimmer")
    val shift by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1000f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1200, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "shimmer_x"
    )
    val base = MaterialTheme.colorScheme.surfaceContainerHigh
    val highlight = MaterialTheme.colorScheme.surfaceContainerLowest
    val brush = Brush.linearGradient(
        colors = listOf(base, highlight, base),
        start = Offset(shift - 400f, 0f),
        end = Offset(shift, 300f)
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        repeat(count) {
            ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(106.dp)
                        .background(brush)
                        .padding(16.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.55f)
                                .height(20.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(Color.White.copy(alpha = 0.25f))
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.30f)
                                .height(14.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(Color.White.copy(alpha = 0.20f))
                        )
                    }
                }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(0.45f)
                            .height(12.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(brush)
                    )
                }
            }
        }
    }
}

/**
 * Custom Canvas vector illustration for empty Stream (Images 5: books + microphone + speech bubble).
 */
@Composable
fun StreamEmptyIllustration(modifier: Modifier = Modifier.size(132.dp)) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val blue = MaterialTheme.colorScheme.secondary
    val card = MaterialTheme.colorScheme.surfaceContainerHigh
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height

        // Speech bubble circle
        drawCircle(
            color = card,
            radius = w * 0.25f,
            center = Offset(w * 0.42f, h * 0.34f)
        )
        // Speech bubble lines
        for (i in 0..2) {
            drawLine(
                color = muted.copy(alpha = 0.55f),
                start = Offset(w * 0.30f, h * (0.27f + i * 0.08f)),
                end = Offset(w * (0.54f - i * 0.05f), h * (0.27f + i * 0.08f)),
                strokeWidth = 2.5.dp.toPx(),
                cap = StrokeCap.Round
            )
        }
        // Stacked books
        drawRoundRect(
            color = card,
            topLeft = Offset(w * 0.20f, h * 0.62f),
            size = Size(w * 0.36f, h * 0.11f),
            cornerRadius = CornerRadius(4.dp.toPx())
        )
        drawRoundRect(
            color = muted.copy(alpha = 0.30f),
            topLeft = Offset(w * 0.16f, h * 0.74f),
            size = Size(w * 0.42f, h * 0.11f),
            cornerRadius = CornerRadius(4.dp.toPx())
        )
        // Microphone stand & head
        drawRoundRect(
            color = muted.copy(alpha = 0.55f),
            topLeft = Offset(w * 0.66f, h * 0.44f),
            size = Size(w * 0.16f, h * 0.24f),
            cornerRadius = CornerRadius(12.dp.toPx())
        )
        drawArc(
            color = blue.copy(alpha = 0.75f),
            startAngle = 0f,
            sweepAngle = 180f,
            useCenter = false,
            topLeft = Offset(w * 0.62f, h * 0.52f),
            size = Size(w * 0.24f, h * 0.22f),
            style = Stroke(3.dp.toPx(), cap = StrokeCap.Round)
        )
        drawLine(
            color = blue.copy(alpha = 0.75f),
            start = Offset(w * 0.74f, h * 0.74f),
            end = Offset(w * 0.74f, h * 0.85f),
            strokeWidth = 3.dp.toPx(),
            cap = StrokeCap.Round
        )
        drawLine(
            color = blue.copy(alpha = 0.75f),
            start = Offset(w * 0.65f, h * 0.85f),
            end = Offset(w * 0.83f, h * 0.85f),
            strokeWidth = 3.dp.toPx(),
            cap = StrokeCap.Round
        )
    }
}

/**
 * Custom Canvas vector illustration for empty Classwork (Image 7: books + laptop + floating worksheet).
 */
@Composable
fun ClassworkEmptyIllustration(modifier: Modifier = Modifier.size(132.dp)) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val blue = MaterialTheme.colorScheme.secondary
    val card = MaterialTheme.colorScheme.surfaceContainerHigh
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height

        // Books stack on left
        drawRoundRect(
            color = muted.copy(alpha = 0.35f),
            topLeft = Offset(w * 0.16f, h * 0.72f),
            size = Size(w * 0.34f, h * 0.10f),
            cornerRadius = CornerRadius(4.dp.toPx())
        )
        drawRoundRect(
            color = card,
            topLeft = Offset(w * 0.19f, h * 0.61f),
            size = Size(w * 0.31f, h * 0.10f),
            cornerRadius = CornerRadius(4.dp.toPx())
        )
        // Open laptop screen
        drawRoundRect(
            color = muted.copy(alpha = 0.6f),
            topLeft = Offset(w * 0.20f, h * 0.40f),
            size = Size(w * 0.28f, h * 0.20f),
            cornerRadius = CornerRadius(5.dp.toPx())
        )
        // Floating assignment sheet on right
        drawRoundRect(
            color = blue.copy(alpha = 0.75f),
            topLeft = Offset(w * 0.56f, h * 0.26f),
            size = Size(w * 0.28f, h * 0.36f),
            cornerRadius = CornerRadius(8.dp.toPx())
        )
        for (i in 0..2) {
            drawLine(
                color = Color.White.copy(alpha = 0.8f),
                start = Offset(w * 0.61f, h * (0.36f + i * 0.08f)),
                end = Offset(w * (0.79f - i * 0.04f), h * (0.36f + i * 0.08f)),
                strokeWidth = 2.5.dp.toPx(),
                cap = StrokeCap.Round
            )
        }
        // Subtle checkmark accent circle
        drawCircle(
            color = Color(0xFF0F9D58),
            radius = 11.dp.toPx(),
            center = Offset(w * 0.80f, h * 0.60f)
        )
    }
}

/**
 * Custom Canvas vector illustration for empty People/Students (Image 8: student ID badge + plus circle).
 */
@Composable
fun PeopleEmptyIllustration(modifier: Modifier = Modifier.size(132.dp)) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val blue = MaterialTheme.colorScheme.secondary
    val card = MaterialTheme.colorScheme.surfaceContainerHigh
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height

        // ID Card body
        drawRoundRect(
            color = card,
            topLeft = Offset(w * 0.18f, h * 0.36f),
            size = Size(w * 0.64f, h * 0.42f),
            cornerRadius = CornerRadius(10.dp.toPx())
        )
        // Photo square
        drawRoundRect(
            color = muted.copy(alpha = 0.25f),
            topLeft = Offset(w * 0.56f, h * 0.44f),
            size = Size(w * 0.18f, h * 0.20f),
            cornerRadius = CornerRadius(6.dp.toPx())
        )
        // Avatar head inside ID photo
        drawCircle(
            color = muted.copy(alpha = 0.65f),
            radius = 6.dp.toPx(),
            center = Offset(w * 0.65f, h * 0.53f)
        )
        // Text lines on card left
        drawLine(
            color = muted.copy(alpha = 0.55f),
            start = Offset(w * 0.25f, h * 0.48f),
            end = Offset(w * 0.48f, h * 0.48f),
            strokeWidth = 3.dp.toPx(),
            cap = StrokeCap.Round
        )
        drawLine(
            color = muted.copy(alpha = 0.35f),
            start = Offset(w * 0.25f, h * 0.57f),
            end = Offset(w * 0.43f, h * 0.57f),
            strokeWidth = 2.5.dp.toPx(),
            cap = StrokeCap.Round
        )
        // Plus badge overlapping top-left corner
        val badgeCenter = Offset(w * 0.22f, h * 0.34f)
        drawCircle(color = blue, radius = 15.dp.toPx(), center = badgeCenter)
        drawLine(
            color = Color.White,
            start = Offset(badgeCenter.x - 6.dp.toPx(), badgeCenter.y),
            end = Offset(badgeCenter.x + 6.dp.toPx(), badgeCenter.y),
            strokeWidth = 2.5.dp.toPx(),
            cap = StrokeCap.Round
        )
        drawLine(
            color = Color.White,
            start = Offset(badgeCenter.x, badgeCenter.y - 6.dp.toPx()),
            end = Offset(badgeCenter.x, badgeCenter.y + 6.dp.toPx()),
            strokeWidth = 2.5.dp.toPx(),
            cap = StrokeCap.Round
        )
    }
}

@Composable
fun LoadingView(message: String = "Loading...") {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .semantics { contentDescription = message },
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            CircularProgressIndicator(strokeWidth = 3.dp)
            Spacer(modifier = Modifier.height(14.dp))
            Text(
                message,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
fun EmptyStateView(
    title: String,
    subtitle: String = "",
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        ScholarisCard(
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(28.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier
                        .size(60.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.Inbox,
                        contentDescription = null,
                        modifier = Modifier.size(30.dp),
                        tint = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                }
                Spacer(Modifier.height(14.dp))
                Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
                if (subtitle.isNotBlank()) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                }
                if (actionLabel != null && onAction != null) {
                    Spacer(Modifier.height(16.dp))
                    Button(
                        onClick = onAction,
                        shape = CircleShape
                    ) { Text(actionLabel) }
                }
            }
        }
    }
}

@Composable
fun ErrorStateView(message: String, onRetry: (() -> Unit)? = null) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        ScholarisCard(
            modifier = Modifier.fillMaxWidth(),
            containerColor = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.45f),
            borderColor = MaterialTheme.colorScheme.error.copy(alpha = 0.30f),
            elevation = 0.dp
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(
                    imageVector = Icons.Default.ErrorOutline,
                    contentDescription = "Error",
                    modifier = Modifier.size(48.dp),
                    tint = MaterialTheme.colorScheme.error
                )
                Spacer(Modifier.height(12.dp))
                Text(message, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
                if (onRetry != null) {
                    Spacer(Modifier.height(16.dp))
                    OutlinedButton(onClick = onRetry, shape = CircleShape) { Text("Try again") }
                }
            }
        }
    }
}

@Composable
fun OfflineSyncBanner(isOffline: Boolean, pendingSyncCount: Int, onTriggerSync: () -> Unit) {
    if (!isOffline && pendingSyncCount == 0) return
    val ext = LocalScholarisColors.current
    Surface(
        color = if (isOffline) ext.warningContainer else MaterialTheme.colorScheme.secondaryContainer,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                Icon(
                    imageVector = if (isOffline) Icons.Default.CloudOff else Icons.Default.Sync,
                    contentDescription = "Sync status",
                    tint = if (isOffline) ext.onWarningContainer else MaterialTheme.colorScheme.onSecondaryContainer
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = when {
                        isOffline && pendingSyncCount > 0 -> "Offline mode · $pendingSyncCount draft(s) queued"
                        isOffline -> "Offline mode · Showing cached content"
                        else -> "Syncing $pendingSyncCount queued item(s)..."
                    },
                    style = MaterialTheme.typography.labelMedium,
                    color = if (isOffline) ext.onWarningContainer else MaterialTheme.colorScheme.onSecondaryContainer
                )
            }
            if (!isOffline && pendingSyncCount > 0) {
                TextButton(onClick = onTriggerSync) { Text("Sync now") }
            }
        }
    }
}

@Composable
fun StatusChip(
    text: String,
    isPositive: Boolean = false,
    isWarning: Boolean = false,
    isError: Boolean = false,
    mono: Boolean = false
) {
    val ext = LocalScholarisColors.current
    val (container, content) = when {
        isError -> MaterialTheme.colorScheme.errorContainer to MaterialTheme.colorScheme.onErrorContainer
        isPositive -> ext.successContainer to ext.onSuccessContainer
        isWarning -> ext.warningContainer to ext.onWarningContainer
        else -> MaterialTheme.colorScheme.secondaryContainer to MaterialTheme.colorScheme.onSecondaryContainer
    }
    Surface(
        color = container,
        shape = CircleShape,
        border = if (ext.isDark) BorderStroke(0.75.dp, content.copy(alpha = 0.25f)) else null
    ) {
        Text(
            text = text,
            color = content,
            style = MaterialTheme.typography.labelSmall.copy(
                fontFamily = if (mono) FontFamily.Monospace else MaterialTheme.typography.labelSmall.fontFamily,
                fontFeatureSettings = if (mono) "tnum" else null
            ),
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
        )
    }
}
