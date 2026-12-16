package com.smartclass.lms.presentation.calendar

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.AssignmentDto
import com.smartclass.lms.data.api.dto.CalendarEventDto
import com.smartclass.lms.data.api.dto.SubmissionQueueItemDto
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.AdaptiveContentBox
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale
import javax.inject.Inject

@HiltViewModel
class CalendarTodoViewModel @Inject constructor(
    private val api: SmartClassApi
) : ViewModel() {
    val events = MutableStateFlow<List<CalendarEventDto>>(emptyList())
    val upcoming = MutableStateFlow<List<AssignmentDto>>(emptyList())
    val missing = MutableStateFlow<List<AssignmentDto>>(emptyList())
    val done = MutableStateFlow<List<AssignmentDto>>(emptyList())
    val toReview = MutableStateFlow<List<SubmissionQueueItemDto>>(emptyList())
    val teacherDeadlines = MutableStateFlow<List<AssignmentDto>>(emptyList())
    val isLoading = MutableStateFlow(true)

    fun load() {
        viewModelScope.launch {
            isLoading.value = true
            events.value = runCatching { api.getCalendarEvents() }.getOrDefault(emptyList())
            val studentDash = runCatching { api.getStudentDashboard() }.getOrNull()
            val teacherDash = runCatching { api.getTeacherDashboard() }.getOrNull()
            upcoming.value = studentDash?.upcomingAssignments.orEmpty()
            missing.value = studentDash?.missingAssignments.orEmpty()
            // Collect turned-in / returned / graded work across student classes for the "Done" tab
            val doneList = mutableListOf<AssignmentDto>()
            val classes = studentDash?.classes.orEmpty()
            for (c in classes.take(10)) {
                val work = runCatching { api.listClasswork(c.id) }.getOrDefault(emptyList())
                doneList.addAll(
                    work.filter {
                        it.mySubmissionStatus in setOf("SUBMITTED", "TO_REVIEW", "RESUBMITTED", "GRADED", "RETURNED")
                    }
                )
            }
            done.value = doneList.distinctBy { it.id }
            toReview.value = teacherDash?.submissionsToGrade.orEmpty()
            teacherDeadlines.value = teacherDash?.upcomingDeadlines.orEmpty()
            isLoading.value = false
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CalendarScreen(
    viewModel: CalendarTodoViewModel,
    onOpenAssignment: (String, String) -> Unit,
    onBack: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.load() }
    val events by viewModel.events.collectAsState()
    val loading by viewModel.isLoading.collectAsState()

    val today = remember { LocalDate.now() }
    val weekDays = remember(today) { (0..6).map { today.plusDays(it.toLong()) } }
    var selectedDate by remember { mutableStateOf<LocalDate?>(null) }
    var typeFilter by remember { mutableStateOf("ALL") }

    val filteredEvents = remember(events, selectedDate, typeFilter) {
        events.filter { ev ->
            val matchesDate = selectedDate == null || (ev.startsAt?.startsWith(selectedDate.toString()) == true)
            val matchesType = typeFilter == "ALL" || ev.eventType.equals(typeFilter, ignoreCase = true)
            matchesDate && matchesType
        }
    }

    val grouped = remember(filteredEvents) {
        filteredEvents.groupBy { ev -> ev.startsAt?.take(10) ?: "Unscheduled" }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Surface(
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                        }
                        Column {
                            Text(
                                "${today.month.getDisplayName(TextStyle.FULL, Locale.getDefault())} ${today.year}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                "Calendar",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                    if (selectedDate != null) {
                        TextButton(onClick = { selectedDate = null }) { Text("All days") }
                    }
                }
            }
        }
    ) { padding ->
        if (loading) {
            Box(Modifier.padding(padding)) { LoadingView("Loading schedule...") }
            return@Scaffold
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            item {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 8.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceEvenly
                    ) {
                        weekDays.forEach { day ->
                            val isSelected = selectedDate == day
                            val hasEvents = events.any { it.startsAt?.startsWith(day.toString()) == true }
                            val isToday = day == today
                            Column(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(
                                        when {
                                            isSelected -> MaterialTheme.colorScheme.primary
                                            isToday -> MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f)
                                            else -> MaterialTheme.colorScheme.surfaceContainerLowest
                                        }
                                    )
                                    .clickable {
                                        selectedDate = if (isSelected) null else day
                                    }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = day.dayOfWeek.getDisplayName(TextStyle.NARROW, Locale.getDefault()),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = day.dayOfMonth.toString(),
                                    style = MaterialTheme.typography.titleSmall.copy(
                                        fontFamily = FontFamily.Monospace,
                                        fontFeatureSettings = "tnum"
                                    ),
                                    fontWeight = FontWeight.Bold,
                                    color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                                )
                                Box(
                                    modifier = Modifier
                                        .size(5.dp)
                                        .clip(CircleShape)
                                        .background(
                                            when {
                                                !hasEvents -> MaterialTheme.colorScheme.surfaceContainerLowest.copy(alpha = 0f)
                                                isSelected -> MaterialTheme.colorScheme.onPrimary
                                                else -> MaterialTheme.colorScheme.primary
                                            }
                                        )
                                )
                            }
                        }
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("ALL" to "All events", "ASSIGNMENT" to "Assignments", "EXAM" to "Exams")
                        .forEach { (key, label) ->
                            FilterChip(
                                selected = typeFilter == key,
                                onClick = { typeFilter = key },
                                label = { Text(label) }
                            )
                        }
                }
            }

            if (filteredEvents.isEmpty()) {
                item {
                    EmptyStateView(
                        title = "No upcoming events",
                        subtitle = if (selectedDate != null) "Nothing scheduled for $selectedDate." else "Your class deadlines and exams appear here."
                    )
                }
            } else {
                grouped.forEach { (dateLabel, dayEvents) ->
                    item {
                        Text(
                            text = dateLabel,
                            style = MaterialTheme.typography.labelLarge.copy(
                                fontFamily = FontFamily.Monospace,
                                fontFeatureSettings = "tnum"
                            ),
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                    item {
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Column {
                                dayEvents.forEachIndexed { idx, ev ->
                                    if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                    val isExam = ev.eventType.equals("EXAM", ignoreCase = true)
                                    val cTheme = classroomCourseTheme(ev.courseId)
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable {
                                                if (!isExam) onOpenAssignment(ev.courseId, ev.id)
                                            }
                                            .padding(14.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(40.dp)
                                                .clip(CircleShape)
                                                .background(if (isExam) MaterialTheme.colorScheme.secondary else cTheme.primary),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = if (isExam) Icons.Default.Quiz else Icons.AutoMirrored.Filled.Assignment,
                                                contentDescription = null,
                                                tint = Color.White,
                                                modifier = Modifier.size(20.dp)
                                            )
                                        }
                                        Column(Modifier.weight(1f)) {
                                            Text(
                                                ev.title,
                                                style = MaterialTheme.typography.titleSmall,
                                                fontWeight = FontWeight.Medium,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                "${ev.courseName ?: "Class"} · ${ev.startsAt?.drop(11)?.take(5) ?: "All day"}",
                                                style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        StatusChip(ev.eventType, isWarning = isExam)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TodoScreen(
    viewModel: CalendarTodoViewModel,
    onOpenAssignment: (String, String) -> Unit,
    onOpenGrading: (String, String) -> Unit = onOpenAssignment,
    onBack: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.load() }
    val upcoming by viewModel.upcoming.collectAsState()
    val missing by viewModel.missing.collectAsState()
    val done by viewModel.done.collectAsState()
    val toReview by viewModel.toReview.collectAsState()
    val teacherDeadlines by viewModel.teacherDeadlines.collectAsState()
    val loading by viewModel.isLoading.collectAsState()

    val hasTeacherQueue = toReview.isNotEmpty() || teacherDeadlines.isNotEmpty()
    val tabs = remember(hasTeacherQueue, upcoming.size, missing.size, done.size, toReview.size) {
        if (hasTeacherQueue) {
            listOf(
                "Assigned (${upcoming.size})",
                "Missing (${missing.size})",
                "Done (${done.size})",
                "To review (${toReview.size})",
                "Deadlines (${teacherDeadlines.size})"
            )
        } else {
            listOf("Assigned (${upcoming.size})", "Missing (${missing.size})", "Done (${done.size})")
        }
    }
    var selectedTab by remember { mutableIntStateOf(0) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Column {
                Surface(
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 8.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                        }
                        Text(
                            if (hasTeacherQueue) "To review & To-do" else "To-do",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
                ScrollableTabRow(
                    selectedTabIndex = selectedTab.coerceAtMost(tabs.lastIndex),
                    edgePadding = 12.dp,
                    containerColor = MaterialTheme.colorScheme.surface
                ) {
                    tabs.forEachIndexed { idx, label ->
                        Tab(
                            selected = selectedTab == idx,
                            onClick = { selectedTab = idx },
                            text = { Text(label) }
                        )
                    }
                }
            }
        }
    ) { padding ->
        if (loading) {
            Box(Modifier.padding(padding)) { LoadingView("Loading tasks...") }
            return@Scaffold
        }

        if (hasTeacherQueue && selectedTab == 3) {
            AdaptiveContentBox(maxWidth = 840.dp, modifier = Modifier.padding(padding)) {
                if (toReview.isEmpty()) {
                    EmptyStateView("All work reviewed!", "No ungraded submissions waiting right now.")
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(toReview, key = { it.submissionId }) { q ->
                            val cTheme = classroomCourseTheme(q.courseId)
                            ScholarisCard(
                                modifier = Modifier.fillMaxWidth(),
                                onClick = { onOpenGrading(q.courseId, q.assignmentId) }
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    ScholarisAvatar(
                                        name = q.studentName ?: "Student",
                                        modifier = Modifier.size(40.dp),
                                        containerColor = cTheme.primary
                                    )
                                    Column(Modifier.weight(1f)) {
                                        Text(q.assignmentTitle ?: "Assignment", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                        Text(
                                            "${q.studentName ?: "Student"} · ${q.turnedInAt?.take(16)?.replace('T', ' ') ?: "Submitted"}",
                                            style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    StatusChip("Review", isWarning = true)
                                }
                            }
                        }
                    }
                }
            }
            return@Scaffold
        }

        val itemsList = when {
            selectedTab == 0 -> upcoming
            selectedTab == 1 -> missing
            selectedTab == 2 -> done
            hasTeacherQueue && selectedTab == 4 -> teacherDeadlines
            else -> upcoming
        }
        val isMissingTab = selectedTab == 1
        val isDoneTab = selectedTab == 2

        AdaptiveContentBox(maxWidth = 840.dp, modifier = Modifier.padding(padding)) {
            if (itemsList.isEmpty()) {
                EmptyStateView(
                    when {
                        isMissingTab -> "No missing work"
                        isDoneTab -> "No completed work yet"
                        else -> "Nothing on your to-do list right now"
                    },
                    "Check back later for new assignments."
                )
            } else {
                val today = remember { LocalDate.now() }
                fun dueBucket(a: AssignmentDto): String {
                    val dueStr = a.dueAt ?: return "No due date"
                    val dueDate = runCatching {
                        Instant.parse(dueStr).atZone(ZoneId.systemDefault()).toLocalDate()
                    }.getOrNull() ?: return "Earlier"
                    val diff = ChronoUnit.DAYS.between(today, dueDate)
                    return when {
                        isDoneTab && diff > 2 -> "Done early"
                        diff in -6L..7L -> "This week"
                        diff in -13L..-7L -> "Last week"
                        diff > 7L -> if (isDoneTab) "Done early" else "Later"
                        else -> "Earlier"
                    }
                }

                val sectionOrder = if (isDoneTab) {
                    listOf("No due date", "Done early", "This week", "Last week", "Earlier")
                } else {
                    listOf("No due date", "This week", "Last week", "Later", "Earlier")
                }
                val grouped = remember(itemsList, isDoneTab) {
                    itemsList.groupBy { dueBucket(it) }
                }
                val expandedState = remember(selectedTab, itemsList) {
                    mutableStateMapOf<String, Boolean>().apply {
                        sectionOrder.forEach { sec ->
                            this[sec] = !grouped[sec].isNullOrEmpty()
                        }
                    }
                }

                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    sectionOrder.forEach { sectionTitle ->
                        val sectionItems = grouped[sectionTitle].orEmpty()
                        if (sectionTitle in setOf("No due date", "Done early", "This week", "Last week", "Earlier") || sectionItems.isNotEmpty()) {
                            val isExpanded = expandedState[sectionTitle] ?: sectionItems.isNotEmpty()
                            item(key = "hdr_$sectionTitle") {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .clickable { expandedState[sectionTitle] = !isExpanded }
                                        .padding(horizontal = 8.dp, vertical = 12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        sectionTitle,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Medium
                                    )
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Text(
                                            "${sectionItems.size}",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Icon(
                                            if (isExpanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                            contentDescription = if (isExpanded) "Collapse" else "Expand",
                                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                            if (isExpanded) {
                                items(sectionItems, key = { "${sectionTitle}_${it.id}" }) { a ->
                                    TodoAssignmentRow(a, isMissingTab, isDoneTab) {
                                        onOpenAssignment(a.courseId, a.id)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TodoAssignmentRow(
    a: AssignmentDto,
    isMissing: Boolean,
    isDone: Boolean = false,
    onClick: () -> Unit
) {
    val cTheme = classroomCourseTheme(a.courseId)
    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = onClick) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(
                        when {
                            isMissing -> MaterialTheme.colorScheme.error
                            isDone -> MaterialTheme.colorScheme.surfaceVariant
                            else -> cTheme.primary
                        }
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    Icons.AutoMirrored.Filled.Assignment,
                    null,
                    tint = if (isDone) MaterialTheme.colorScheme.onSurfaceVariant else Color.White,
                    modifier = Modifier.size(20.dp)
                )
            }
            Column(Modifier.weight(1f)) {
                Text(a.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                Text(
                    formatFriendlyDue(a.dueAt),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            StatusChip(
                text = when {
                    isMissing -> "Missing"
                    isDone -> "Turned in"
                    else -> "${a.points?.toInt() ?: 0} pts"
                },
                isError = isMissing,
                isPositive = isDone,
                mono = !isMissing && !isDone
            )
        }
    }
}
