package com.smartclass.lms.presentation.admin

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.presentation.common.*

@Composable
internal fun AdminDashboardTab(
    dash: AdminDashboardDto,
    onJumpUsers: () -> Unit,
    onJumpPermissions: () -> Unit
) {
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                AdminMetricCard("Students", "${dash.totalStudents}", "Enrolled", Modifier.weight(1f))
                AdminMetricCard("Teachers", "${dash.totalTeachers}", "${dash.pendingTeacherApprovals} pending", Modifier.weight(1f))
                AdminMetricCard("Parents", "${dash.totalParents}", "Guardians", Modifier.weight(1f))
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                AdminMetricCard("Classrooms", "${dash.totalCourses}", "${dash.activeCourses} active", Modifier.weight(1f))
                AdminMetricCard("Attendance", "${dash.attendanceOverview.attendanceRatePercent}%", "${dash.attendanceOverview.sessionsCount} sessions", Modifier.weight(1f))
                AdminMetricCard("Exam Avg", "${dash.examPerformance.averageScore}%", "${dash.examPerformance.totalExams} exams", Modifier.weight(1f))
            }
        }
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Assignment & Attendance Summary", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text(
                        "Assignments: ${dash.assignmentCompletion.totalAssignments} · Completion Rate: ${dash.assignmentCompletion.completionRatePercent}% · Missing: ${dash.assignmentCompletion.missingCount}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        "Attendance Records: ${dash.attendanceOverview.recordsCount} · Present/Late: ${dash.attendanceOverview.presentOrLateCount} · Absent: ${dash.attendanceOverview.absentCount}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                        FilledTonalButton(onClick = onJumpUsers, shape = CircleShape) { Text("Manage Users") }
                        OutlinedButton(onClick = onJumpPermissions, shape = CircleShape) { Text("Role Permissions") }
                    }
                }
            }
        }
        item { Text("Recent Institution Activities", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold) }
        if (dash.recentActivities.isEmpty()) {
            item { EmptyStateView("No recent activity", "Institution audit events will appear here.") }
        } else {
            items(dash.recentActivities.take(12), key = { it.id }) { ev ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp)) {
                        Text(ev.eventType.replace('_', ' '), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                        Text("${ev.actorEmail ?: "System"} · ${formatFriendlyDateTime(ev.createdAt)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
internal fun AdminMetricCard(title: String, value: String, subtitle: String, modifier: Modifier = Modifier) {
    ScholarisCard(modifier = modifier, elevation = 1.dp) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text(subtitle, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
internal fun AdminPermissionsTab(
    matrix: RbacRoleMatrixResponseDto,
    catalog: RbacCatalogResponseDto,
    onTogglePermission: (String, String, Boolean) -> Unit,
    onBatchUpdatePermissions: (String, List<RbacPermissionToggleRequest>) -> Unit,
    onResetRole: (String) -> Unit
) {
    RolePermissionControlContent(
        matrix = matrix,
        catalog = catalog,
        onTogglePermission = onTogglePermission,
        onBatchUpdatePermissions = onBatchUpdatePermissions,
        onResetRole = onResetRole
    )
}

@Composable
internal fun AdminCommunicationsTab(
    comm: AdminCommunicationOverviewDto,
    onUpdatePolicies: (AdminCommunicationPoliciesDto) -> Unit,
    onPublishAnnouncement: (String, String, String, Boolean) -> Unit,
    onModerateMessage: (String, String) -> Unit
) {
    var studentMsg by remember(comm) { mutableStateOf(comm.policies.studentMessagingEnabled) }
    var privateMsg by remember(comm) { mutableStateOf(comm.policies.privateMessagingEnabled) }
    var groupDisc by remember(comm) { mutableStateOf(comm.policies.groupDiscussionsEnabled) }
    var parentTeacher by remember(comm) { mutableStateOf(comm.policies.parentTeacherMessagingEnabled) }
    var annTitle by remember { mutableStateOf("") }
    var annContent by remember { mutableStateOf("") }
    var audience by remember { mutableStateOf("ALL") }

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Messaging Policies", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    PolicyToggle("Enable Student Messaging", studentMsg) { studentMsg = it }
                    PolicyToggle("Enable Private Messaging", privateMsg) { privateMsg = it }
                    PolicyToggle("Enable Group Discussions", groupDisc) { groupDisc = it }
                    PolicyToggle("Enable Parent-Teacher Messaging", parentTeacher) { parentTeacher = it }
                    Button(
                        onClick = { onUpdatePolicies(AdminCommunicationPoliciesDto(studentMsg, privateMsg, groupDisc, parentTeacher)) },
                        shape = CircleShape
                    ) { Text("Save Communication Policies") }
                }
            }
        }
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Publish School Announcement", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(value = annTitle, onValueChange = { annTitle = it }, label = { Text("Title") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = annContent, onValueChange = { annContent = it }, label = { Text("Announcement Content") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("ALL", "TEACHERS", "STUDENTS", "PARENTS").forEach { a ->
                            FilterChip(selected = audience == a, onClick = { audience = a }, label = { Text(a) })
                        }
                    }
                    FilledTonalButton(
                        onClick = {
                            if (annTitle.isNotBlank() && annContent.isNotBlank()) {
                                onPublishAnnouncement(annTitle, annContent, audience, true)
                                annTitle = ""
                                annContent = ""
                            }
                        },
                        shape = CircleShape
                    ) { Text("Publish Announcement") }
                }
            }
        }
        item { Text("School Announcements (${comm.schoolAnnouncements.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold) }
        items(comm.schoolAnnouncements, key = { it.id }) { a ->
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(a.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        StatusChip(a.audience)
                    }
                    Text(a.content, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        item { Text("Moderate Classroom Messages (${comm.recentClassMessages.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold) }
        items(comm.recentClassMessages, key = { it.id }) { m ->
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("${m.authorName} · ${m.courseName}", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                        Text(m.content, style = MaterialTheme.typography.bodySmall)
                    }
                    OutlinedButton(onClick = { onModerateMessage("announcement", m.id) }, shape = CircleShape) { Text("Remove") }
                }
            }
        }
    }
}

@Composable
internal fun AdminReportsAndSettingsTab(
    reports: AdminReportsDto,
    settings: AdminInstitutionSettingsDto,
    onSaveSettings: (UpdateInstitutionSettingsRequest) -> Unit,
    onSyncBackup: () -> Unit,
    onRestoreBackup: () -> Unit
) {
    var name by remember(settings) { mutableStateOf(settings.name) }
    var academicYear by remember(settings) { mutableStateOf(settings.academicYear) }
    var color by remember(settings) { mutableStateOf(settings.brandingPrimaryColor) }
    var tagline by remember(settings) { mutableStateOf(settings.brandingTagline) }
    var requireTeacherApproval by remember(settings) { mutableStateOf(settings.requireTeacherApproval) }
    var enforceMfa by remember(settings) { mutableStateOf(settings.enforceMfaForStaff) }
    var allowSelfReg by remember(settings) { mutableStateOf(settings.allowSelfRegistration) }
    var emailDigests by remember(settings) { mutableStateOf(settings.emailDigestsEnabled) }
    var pushAnn by remember(settings) { mutableStateOf(settings.pushAnnouncementsEnabled) }

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("Reports & Performance Analytics", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Classroom Completion (${reports.classroomPerformance.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    reports.classroomPerformance.take(6).forEach { c ->
                        Text("${c.courseName}: ${c.studentCount} students · ${c.submissionCompletionPercent}% completion", style = MaterialTheme.typography.bodySmall)
                    }
                    Text("Top Student Metrics (${reports.studentPerformance.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp))
                    reports.studentPerformance.take(5).forEach { s ->
                        Text("${s.displayName}: ${s.completedCount}/${s.totalSubmissions} submitted · Avg ${s.averagePercent ?: 0.0}%", style = MaterialTheme.typography.bodySmall)
                    }
                    Text("Teacher Activity (${reports.teacherPerformance.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp))
                    reports.teacherPerformance.take(5).forEach { t ->
                        Text("${t.displayName}: ${t.classesCount} classes · ${t.assignmentsCreated} assignments · ${t.attendanceSessionsHeld} attendance sessions", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Institution Profile, Branding & Policies", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("School Name") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = academicYear, onValueChange = { academicYear = it }, label = { Text("Academic Year") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = color, onValueChange = { color = it }, label = { Text("Brand Accent Hex") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = tagline, onValueChange = { tagline = it }, label = { Text("School Tagline") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    PolicyToggle("Require Admin Approval for Teacher Registration", requireTeacherApproval) { requireTeacherApproval = it }
                    PolicyToggle("Enforce MFA Policy for Staff", enforceMfa) { enforceMfa = it }
                    PolicyToggle("Allow Institution Self-Registration", allowSelfReg) { allowSelfReg = it }
                    PolicyToggle("Email Digest Notifications", emailDigests) { emailDigests = it }
                    PolicyToggle("Push Announcements", pushAnn) { pushAnn = it }
                    Button(
                        onClick = {
                            onSaveSettings(
                                UpdateInstitutionSettingsRequest(
                                    name = name.trim(),
                                    academicYear = academicYear.trim(),
                                    brandingPrimaryColor = color.trim(),
                                    brandingTagline = tagline.trim(),
                                    requireTeacherApproval = requireTeacherApproval,
                                    enforceMfaForStaff = enforceMfa,
                                    allowSelfRegistration = allowSelfReg,
                                    emailDigestsEnabled = emailDigests,
                                    pushAnnouncementsEnabled = pushAnn
                                )
                            )
                        },
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Save Institution Settings") }
                }
            }
        }
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Cloud Firestore Disaster Recovery", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilledTonalButton(onClick = onSyncBackup, shape = CircleShape) { Text("Backup to Cloud") }
                        OutlinedButton(onClick = onRestoreBackup, shape = CircleShape) { Text("Restore DB") }
                    }
                }
            }
        }
    }
}

@Composable
private fun PolicyToggle(label: String, checked: Boolean, onChanged: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChanged)
    }
}
