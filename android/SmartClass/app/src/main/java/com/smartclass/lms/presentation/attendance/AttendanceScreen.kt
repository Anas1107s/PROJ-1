package com.smartclass.lms.presentation.attendance

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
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
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.LocalDate
import javax.inject.Inject

data class AttendanceUiState(
    val isLoading: Boolean = true,
    val sessions: List<AttendanceSessionDto> = emptyList(),
    val students: List<MemberDto> = emptyList(),
    val mySummary: AttendanceSummaryDto? = null,
    val feedbackMessage: String? = null
)

@HiltViewModel
class AttendanceViewModel @Inject constructor(
    private val api: SmartClassApi
) : ViewModel() {

    private val _uiState = MutableStateFlow(AttendanceUiState())
    val uiState: StateFlow<AttendanceUiState> = _uiState.asStateFlow()

    fun load(courseId: String, isTeacher: Boolean) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val sessions = runCatching { api.listAttendanceSessions(courseId) }.getOrDefault(emptyList())
            val students = if (isTeacher) runCatching { api.listMembers(courseId).students }.getOrDefault(emptyList()) else emptyList()
            val summary = if (!isTeacher) runCatching { api.getMyAttendanceSummary(courseId) }.getOrNull() else null
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                sessions = sessions,
                students = students,
                mySummary = summary
            )
        }
    }

    fun createSessionAndMarkAllPresent(courseId: String, title: String) {
        viewModelScope.launch {
            runCatching {
                val created = api.createAttendanceSession(
                    courseId,
                    CreateAttendanceSessionRequest(
                        title = title.trim().ifBlank { null },
                        sessionDate = LocalDate.now().toString()
                    )
                )
                val students = _uiState.value.students
                if (students.isNotEmpty()) {
                    api.recordAttendance(
                        created.id,
                        RecordAttendanceRequest(
                            students.map { AttendanceRecordInputDto(studentId = it.userId, status = "PRESENT") }
                        )
                    )
                }
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Attendance session created")
                load(courseId, true)
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage("Failed to create attendance"))
            }
        }
    }

    fun updateRecord(courseId: String, sessionId: String, studentId: String, status: String) {
        viewModelScope.launch {
            runCatching {
                api.recordAttendance(
                    sessionId,
                    RecordAttendanceRequest(listOf(AttendanceRecordInputDto(studentId = studentId, status = status)))
                )
            }.onSuccess { load(courseId, true) }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage("Failed to update attendance"))
                }
        }
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedbackMessage = null)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendanceScreen(
    courseId: String,
    isTeacher: Boolean,
    uiState: AttendanceUiState,
    viewModel: AttendanceViewModel,
    onBack: () -> Unit
) {
    LaunchedEffect(courseId) { viewModel.load(courseId, isTeacher) }
    var showCreate by remember { mutableStateOf(false) }
    val ext = LocalScholarisColors.current
    val courseTheme = remember(courseId) { classroomCourseTheme(courseId) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 1.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                        Text("Attendance", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium)
                    }
                    if (isTeacher) {
                        FilledTonalButton(onClick = { showCreate = true }, shape = CircleShape) {
                            Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Take roll")
                        }
                    }
                }
            }
        }
    ) { padding ->
        if (uiState.isLoading) {
            Box(Modifier.padding(padding)) { LoadingView("Loading attendance...") }
            return@Scaffold
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            uiState.mySummary?.let { s ->
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ScholarisStatCard(
                            label = "Attendance",
                            value = "${s.attendanceRatePercent.toInt()}%",
                            subtitle = "${s.present} present",
                            valueColor = ext.success,
                            modifier = Modifier.weight(1f)
                        )
                        ScholarisStatCard(
                            label = "Late",
                            value = "${s.late}",
                            subtitle = "Sessions",
                            valueColor = ext.warning,
                            modifier = Modifier.weight(1f)
                        )
                        ScholarisStatCard(
                            label = "Absent",
                            value = "${s.absent}",
                            subtitle = "${s.excused} excused",
                            valueColor = MaterialTheme.colorScheme.error,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            if (uiState.sessions.isEmpty()) {
                item {
                    EmptyStateView(
                        "No attendance sessions yet",
                        if (isTeacher) "Tap 'Take roll' to start today's attendance sheet." else "Your class attendance log appears here."
                    )
                }
            } else {
                items(uiState.sessions, key = { it.id }) { session ->
                    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(session.title ?: "Class Session", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                StatusChip(session.sessionDate, mono = true)
                            }
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            if (isTeacher) {
                                uiState.students.forEach { st ->
                                    val recStatus = session.records.find { it.studentId == st.userId }?.status ?: "UNMARKED"
                                    Row(
                                        Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(
                                            modifier = Modifier.weight(1f),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            ScholarisAvatar(
                                                name = st.displayName ?: "S",
                                                modifier = Modifier.size(30.dp),
                                                containerColor = courseTheme.primary
                                            )
                                            Text(st.displayName ?: "Student", style = MaterialTheme.typography.bodyMedium)
                                        }
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                            listOf("PRESENT" to "P", "LATE" to "L", "ABSENT" to "A").forEach { (stVal, lbl) ->
                                                FilterChip(
                                                    selected = recStatus == stVal,
                                                    onClick = { viewModel.updateRecord(courseId, session.id, st.userId, stVal) },
                                                    label = { Text(lbl) }
                                                )
                                            }
                                        }
                                    }
                                }
                            } else {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    session.records.forEach { rec ->
                                        StatusChip(rec.status, isPositive = rec.status == "PRESENT", isError = rec.status == "ABSENT", isWarning = rec.status == "LATE")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        var title by remember { mutableStateOf("Lecture Roll") }
        AlertDialog(
            onDismissRequest = { showCreate = false },
            title = { Text("New attendance session") },
            text = {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Session title") },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showCreate = false
                        viewModel.createSessionAndMarkAllPresent(courseId, title)
                    },
                    shape = CircleShape
                ) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreate = false }) { Text("Cancel") } }
        )
    }
}
