package com.smartclass.lms.presentation.admin

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.api.validateEmailError
import com.smartclass.lms.presentation.common.*
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class AdminViewModel @Inject constructor(
    private val api: SmartClassApi
) : ViewModel() {
    val dashboard = MutableStateFlow(AdminDashboardDto())
    val users = MutableStateFlow<List<AdminUserItemDto>>(emptyList())
    val parentLinks = MutableStateFlow<List<AdminParentLinkItemDto>>(emptyList())
    val classrooms = MutableStateFlow<List<AdminClassroomItemDto>>(emptyList())
    val subjects = MutableStateFlow<List<AdminSubjectDto>>(emptyList())
    val departments = MutableStateFlow<List<DepartmentDto>>(emptyList())
    val terms = MutableStateFlow<List<AcademicTermDto>>(emptyList())
    val academics = MutableStateFlow(AdminAcademicOverviewDto())
    val rbacCatalog = MutableStateFlow(RbacCatalogResponseDto())
    val rbacMatrix = MutableStateFlow(RbacRoleMatrixResponseDto())
    val commOverview = MutableStateFlow(AdminCommunicationOverviewDto())
    val reports = MutableStateFlow(AdminReportsDto())
    val financials = MutableStateFlow(AdminFinancialsResponseDto())
    val settings = MutableStateFlow(AdminInstitutionSettingsDto())
    val auditEvents = MutableStateFlow<List<AuditEventDto>>(emptyList())
    val feedback = MutableStateFlow<String?>(null)
    val userSearchQuery = MutableStateFlow("")
    private var userSearchJob: Job? = null

    fun searchUsers(query: String, roleFilter: String) {
        userSearchQuery.value = query
        userSearchJob?.cancel()
        userSearchJob = viewModelScope.launch {
            delay(220)
            val roleParam = if (roleFilter == "ALL" || roleFilter == "PENDING") null else roleFilter
            val approvalParam = if (roleFilter == "PENDING") "PENDING" else null
            users.value = runCatching {
                api.listAdminUsers(
                    search = query.trim().ifBlank { null },
                    role = roleParam,
                    approvalStatus = approvalParam
                ).items
            }.getOrDefault(users.value)
        }
    }

    fun loadAll() {
        viewModelScope.launch {
            dashboard.value = runCatching { api.getAdminDashboard() }.getOrDefault(AdminDashboardDto())
            users.value = runCatching { api.listAdminUsers().items }.getOrDefault(emptyList())
            parentLinks.value = runCatching { api.listAdminParentLinks() }.getOrDefault(emptyList())
            classrooms.value = runCatching { api.listAdminClassrooms() }.getOrDefault(emptyList())
            subjects.value = runCatching { api.listAdminSubjects() }.getOrDefault(emptyList())
            departments.value = runCatching { api.listDepartments() }.getOrDefault(emptyList())
            terms.value = runCatching { api.listAcademicTerms() }.getOrDefault(emptyList())
            academics.value = runCatching { api.getAdminAcademicsOverview() }.getOrDefault(AdminAcademicOverviewDto())
            rbacCatalog.value = runCatching { api.getRbacCatalog() }.getOrDefault(RbacCatalogResponseDto())
            rbacMatrix.value = runCatching { api.getRbacRoleMatrix() }.getOrDefault(RbacRoleMatrixResponseDto())
            commOverview.value = runCatching { api.getAdminCommunicationOverview() }.getOrDefault(AdminCommunicationOverviewDto())
            reports.value = runCatching { api.getAdminReports() }.getOrDefault(AdminReportsDto())
            financials.value = runCatching { api.listAdminFinancials() }.getOrDefault(AdminFinancialsResponseDto())
            settings.value = runCatching { api.getAdminInstitutionSettings() }.getOrDefault(AdminInstitutionSettingsDto())
            auditEvents.value = runCatching { api.listAuditEvents().items }.getOrDefault(emptyList())
        }
    }

    fun createUser(email: String, pass: String, name: String, role: String) {
        val cleanEmail = email.trim().lowercase()
        val cleanName = name.trim()
        val emailErr = validateEmailError(cleanEmail)
        if (emailErr != null) { feedback.value = emailErr; return }
        if (cleanName.length < 2) { feedback.value = "Display name must be at least 2 characters"; return }
        if (pass.length < 10) { feedback.value = "Password must be at least 10 characters"; return }
        viewModelScope.launch {
            runCatching { api.createAdminUser(CreateInstitutionUserRequest(cleanEmail, pass, cleanName, role)) }
                .onSuccess { feedback.value = "User created"; loadAll() }
                .onFailure { feedback.value = "Failed: ${it.toReadableMessage()}" }
        }
    }

    fun approveUser(userId: String, approve: Boolean) {
        viewModelScope.launch {
            runCatching { if (approve) api.approveAdminUser(userId) else api.rejectAdminUser(userId) }
                .onSuccess { feedback.value = if (approve) "Teacher approved" else "Registration rejected"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun removeUser(userId: String) {
        viewModelScope.launch {
            runCatching { api.removeAdminUser(userId) }
                .onSuccess { feedback.value = "User removed"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun toggleUserActive(userId: String, currentlyActive: Boolean) {
        viewModelScope.launch {
            runCatching { if (currentlyActive) api.suspendUser(userId) else api.activateUser(userId) }
                .onSuccess { loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun linkParentStudent(guardianEmail: String, studentEmail: String) {
        viewModelScope.launch {
            runCatching { api.linkAdminParentStudent(AdminParentStudentLinkRequest(guardianEmail.trim(), studentEmail.trim())) }
                .onSuccess { feedback.value = "Parent-child link created"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun revokeParentLink(linkId: String) {
        viewModelScope.launch {
            runCatching { api.revokeAdminParentLink(linkId) }
                .onSuccess { feedback.value = "Parent link revoked"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun createClassroom(name: String, section: String, subject: String) {
        if (name.trim().length < 2) { feedback.value = "Classroom name required"; return }
        viewModelScope.launch {
            runCatching {
                api.createAdminClassroom(AdminCreateClassroomRequest(name.trim(), section.trim().ifBlank { null }, subject.trim().ifBlank { null }))
            }.onSuccess { feedback.value = "Classroom created"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun deleteClassroom(courseId: String) {
        viewModelScope.launch {
            runCatching { api.deleteAdminClassroom(courseId, true) }
                .onSuccess { feedback.value = "Classroom deleted"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun transferStudent(studentId: String, fromCourseId: String, toCourseId: String) {
        viewModelScope.launch {
            runCatching { api.transferAdminStudent(AdminTransferStudentRequest(studentId, fromCourseId, toCourseId)) }
                .onSuccess { feedback.value = "Student transferred"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun createSubject(name: String, code: String) {
        if (name.trim().length < 2) { feedback.value = "Subject name required"; return }
        viewModelScope.launch {
            runCatching { api.createAdminSubject(AdminCreateSubjectRequest(name.trim(), code.trim().ifBlank { null })) }
                .onSuccess { feedback.value = "Subject added"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun createDepartment(name: String, code: String) {
        if (name.trim().length < 2) { feedback.value = "Department name required"; return }
        viewModelScope.launch {
            runCatching { api.createDepartment(CreateDepartmentRequest(name.trim(), code.trim().ifBlank { null })) }
                .onSuccess { loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun togglePermission(roleCode: String, permCode: String, granted: Boolean) {
        updatePermissionsBatch(roleCode, listOf(RbacPermissionToggleRequest(permCode, granted)))
    }

    fun updatePermissionsBatch(roleCode: String, updates: List<RbacPermissionToggleRequest>) {
        if (updates.isEmpty()) return
        viewModelScope.launch {
            runCatching { api.updateRbacRolePermissions(roleCode, UpdateRolePermissionsRequest(updates)) }
                .onSuccess {
                    rbacMatrix.value = runCatching { api.getRbacRoleMatrix() }.getOrDefault(rbacMatrix.value)
                    feedback.value = if (updates.size == 1) {
                        "Updated $roleCode: ${updates.first().code} = ${updates.first().granted}"
                    } else {
                        "Updated ${updates.size} permissions for $roleCode"
                    }
                }
                .onFailure { feedback.value = it.toReadableMessage("Permission update blocked") }
        }
    }

    fun resetRolePermissions(roleCode: String) {
        viewModelScope.launch {
            runCatching { api.resetRbacRolePermissions(roleCode) }
                .onSuccess {
                    rbacMatrix.value = runCatching { api.getRbacRoleMatrix() }.getOrDefault(rbacMatrix.value)
                    feedback.value = "$roleCode reset to defaults"
                }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun updateCommunicationPolicies(dto: AdminCommunicationPoliciesDto) {
        viewModelScope.launch {
            runCatching { api.updateAdminCommunicationPolicies(dto) }
                .onSuccess { feedback.value = "Communication policies saved"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun publishSchoolAnnouncement(title: String, content: String, audience: String, pinned: Boolean) {
        viewModelScope.launch {
            runCatching { api.publishSchoolAnnouncement(AdminPublishSchoolAnnouncementRequest(title, content, audience, pinned)) }
                .onSuccess { feedback.value = "School announcement published"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun moderateMessage(type: String, id: String) {
        viewModelScope.launch {
            runCatching { api.moderateAdminMessage(type, id) }
                .onSuccess { feedback.value = "Message removed"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun createFinancialRecord(req: CreateFinancialRecordRequest) {
        viewModelScope.launch {
            runCatching { api.createAdminFinancial(req) }
                .onSuccess { feedback.value = "Financial record added"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun markFinancialPaid(id: String) {
        viewModelScope.launch {
            runCatching { api.updateAdminFinancial(id, UpdateFinancialRecordRequest(status = "PAID")) }
                .onSuccess { feedback.value = "Marked as PAID"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun deleteFinancialRecord(id: String) {
        viewModelScope.launch {
            runCatching { api.deleteAdminFinancial(id) }
                .onSuccess { feedback.value = "Financial record deleted"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun saveInstitutionSettings(req: UpdateInstitutionSettingsRequest) {
        viewModelScope.launch {
            runCatching { api.updateAdminInstitutionSettings(req) }
                .onSuccess { feedback.value = "Institution settings saved"; loadAll() }
                .onFailure { feedback.value = it.toReadableMessage() }
        }
    }

    fun syncFirestoreBackup() {
        viewModelScope.launch {
            runCatching { api.syncFirestoreBackup() }
                .onSuccess { feedback.value = "Firestore backup synced (${it.counts.values.sum()} records)"; loadAll() }
                .onFailure { feedback.value = "Backup failed: ${it.toReadableMessage()}" }
        }
    }

    fun restoreFromFirestore() {
        viewModelScope.launch {
            runCatching { api.restoreFromFirestore() }
                .onSuccess { feedback.value = if (it.restored == true) "Restored ${it.counts.values.sum()} records" else (it.reason ?: "No snapshot") ; loadAll() }
                .onFailure { feedback.value = "Restore failed: ${it.toReadableMessage()}" }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminConsoleScreen(
    viewModel: AdminViewModel,
    onBack: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.loadAll() }
    val dash by viewModel.dashboard.collectAsState()
    val users by viewModel.users.collectAsState()
    val parentLinks by viewModel.parentLinks.collectAsState()
    val classrooms by viewModel.classrooms.collectAsState()
    val subjects by viewModel.subjects.collectAsState()
    val terms by viewModel.terms.collectAsState()
    val academics by viewModel.academics.collectAsState()
    val rbacMatrix by viewModel.rbacMatrix.collectAsState()
    val rbacCatalog by viewModel.rbacCatalog.collectAsState()
    val commOverview by viewModel.commOverview.collectAsState()
    val reports by viewModel.reports.collectAsState()
    val financials by viewModel.financials.collectAsState()
    val instSettings by viewModel.settings.collectAsState()
    val audits by viewModel.auditEvents.collectAsState()
    val feedbackMsg by viewModel.feedback.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(feedbackMsg) {
        feedbackMsg?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.feedback.value = null
        }
    }

    var tab by remember { mutableIntStateOf(0) }
    var showCreateUser by remember { mutableStateOf(false) }
    var showCreateClass by remember { mutableStateOf(false) }
    var showLinkParent by remember { mutableStateOf(false) }
    var userRoleFilter by remember { mutableStateOf("ALL") }
    val userSearchQuery by viewModel.userSearchQuery.collectAsState()
    val s = LocalAppStrings.current

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Column {
                Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 1.dp) {
                    Row(
                        modifier = Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 8.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                            Column {
                                Text(s.adminConsole, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium)
                                Text(instSettings.name.ifBlank { s.institutionOverview }, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        FilledTonalButton(onClick = { showCreateUser = true }, shape = CircleShape) {
                            Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("New user")
                        }
                    }
                }
                ScrollableTabRow(selectedTabIndex = tab, containerColor = MaterialTheme.colorScheme.surface, edgePadding = 8.dp) {
                    Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text(s.institutionOverview) })
                    Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("${s.students} & ${s.parents}") })
                    Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text(s.classrooms) })
                    Tab(selected = tab == 3, onClick = { tab = 3 }, text = { Text(s.permissions) })
                    Tab(selected = tab == 4, onClick = { tab = 4 }, text = { Text("Comms") })
                    Tab(selected = tab == 5, onClick = { tab = 5 }, text = { Text(s.financialRecords) })
                    Tab(selected = tab == 6, onClick = { tab = 6 }, text = { Text(s.settings) })
                    Tab(selected = tab == 7, onClick = { tab = 7 }, text = { Text(s.recentAuditActivity) })
                }
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            when (tab) {
                0 -> AdminDashboardTab(dash, onJumpUsers = { tab = 1 }, onJumpPermissions = { tab = 3 }, onJumpFinancials = { tab = 5 })
                1 -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item {
                        OutlinedTextField(
                            value = userSearchQuery,
                            onValueChange = { viewModel.searchUsers(it, userRoleFilter) },
                            placeholder = { Text(s.searchAdminPlaceholder) },
                            leadingIcon = { Icon(Icons.Default.Search, null) },
                            trailingIcon = {
                                if (userSearchQuery.isNotEmpty()) {
                                    IconButton(onClick = { viewModel.searchUsers("", userRoleFilter) }) {
                                        Icon(Icons.Default.Close, "Clear search")
                                    }
                                }
                            },
                            singleLine = true,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    item {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("ALL", "TEACHER", "STUDENT", "GUARDIAN", "PENDING").forEach { f ->
                                val chipLabel = when (f) {
                                    "ALL" -> s.all
                                    "TEACHER" -> s.roleTeacher
                                    "STUDENT" -> s.roleStudent
                                    "GUARDIAN" -> s.roleParent
                                    "PENDING" -> s.pending
                                    else -> f
                                }
                                FilterChip(
                                    selected = userRoleFilter == f,
                                    onClick = {
                                        userRoleFilter = f
                                        viewModel.searchUsers(userSearchQuery, f)
                                    },
                                    label = { Text(chipLabel) }
                                )
                            }
                            FilledTonalButton(onClick = { showLinkParent = true }, shape = CircleShape) { Text("+ Link Parent") }
                        }
                    }
                    val filteredUsers = users.filter { u ->
                        when (userRoleFilter) {
                            "ALL" -> true
                            "PENDING" -> u.approvalStatus == "PENDING"
                            else -> u.roles.contains(userRoleFilter)
                        }
                    }
                    items(filteredUsers, key = { it.id }) { u ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    ScholarisAvatar(name = u.displayName, modifier = Modifier.size(38.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(u.displayName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                        Text("${u.email} · ${u.roles.joinToString()}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    if (u.approvalStatus == "PENDING") StatusChip("PENDING", isWarning = true)
                                    else if (!u.isActive) StatusChip("SUSPENDED", isError = true)
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (u.approvalStatus == "PENDING") {
                                        Button(onClick = { viewModel.approveUser(u.id, true) }, shape = CircleShape) { Text("Approve") }
                                        OutlinedButton(onClick = { viewModel.approveUser(u.id, false) }, shape = CircleShape) { Text("Reject") }
                                    } else {
                                        OutlinedButton(onClick = { viewModel.toggleUserActive(u.id, u.isActive) }, shape = CircleShape) {
                                            Text(if (u.isActive) "Suspend" else "Activate")
                                        }
                                        TextButton(onClick = { viewModel.removeUser(u.id) }) { Text("Remove") }
                                    }
                                }
                            }
                        }
                    }
                    item { Text("Parent-Child Relationships (${parentLinks.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp)) }
                    items(parentLinks, key = { it.id }) { l ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${l.guardian?.displayName ?: "-"} → ${l.student?.displayName ?: "-"}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                    Text("${l.guardian?.email ?: ""} · ${l.status}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                TextButton(onClick = { viewModel.revokeParentLink(l.id) }) { Text("Revoke") }
                            }
                        }
                    }
                }
                2 -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Classrooms (${classrooms.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                            FilledTonalButton(onClick = { showCreateClass = true }, shape = CircleShape) { Text("+ Classroom") }
                        }
                    }
                    items(classrooms, key = { it.id }) { c ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${c.name} (${c.section ?: "-"})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    Text("Teacher: ${c.ownerName} · Students: ${c.studentCount} · ${c.status}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                TextButton(onClick = { viewModel.deleteClassroom(c.id) }) { Text("Delete") }
                            }
                        }
                    }
                    item { Text("Subjects (${subjects.size}) · Terms (${terms.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp)) }
                    items(subjects, key = { it.id }) { s ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) { ListItem(headlineContent = { Text("${s.name} (${s.code ?: "-"})") }) }
                    }
                    items(terms, key = { it.id }) { t ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            ListItem(headlineContent = { Text(t.name) }, supportingContent = { Text("${t.startDate} → ${t.endDate}") }, trailingContent = { if (t.isActive) StatusChip("ACTIVE", isPositive = true) })
                        }
                    }
                    item {
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Academic Oversight", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                Text("Assignments: ${academics.assignments.size} · Submissions: ${academics.submissions.size}", style = MaterialTheme.typography.bodySmall)
                                Text("Attendance Sessions: ${academics.attendanceSessions.size} · Exams: ${academics.exams.size}", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                3 -> AdminPermissionsTab(
                    matrix = rbacMatrix,
                    catalog = rbacCatalog,
                    onTogglePermission = { role, code, granted -> viewModel.togglePermission(role, code, granted) },
                    onBatchUpdatePermissions = { role, updates -> viewModel.updatePermissionsBatch(role, updates) },
                    onResetRole = { role -> viewModel.resetRolePermissions(role) }
                )
                4 -> AdminCommunicationsTab(
                    comm = commOverview,
                    onUpdatePolicies = { viewModel.updateCommunicationPolicies(it) },
                    onPublishAnnouncement = { t, c, a, p -> viewModel.publishSchoolAnnouncement(t, c, a, p) },
                    onModerateMessage = { type, id -> viewModel.moderateMessage(type, id) }
                )
                5 -> AdminFinancialsTab(
                    financials = financials,
                    onAddRecord = { viewModel.createFinancialRecord(it) },
                    onMarkPaid = { viewModel.markFinancialPaid(it) },
                    onDeleteRecord = { viewModel.deleteFinancialRecord(it) }
                )
                6 -> AdminReportsAndSettingsTab(
                    reports = reports,
                    settings = instSettings,
                    onSaveSettings = { viewModel.saveInstitutionSettings(it) },
                    onSyncBackup = { viewModel.syncFirestoreBackup() },
                    onRestoreBackup = { viewModel.restoreFromFirestore() }
                )
                7 -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(audits, key = { it.id }) { a ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(a.eventType.replace('_', ' '), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                Text("${a.actorEmail ?: "System"} · ${formatFriendlyDateTime(a.createdAt)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateUser) {
        var name by remember { mutableStateOf("") }
        var email by remember { mutableStateOf("") }
        var pass by remember { mutableStateOf("") }
        var role by remember { mutableStateOf("TEACHER") }
        AlertDialog(
            onDismissRequest = { showCreateUser = false },
            title = { Text("Provision Institution User") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Display name") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = pass, onValueChange = { pass = it }, label = { Text("Password (10+ chars)") }, shape = RoundedCornerShape(12.dp))
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("TEACHER", "STUDENT", "GUARDIAN", "CO_TEACHER", "ADMIN").forEach { r ->
                            FilterChip(selected = role == r, onClick = { role = r }, label = { Text(r) })
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = { showCreateUser = false; viewModel.createUser(email, pass, name, role) }, shape = CircleShape) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateUser = false }) { Text("Cancel") } }
        )
    }

    if (showCreateClass) {
        var name by remember { mutableStateOf("") }
        var section by remember { mutableStateOf("") }
        var subject by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showCreateClass = false },
            title = { Text("Create Classroom") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Class Name") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = section, onValueChange = { section = it }, label = { Text("Section") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = subject, onValueChange = { subject = it }, label = { Text("Subject") }, shape = RoundedCornerShape(12.dp))
                }
            },
            confirmButton = {
                Button(onClick = { showCreateClass = false; viewModel.createClassroom(name, section, subject) }, shape = CircleShape) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateClass = false }) { Text("Cancel") } }
        )
    }

    if (showLinkParent) {
        var parentEmail by remember { mutableStateOf("") }
        var studentEmail by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showLinkParent = false },
            title = { Text("Link Parent & Student") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = parentEmail, onValueChange = { parentEmail = it }, label = { Text("Parent Email") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = studentEmail, onValueChange = { studentEmail = it }, label = { Text("Student Email") }, shape = RoundedCornerShape(12.dp))
                }
            },
            confirmButton = {
                Button(onClick = { showLinkParent = false; viewModel.linkParentStudent(parentEmail, studentEmail) }, shape = CircleShape) { Text("Link") }
            },
            dismissButton = { TextButton(onClick = { showLinkParent = false }) { Text("Cancel") } }
        )
    }
}
