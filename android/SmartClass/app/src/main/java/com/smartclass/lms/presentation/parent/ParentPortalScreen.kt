package com.smartclass.lms.presentation.parent

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import com.smartclass.lms.util.SecurityIntegrityChecker

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ParentPortalScreen(
    viewModel: ParentViewModel,
    onBack: () -> Unit,
    onOpenNotifications: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.loadDashboard() }
    val state by viewModel.uiState.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current
    val ext = LocalScholarisColors.current

    var selectedTab by remember { mutableIntStateOf(0) }
    var messageTarget by remember { mutableStateOf<GuardianTeacherDto?>(null) }

    LaunchedEffect(state.feedback) {
        state.feedback?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearFeedback()
        }
    }

    val dash = state.dashboard
    val overview = dash?.selectedChildOverview
    val permsLoaded = state.effectivePermissions.isNotEmpty()
    val canMessageTeachers = !permsLoaded || "parent.messages.teachers" in state.effectivePermissions
    val canDownloadReport = !permsLoaded || "parent.reports.download" in state.effectivePermissions

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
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
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                        Column {
                            Text(
                                "Parent & Guardian Portal",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                "${dash?.linkedChildren?.size ?: 0} linked child(ren)",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    Row {
                        IconButton(onClick = onOpenNotifications) {
                            BadgedBox(
                                badge = {
                                    if ((dash?.unreadNotifications ?: 0) > 0) {
                                        Badge { Text("${dash?.unreadNotifications}") }
                                    }
                                }
                            ) {
                                Icon(Icons.Default.Notifications, contentDescription = "Notifications")
                            }
                        }
                        if (overview != null && canDownloadReport) {
                            IconButton(
                                onClick = {
                                    viewModel.downloadProgressReport(
                                        context,
                                        overview.student.id,
                                        overview.student.displayName
                                    )
                                }
                            ) {
                                Icon(Icons.Default.Download, contentDescription = "Download Progress Report")
                            }
                        }
                        IconButton(onClick = { viewModel.loadDashboard() }) {
                            Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                        }
                    }
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            if (!dash?.linkedChildren.isNullOrEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    dash!!.linkedChildren.forEach { child ->
                        FilterChip(
                            selected = child.studentId == (overview?.student?.id ?: state.selectedStudentId),
                            onClick = { viewModel.selectChild(child.studentId) },
                            leadingIcon = { ScholarisAvatar(name = child.displayName, modifier = Modifier.size(20.dp)) },
                            label = { Text(child.displayName) }
                        )
                    }
                    AssistChip(
                        onClick = { selectedTab = 3 },
                        leadingIcon = { Icon(Icons.Default.PersonAdd, null, Modifier.size(16.dp)) },
                        label = { Text("Link child") }
                    )
                }
            }

            PrimaryScrollableTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("Overview") })
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("Progress & Attendance") })
                Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }, text = { Text("Teachers & Materials") })
                Tab(selected = selectedTab == 3, onClick = { selectedTab = 3 }, text = { Text("Child Linking") })
            }

            if (state.isLoading && dash == null) {
                LoadingView("Loading parent dashboard...")
                return@Column
            }

            when (selectedTab) {
                0 -> ParentOverviewTab(dash, overview, ext)
                1 -> ParentProgressTab(overview, ext)
                2 -> ParentTeachersTab(
                    overview = overview,
                    canMessageTeachers = canMessageTeachers,
                    onMessageTeacher = { messageTarget = it },
                    onOpenMaterialAttachment = { att ->
                        val url = att.url?.takeIf { it.isNotBlank() }
                        if (url != null) {
                            SecurityIntegrityChecker.safeOpenExternalUrl(context, url)
                        } else if (!att.fileObjectId.isNullOrBlank()) {
                            viewModel.openMaterialFile(att.fileObjectId, att.displayName)
                        }
                    }
                )
                3 -> ParentLinkingTab(
                    requests = state.requests,
                    onRequestLink = { email, freq -> viewModel.requestChildLink(email, freq) }
                )
            }
        }
    }

    messageTarget?.let { t ->
        val childId = overview?.student?.id ?: return@let
        var subject by remember(t.teacherId) { mutableStateOf("") }
        var body by remember(t.teacherId) { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { messageTarget = null },
            title = { Text("Message ${t.displayName}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "${t.courseName} · Re: ${overview.student.displayName}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = subject,
                        onValueChange = { subject = it },
                        label = { Text("Subject") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = body,
                        onValueChange = { body = it },
                        label = { Text("Message") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        messageTarget = null
                        viewModel.sendMessageToTeacher(childId, t.teacherId, t.courseId, subject, body)
                    },
                    enabled = subject.trim().length >= 2 && body.isNotBlank(),
                    shape = CircleShape
                ) { Text("Send") }
            },
            dismissButton = { TextButton(onClick = { messageTarget = null }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun ParentOverviewTab(
    dash: GuardianDashboardDto?,
    overview: GuardianChildOverviewDto?,
    ext: com.smartclass.lms.presentation.theme.ScholarisExtendedColors
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (overview == null) {
            item {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("No approved child links yet", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        Text(
                            "Go to the Child Linking tab to submit a parent-child link request for school administrator approval.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        } else {
            item {
                ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        ScholarisAvatar(name = overview.student.displayName, modifier = Modifier.size(44.dp))
                        Column(Modifier.weight(1f)) {
                            Text(overview.student.displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text(overview.student.email, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        StatusChip("Linked", isPositive = true)
                    }
                }
            }
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ScholarisStatCard(
                        label = "Attendance",
                        value = "${overview.attendance.attendanceRatePercent.toInt()}%",
                        subtitle = "${overview.attendance.present} present",
                        valueColor = MaterialTheme.colorScheme.secondary,
                        modifier = Modifier.weight(1f)
                    )
                    ScholarisStatCard(
                        label = "Completion",
                        value = "${overview.academics.completionRatePercent.toInt()}%",
                        subtitle = "${overview.academics.completedCount}/${overview.academics.totalAssignments}",
                        valueColor = ext.success,
                        modifier = Modifier.weight(1f)
                    )
                    ScholarisStatCard(
                        label = "Avg Marks",
                        value = "${overview.academics.averageScorePercent}%",
                        subtitle = "${overview.academics.missingCount} missing",
                        valueColor = if (overview.academics.missingCount > 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
            if (overview.upcomingClasses.isNotEmpty()) {
                val next = overview.upcomingClasses.first()
                item {
                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Next Scheduled Class", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                            Text("${next.courseName} (${next.startTime}–${next.endTime})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                            next.room?.let { Text("Room: $it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        }
                    }
                }
            }
            if (overview.academics.gradeTrend.isNotEmpty()) {
                item { Text("Recent Marks", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                items(overview.academics.gradeTrend.take(4)) { pt ->
                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            Modifier.fillMaxWidth().padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(pt.title, style = MaterialTheme.typography.titleSmall)
                                Text(pt.courseName, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            StatusChip("${pt.earnedPoints ?: "-"} / ${pt.possiblePoints?.toInt() ?: "-"}", isPositive = pt.percentage >= 75.0, mono = true)
                        }
                    }
                }
            }
            if (overview.teacherFeedback.isNotEmpty()) {
                item { Text("Teacher Feedback", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                items(overview.teacherFeedback.take(4)) { fb ->
                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("${fb.courseName} · ${fb.assignmentTitle}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                            Text(fb.message, style = MaterialTheme.typography.bodyMedium)
                            Text("— ${fb.authorName}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }

        if (!dash?.schoolAnnouncements.isNullOrEmpty()) {
            item { Text("School Announcements", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
            items(dash!!.schoolAnnouncements) { ann ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(ann.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                            if (ann.isPinned) StatusChip("Pinned", isPositive = true)
                        }
                        Text(ann.content, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
private fun ParentProgressTab(
    overview: GuardianChildOverviewDto?,
    ext: com.smartclass.lms.presentation.theme.ScholarisExtendedColors
) {
    if (overview == null) {
        EmptyStateView("Select a linked child", "Progress analytics and attendance appear after linking.")
        return
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (overview.academics.subjectPerformance.isNotEmpty()) {
            item { Text("Subject-wise Marks", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
            items(overview.academics.subjectPerformance) { subj ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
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

        if (overview.exams.upcomingExams.isNotEmpty() || overview.exams.results.isNotEmpty()) {
            item { Text("Examinations", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
            items(overview.exams.upcomingExams) { ex ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(ex.title, style = MaterialTheme.typography.titleSmall)
                            Text("${ex.courseName} · ${ex.durationMinutes} min", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        StatusChip(ex.status, isWarning = true)
                    }
                }
            }
            items(overview.exams.results) { res ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(res.title, style = MaterialTheme.typography.titleSmall)
                            Text(res.courseName, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        StatusChip(res.score?.let { "$it pts" } ?: res.status, isPositive = true, mono = true)
                    }
                }
            }
        }

        item { Text("Attendance Records (${overview.attendance.total})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
                    Text("Present: ${overview.attendance.present}", style = MaterialTheme.typography.labelMedium, color = ext.success)
                    Text("Late: ${overview.attendance.late}", style = MaterialTheme.typography.labelMedium)
                    Text("Absent: ${overview.attendance.absent}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.error)
                }
            }
        }
        items(overview.attendance.records) { rec ->
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(rec.courseName, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                        Text(rec.sessionDate, style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.Monospace))
                    }
                    StatusChip(
                        text = rec.status,
                        isPositive = rec.status == "PRESENT" || rec.status == "LATE",
                        isError = rec.status == "ABSENT"
                    )
                }
            }
        }
    }
}

@Composable
private fun ParentTeachersTab(
    overview: GuardianChildOverviewDto?,
    canMessageTeachers: Boolean,
    onMessageTeacher: (GuardianTeacherDto) -> Unit,
    onOpenMaterialAttachment: (AttachmentDto) -> Unit
) {
    if (overview == null) {
        EmptyStateView("No linked student selected", "Select a linked child to see teachers and learning materials.")
        return
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Text("Authorized Teachers", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
        items(overview.authorizedTeachers) { t ->
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    ScholarisAvatar(name = t.displayName, modifier = Modifier.size(38.dp))
                    Column(Modifier.weight(1f)) {
                        Text(t.displayName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        Text("${t.courseName} · ${t.subject}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (canMessageTeachers) {
                        IconButton(onClick = { onMessageTeacher(t) }) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Message Teacher", tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }

        if (overview.upcomingClasses.isNotEmpty()) {
            item { Text("Class Timetable", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
            items(overview.upcomingClasses) { slot ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("${slot.courseName} ${slot.subject?.let { "($it)" }.orEmpty()}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                            Text("Day ${slot.dayOfWeek} · ${slot.startTime}–${slot.endTime}${slot.room?.let { " · $it" }.orEmpty()}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }

        if (overview.materials.isNotEmpty()) {
            item { Text("Authorized Learning Materials", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
            items(overview.materials) { mat ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(mat.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                        Text(mat.courseName, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        mat.attachments.forEach { att ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { onOpenMaterialAttachment(att) }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(Icons.Default.AttachFile, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.secondary)
                                Text(att.displayName ?: att.url ?: att.attachmentType, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }

        if (overview.recentClassAnnouncements.isNotEmpty()) {
            item { Text("Teacher Announcements", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
            items(overview.recentClassAnnouncements) { ann ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("${ann.courseName} · ${ann.authorName}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                        Text(ann.preview, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
private fun ParentLinkingTab(
    requests: List<GuardianRelationshipDto>,
    onRequestLink: (String, String) -> Unit
) {
    var studentEmail by remember { mutableStateOf("") }
    var frequency by remember { mutableStateOf("WEEKLY") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Request Parent-Child Link", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text(
                        "Enter your child's registered student email. Links require administrator approval before student records become accessible.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = studentEmail,
                        onValueChange = { studentEmail = it },
                        label = { Text("Child's Student Email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("DAILY", "WEEKLY").forEach { f ->
                            FilterChip(selected = frequency == f, onClick = { frequency = f }, label = { Text(f) })
                        }
                    }
                    Button(
                        onClick = {
                            val target = studentEmail
                            studentEmail = ""
                            onRequestLink(target, frequency)
                        },
                        enabled = studentEmail.contains("@"),
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Submit Link Request") }
                }
            }
        }

        if (requests.isNotEmpty()) {
            item { Text("Link History & Status (${requests.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
            items(requests) { r ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        Modifier.fillMaxWidth().padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(r.student?.displayName ?: r.student?.email ?: "Student", style = MaterialTheme.typography.titleSmall)
                            Text("Summary: ${r.summaryFrequency}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        StatusChip(
                            text = r.status,
                            isPositive = r.status == "APPROVED",
                            isError = r.status == "REVOKED"
                        )
                    }
                }
            }
        }
    }
}
