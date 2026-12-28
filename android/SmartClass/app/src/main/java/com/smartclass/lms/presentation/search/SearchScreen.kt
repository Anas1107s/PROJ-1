package com.smartclass.lms.presentation.search

import androidx.compose.foundation.background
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.AdminSearchResponseDto
import com.smartclass.lms.data.api.dto.SearchResponseDto
import com.smartclass.lms.data.api.dto.TeacherSearchResponseDto
import com.smartclass.lms.data.repository.AuthRepository
import com.smartclass.lms.presentation.common.*
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class SearchViewModel @Inject constructor(
    private val api: SmartClassApi,
    private val authRepository: AuthRepository
) : ViewModel() {
    val activeRoleMode: MutableStateFlow<String> = MutableStateFlow(resolveMode())
    val filter = MutableStateFlow("all")
    val results = MutableStateFlow(SearchResponseDto())
    val teacherResults = MutableStateFlow(TeacherSearchResponseDto())
    val adminResults = MutableStateFlow(AdminSearchResponseDto())
    val isSearching = MutableStateFlow(false)
    private var searchJob: Job? = null
    private var lastQuery = ""

    private fun resolveMode(): String {
        val roles = authRepository.getActiveSession()?.roles.orEmpty().map { it.uppercase() }.toSet()
        return when {
            "ADMIN" in roles -> "ADMIN"
            "TEACHER" in roles || "CO_TEACHER" in roles -> "TEACHER"
            else -> "GENERAL"
        }
    }

    fun setFilter(newFilter: String) {
        filter.value = newFilter
        if (lastQuery.trim().length >= 2) {
            search(lastQuery)
        }
    }

    fun search(query: String) {
        lastQuery = query
        activeRoleMode.value = resolveMode()
        searchJob?.cancel()
        val trimmed = query.trim()
        if (trimmed.length < 2) {
            isSearching.value = false
            results.value = SearchResponseDto()
            teacherResults.value = TeacherSearchResponseDto()
            adminResults.value = AdminSearchResponseDto()
            return
        }
        searchJob = viewModelScope.launch {
            delay(220)
            isSearching.value = true
            when (activeRoleMode.value) {
                "ADMIN" -> {
                    adminResults.value = runCatching {
                        api.adminSearch(trimmed, type = filter.value, limit = 15)
                    }.getOrDefault(AdminSearchResponseDto())
                }
                "TEACHER" -> {
                    teacherResults.value = runCatching {
                        api.teacherSearch(trimmed, type = filter.value, limit = 15)
                    }.getOrDefault(TeacherSearchResponseDto())
                }
                else -> {
                    results.value = runCatching {
                        api.search(trimmed, type = if (filter.value == "all") null else filter.value)
                    }.getOrDefault(SearchResponseDto())
                }
            }
            isSearching.value = false
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GlobalSearchScreen(
    viewModel: SearchViewModel,
    onOpenClass: (String) -> Unit,
    onOpenAssignment: (String, String) -> Unit,
    onBack: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    val mode by viewModel.activeRoleMode.collectAsState()
    val currentFilter by viewModel.filter.collectAsState()
    val results by viewModel.results.collectAsState()
    val teacherRes by viewModel.teacherResults.collectAsState()
    val adminRes by viewModel.adminResults.collectAsState()
    val isSearching by viewModel.isSearching.collectAsState()
    val s = LocalAppStrings.current

    val placeholderText = when (mode) {
        "ADMIN" -> s.searchAdminPlaceholder
        "TEACHER" -> s.searchTeacherPlaceholder
        else -> "${s.search} ${s.classes}, ${s.assignments}..."
    }
    val filterOptions = when (mode) {
        "ADMIN" -> listOf(
            "all" to s.all,
            "students" to s.students,
            "teachers" to s.teachers,
            "financials" to s.financials,
            "classrooms" to s.classes,
            "parents" to s.parents
        )
        "TEACHER" -> listOf(
            "all" to s.all,
            "students" to s.students,
            "assignments" to s.assignments,
            "marks" to s.marks
        )
        else -> listOf(
            "all" to s.all,
            "classes" to s.classes,
            "assignments" to s.assignments,
            "announcements" to s.notifications
        )
    }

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
                        when (mode) {
                            "ADMIN" -> "${s.roleAdmin} · ${s.search}"
                            "TEACHER" -> "${s.roleTeacher} · ${s.search}"
                            else -> s.search
                        },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).padding(16.dp)) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it; viewModel.search(it) },
                placeholder = { Text(placeholderText) },
                leadingIcon = { Icon(Icons.Default.Search, null) },
                trailingIcon = {
                    if (query.isNotEmpty()) {
                        IconButton(onClick = { query = ""; viewModel.search("") }) {
                            Icon(Icons.Default.Close, "Clear")
                        }
                    }
                },
                singleLine = true,
                shape = CircleShape,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                    unfocusedContainerColor = MaterialTheme.colorScheme.surface
                ),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                filterOptions.forEach { (key, label) ->
                    FilterChip(
                        selected = currentFilter == key,
                        onClick = { viewModel.setFilter(key) },
                        label = { Text(label) }
                    )
                }
            }
            Spacer(Modifier.height(12.dp))

            when (mode) {
                "ADMIN" -> {
                    if (query.trim().length >= 2 && !isSearching && adminRes.totalMatches == 0) {
                        EmptyStateView("No matching records", "Try searching by name, email, class code, or finance title.")
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (adminRes.totalMatches > 0) {
                                item {
                                    Text(
                                        "${adminRes.totalMatches} matches · ${adminRes.latencyMs}ms${if (adminRes.cached) " (cached)" else ""}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            if (adminRes.students.isNotEmpty()) {
                                item { Text(s.students, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(adminRes.students) { u ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            ScholarisAvatar(name = u.displayName, modifier = Modifier.size(36.dp))
                                            Column(Modifier.weight(1f)) {
                                                Text(u.displayName, style = MaterialTheme.typography.titleSmall)
                                                Text("${u.email} · ${u.classNames.joinToString(", ").ifBlank { "No classes" }}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                            StatusChip(if (u.isActive) u.approvalStatus else "SUSPENDED", isPositive = u.isActive && u.approvalStatus == "APPROVED")
                                        }
                                    }
                                }
                            }
                            if (adminRes.teachers.isNotEmpty()) {
                                item { Text(s.teachers, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(adminRes.teachers) { u ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            ScholarisAvatar(name = u.displayName, modifier = Modifier.size(36.dp))
                                            Column(Modifier.weight(1f)) {
                                                Text(u.displayName, style = MaterialTheme.typography.titleSmall)
                                                Text("${u.email} · ${u.classNames.joinToString(", ").ifBlank { "No classes" }}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                            StatusChip(if (u.isActive) u.approvalStatus else "SUSPENDED", isPositive = u.isActive && u.approvalStatus == "APPROVED")
                                        }
                                    }
                                }
                            }
                            if (adminRes.parents.isNotEmpty()) {
                                item { Text(s.parents, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(adminRes.parents) { u ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            ScholarisAvatar(name = u.displayName, modifier = Modifier.size(36.dp))
                                            Column(Modifier.weight(1f)) {
                                                Text(u.displayName, style = MaterialTheme.typography.titleSmall)
                                                Text(u.email, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                    }
                                }
                            }
                            if (adminRes.financials.isNotEmpty()) {
                                item { Text(s.financialRecords, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(adminRes.financials) { f ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                            Column(Modifier.weight(1f)) {
                                                Text(f.title, style = MaterialTheme.typography.titleSmall)
                                                Text(
                                                    "${f.recordType.replace('_', ' ')}${f.userName?.let { " · $it" }.orEmpty()}${f.referenceNumber?.let { " · #$it" }.orEmpty()}",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                            Column(horizontalAlignment = Alignment.End) {
                                                Text(formatRupee(f.amount), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                                StatusChip(f.status, isPositive = f.status == "PAID", isWarning = f.status == "PENDING", isError = f.status == "OVERDUE")
                                            }
                                        }
                                    }
                                }
                            }
                            if (adminRes.classrooms.isNotEmpty()) {
                                item { Text(s.classrooms, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(adminRes.classrooms) { c ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenClass(c.id) }) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            Icon(Icons.Default.School, null, tint = MaterialTheme.colorScheme.primary)
                                            Column(Modifier.weight(1f)) {
                                                Text(c.name, style = MaterialTheme.typography.titleSmall)
                                                Text(listOfNotNull(c.subject, c.section, c.classCode?.let { "Code: $it" }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                "TEACHER" -> {
                    if (query.trim().length >= 2 && !isSearching && teacherRes.totalMatches == 0) {
                        EmptyStateView("No results in your classes", "Search students, assignments, or marks.")
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (teacherRes.totalMatches > 0) {
                                item {
                                    Text(
                                        "${teacherRes.totalMatches} matches · ${teacherRes.latencyMs}ms${if (teacherRes.cached) " (cached)" else ""}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            if (teacherRes.students.isNotEmpty()) {
                                item { Text(s.students, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(teacherRes.students) { st ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = { st.courseIds.firstOrNull()?.let(onOpenClass) }) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            ScholarisAvatar(name = st.displayName, modifier = Modifier.size(36.dp))
                                            Column(Modifier.weight(1f)) {
                                                Text(st.displayName, style = MaterialTheme.typography.titleSmall)
                                                Text("${st.email} · ${st.courseNames.joinToString(", ")}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                            StatusChip("${st.averageScorePercent}%", isPositive = st.missingAssignments == 0, isError = st.missingAssignments > 0)
                                        }
                                    }
                                }
                            }
                            if (teacherRes.assignments.isNotEmpty()) {
                                item { Text(s.assignments, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(teacherRes.assignments) { a ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenAssignment(a.courseId, a.assignmentId) }) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            Icon(Icons.AutoMirrored.Filled.Assignment, null, tint = MaterialTheme.colorScheme.primary)
                                            Column(Modifier.weight(1f)) {
                                                Text(a.title, style = MaterialTheme.typography.titleSmall)
                                                Text("${a.courseName} · ${a.submittedCount}/${a.totalStudents} submitted", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                            StatusChip(a.status)
                                        }
                                    }
                                }
                            }
                            if (teacherRes.marks.isNotEmpty()) {
                                item { Text(s.marks, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(teacherRes.marks) { m ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenAssignment(m.courseId, m.assignmentId) }) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                            Column(Modifier.weight(1f)) {
                                                Text("${m.studentName} · ${m.assignmentTitle}", style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                Text("${m.courseName} · ${m.status}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                            Surface(shape = RoundedCornerShape(8.dp), color = MaterialTheme.colorScheme.primaryContainer) {
                                                Text(
                                                    if (m.earnedPoints != null) "${m.earnedPoints}/${m.possiblePoints?.toInt() ?: "-"}" else "Ungraded",
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                                    style = MaterialTheme.typography.labelMedium,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                else -> {
                    val total = results.classes.size + results.classwork.size + results.announcements.size + results.topics.size
                    if (query.trim().length >= 2 && !isSearching && total == 0) {
                        EmptyStateView("No results found", "Only content from your classes appears here.")
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (results.classes.isNotEmpty()) {
                                item { Text("Classes", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(results.classes) { c ->
                                    val theme = classroomCourseTheme(c.id, c.subject)
                                    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenClass(c.id) }) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            Box(Modifier.size(38.dp).clip(CircleShape).background(theme.primary), contentAlignment = Alignment.Center) {
                                                Icon(Icons.Default.School, null, tint = Color.White, modifier = Modifier.size(18.dp))
                                            }
                                            Column(Modifier.weight(1f)) {
                                                Text(c.name, style = MaterialTheme.typography.titleSmall)
                                                c.subject?.takeIf { it.isNotBlank() }?.let {
                                                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            if (results.classwork.isNotEmpty()) {
                                item { Text("Classwork", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(results.classwork) { a ->
                                    val theme = classroomCourseTheme(a.courseId)
                                    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenAssignment(a.courseId, a.id) }) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            Box(Modifier.size(38.dp).clip(CircleShape).background(theme.primary), contentAlignment = Alignment.Center) {
                                                Icon(Icons.AutoMirrored.Filled.Assignment, null, tint = Color.White, modifier = Modifier.size(18.dp))
                                            }
                                            Column(Modifier.weight(1f)) {
                                                Text(a.title, style = MaterialTheme.typography.titleSmall)
                                                Text(a.type, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                    }
                                }
                            }
                            if (results.announcements.isNotEmpty()) {
                                item { Text("Announcements", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary) }
                                items(results.announcements) { an ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenClass(an.courseId) }) {
                                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                            Box(Modifier.size(38.dp).clip(CircleShape).background(MaterialTheme.colorScheme.secondaryContainer), contentAlignment = Alignment.Center) {
                                                Icon(Icons.Default.Campaign, null, tint = MaterialTheme.colorScheme.onSecondaryContainer, modifier = Modifier.size(18.dp))
                                            }
                                            Text(an.content, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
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
}
