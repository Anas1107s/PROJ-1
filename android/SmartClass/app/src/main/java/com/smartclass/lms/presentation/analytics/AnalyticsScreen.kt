package com.smartclass.lms.presentation.analytics

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.ClassAnalyticsDto
import com.smartclass.lms.data.api.dto.StudentAnalyticsDto
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class AnalyticsViewModel @Inject constructor(
    private val api: SmartClassApi
) : ViewModel() {
    val studentAnalytics = MutableStateFlow<StudentAnalyticsDto?>(null)
    val classAnalytics = MutableStateFlow<ClassAnalyticsDto?>(null)
    val isLoading = MutableStateFlow(true)

    fun loadStudent() {
        viewModelScope.launch {
            isLoading.value = true
            studentAnalytics.value = runCatching { api.getMyAnalytics() }.getOrNull()
            isLoading.value = false
        }
    }

    fun loadClass(courseId: String) {
        viewModelScope.launch {
            isLoading.value = true
            classAnalytics.value = runCatching { api.getClassAnalytics(courseId) }.getOrNull()
            isLoading.value = false
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AnalyticsScreen(
    courseId: String? = null,
    viewModel: AnalyticsViewModel,
    onBack: () -> Unit
) {
    LaunchedEffect(courseId) {
        if (courseId != null) viewModel.loadClass(courseId) else viewModel.loadStudent()
    }
    val student by viewModel.studentAnalytics.collectAsState()
    val classData by viewModel.classAnalytics.collectAsState()
    val loading by viewModel.isLoading.collectAsState()
    val ext = LocalScholarisColors.current

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 1.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                    Text(
                        text = if (courseId != null) "Class Analytics" else "Grades & Analytics",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }
    ) { padding ->
        if (loading) {
            Box(Modifier.padding(padding)) { LoadingView("Calculating analytics...") }
            return@Scaffold
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            student?.let { s ->
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScholarisStatCard(
                            label = "Completion",
                            value = "${s.assignmentCompletionRate.toInt()}%",
                            subtitle = "${s.completed}/${s.totalAssigned} done",
                            valueColor = ext.success,
                            modifier = Modifier.weight(1f)
                        )
                        ScholarisStatCard(
                            label = "Attendance",
                            value = "${s.attendanceRatePercent.toInt()}%",
                            subtitle = "Present rate",
                            valueColor = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.weight(1f)
                        )
                        ScholarisStatCard(
                            label = "Missing",
                            value = "${s.missing}",
                            subtitle = "Tasks",
                            valueColor = if (s.missing > 0) MaterialTheme.colorScheme.error else ext.success,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                item {
                    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Overall Coursework Progress", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                            LinearProgressIndicator(
                                progress = { (s.assignmentCompletionRate / 100.0).toFloat().coerceIn(0f, 1f) },
                                modifier = Modifier.fillMaxWidth().height(8.dp).clip(CircleShape)
                            )
                        }
                    }
                }
                if (s.subjectPerformance.isNotEmpty()) {
                    item { Text("Subject-wise Performance", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                    items(s.subjectPerformance) { subj ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(subj.courseName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                        Text("${subj.subject} · ${subj.completedCount}/${subj.totalCount} submitted", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    StatusChip(
                                        text = subj.averagePercent?.let { "${it}%" } ?: "Pending",
                                        isPositive = (subj.averagePercent ?: 0.0) >= 75.0,
                                        mono = true
                                    )
                                }
                                subj.averagePercent?.let { avg ->
                                    LinearProgressIndicator(
                                        progress = { (avg / 100.0).toFloat().coerceIn(0f, 1f) },
                                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape)
                                    )
                                }
                            }
                        }
                    }
                }
                if (s.examPerformance.isNotEmpty()) {
                    item { Text("Examination Results", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                    items(s.examPerformance) { ex ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(ex.title ?: "Exam", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                    Text("Status: ${ex.status}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                StatusChip(
                                    text = if (ex.resultsReleased && ex.score != null) "${ex.score} pts" else "Pending release",
                                    isPositive = ex.resultsReleased,
                                    mono = ex.resultsReleased
                                )
                            }
                        }
                    }
                }
                if (s.teacherFeedback.isNotEmpty()) {
                    item { Text("Teacher Feedback", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                    items(s.teacherFeedback) { fb ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("${fb.courseName} · ${fb.assignmentTitle}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                Text(fb.message, style = MaterialTheme.typography.bodyMedium)
                                Text("— ${fb.authorName}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
                if (s.gradeTrend.isNotEmpty()) {
                    item { Text("Recent Grade Trend", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                    items(s.gradeTrend) { pt ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(pt.title, style = MaterialTheme.typography.titleSmall)
                                    StatusChip("${pt.percentage}%", isPositive = pt.percentage >= 75.0, mono = true)
                                }
                                LinearProgressIndicator(
                                    progress = { (pt.percentage / 100.0).toFloat().coerceIn(0f, 1f) },
                                    modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape)
                                )
                            }
                        }
                    }
                }
            }

            classData?.let { c ->
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScholarisStatCard("Students", "${c.studentCount}", "Enrolled", MaterialTheme.colorScheme.primary, Modifier.weight(1f))
                        ScholarisStatCard("Classwork", "${c.publishedAssignments}", "Published", MaterialTheme.colorScheme.secondary, Modifier.weight(1f))
                        ScholarisStatCard("Missing", "${c.missingCount}", "Submissions", MaterialTheme.colorScheme.error, Modifier.weight(1f))
                    }
                }
                item {
                    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("Grade Distribution", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                            val maxCount = (c.gradeDistribution.values.maxOrNull() ?: 1).coerceAtLeast(1)
                            c.gradeDistribution.forEach { (bucket, count) ->
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("$bucket%", style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace))
                                        Text("$count student(s)", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    LinearProgressIndicator(
                                        progress = { (count.toFloat() / maxCount.toFloat()).coerceIn(0f, 1f) },
                                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
