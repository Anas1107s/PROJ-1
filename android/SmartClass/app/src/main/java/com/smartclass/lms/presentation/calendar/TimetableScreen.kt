package com.smartclass.lms.presentation.calendar

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.normalizeTime24h
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.presentation.common.*
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.LocalDate
import javax.inject.Inject

data class TimetableUiState(
    val isLoading: Boolean = true,
    val slots: List<TimetableSlotDto> = emptyList(),
    val myCourses: List<CourseDto> = emptyList(),
    val selectedDay: Int = LocalDate.now().dayOfWeek.value % 7,
    val feedbackMessage: String? = null
)

@HiltViewModel
class TimetableViewModel @Inject constructor(
    private val api: SmartClassApi
) : ViewModel() {

    private val _uiState = MutableStateFlow(TimetableUiState())
    val uiState: StateFlow<TimetableUiState> = _uiState.asStateFlow()

    init {
        load()
    }

    fun load() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val slots = runCatching { api.listMyTimetable() }.getOrDefault(emptyList())
            val courses = runCatching { api.listClasses() }.getOrDefault(emptyList())
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                slots = slots,
                myCourses = courses
            )
        }
    }

    fun selectDay(day: Int) {
        _uiState.value = _uiState.value.copy(selectedDay = day)
    }

    fun createSlot(
        courseId: String,
        dayOfWeek: Int,
        startTime: String,
        endTime: String,
        room: String,
        subject: String,
        note: String
    ) {
        val normStart = normalizeTime24h(startTime)
        val normEnd = normalizeTime24h(endTime)
        if (normStart == null || normEnd == null) {
            _uiState.value = _uiState.value.copy(feedbackMessage = "Use 24-hour HH:mm times (e.g. 09:00 and 10:30)")
            return
        }
        if (normStart >= normEnd) {
            _uiState.value = _uiState.value.copy(feedbackMessage = "End time must be after start time")
            return
        }
        viewModelScope.launch {
            runCatching {
                api.createTimetableSlot(
                    courseId,
                    CreateTimetableSlotRequest(
                        dayOfWeek = dayOfWeek,
                        startTime = normStart,
                        endTime = normEnd,
                        room = room.trim().ifBlank { null },
                        subject = subject.trim().ifBlank { null },
                        note = note.trim().ifBlank { null }
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Schedule slot added")
                load()
            }.onFailure { err ->
                val msg = if (err is retrofit2.HttpException && err.code() == 409) {
                    err.toReadableMessage("Schedule conflict detected with another teacher or room slot!")
                } else {
                    "Failed: ${err.toReadableMessage()}"
                }
                _uiState.value = _uiState.value.copy(feedbackMessage = msg)
            }
        }
    }

    fun updateSlotStatus(slotId: String, status: String, note: String?) {
        viewModelScope.launch {
            runCatching {
                api.updateTimetableSlot(
                    slotId,
                    UpdateTimetableSlotRequest(status = status, note = note?.trim()?.ifBlank { null })
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Updated slot to $status")
                load()
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Update failed: ${it.toReadableMessage()}")
            }
        }
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedbackMessage = null)
    }
}

private val DAY_LABELS = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimetableScreen(
    viewModel: TimetableViewModel,
    isTeacher: Boolean,
    onOpenClass: (String) -> Unit,
    onBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    var showAddDialog by remember { mutableStateOf(false) }

    LaunchedEffect(uiState.feedbackMessage) {
        uiState.feedbackMessage?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearFeedback()
        }
    }

    val daySlots = remember(uiState.slots, uiState.selectedDay) {
        uiState.slots.filter { it.dayOfWeek == uiState.selectedDay }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                title = { Text("Academic Timetable") }
            )
        },
        floatingActionButton = {
            if (isTeacher && uiState.myCourses.isNotEmpty()) {
                FloatingActionButton(
                    onClick = { showAddDialog = true },
                    shape = RoundedCornerShape(16.dp),
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Add timetable slot")
                }
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                DAY_LABELS.forEachIndexed { idx, label ->
                    FilterChip(
                        selected = uiState.selectedDay == idx,
                        onClick = { viewModel.selectDay(idx) },
                        label = { Text(label) }
                    )
                }
            }

            if (uiState.isLoading) {
                LoadingView("Loading weekly timetable...")
            } else if (daySlots.isEmpty()) {
                EmptyStateView(
                    title = "No classes on ${DAY_LABELS[uiState.selectedDay]}",
                    subtitle = if (isTeacher) "Tap + to schedule a weekly class period with automatic room/teacher conflict checking."
                    else "Scheduled classes, rooms, and holiday updates appear here."
                )
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(daySlots, key = { it.id }) { slot ->
                        val canEditSlot = isTeacher && uiState.myCourses.any {
                            it.id == slot.courseId && (it.myRole == "TEACHER" || it.myRole == "CO_TEACHER")
                        }
                        ScholarisCard(
                            modifier = Modifier.fillMaxWidth(),
                            onClick = { onOpenClass(slot.courseId) }
                        ) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        "${slot.startTime} – ${slot.endTime}",
                                        style = MaterialTheme.typography.titleMedium.copy(
                                            fontFamily = FontFamily.Monospace,
                                            fontFeatureSettings = "tnum"
                                        ),
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.Bold
                                    )
                                    StatusChip(
                                        text = slot.status,
                                        isPositive = slot.status == "SCHEDULED",
                                        isWarning = slot.status == "RESCHEDULED",
                                        isError = slot.status == "CANCELLED"
                                    )
                                }
                                Text(
                                    slot.course?.name ?: slot.subject ?: "Class Session",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold
                                )
                                Text(
                                    listOfNotNull(
                                        slot.room?.takeIf { it.isNotBlank() }?.let { "Room $it" },
                                        slot.teacher?.displayName
                                    ).joinToString(" · ").ifBlank { "Scheduled Session" },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                slot.note?.takeIf { it.isNotBlank() }?.let {
                                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.tertiary)
                                }
                                if (canEditSlot) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (slot.status != "CANCELLED") {
                                            OutlinedButton(
                                                onClick = { viewModel.updateSlotStatus(slot.id, "CANCELLED", "Holiday / Cancelled") },
                                                shape = CircleShape
                                            ) { Text("Mark Cancelled") }
                                        } else {
                                            FilledTonalButton(
                                                onClick = { viewModel.updateSlotStatus(slot.id, "SCHEDULED", null) },
                                                shape = CircleShape
                                            ) { Text("Restore") }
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

    if (showAddDialog) {
        val teachable = uiState.myCourses.filter { it.myRole == "TEACHER" || it.myRole == "CO_TEACHER" }
            .ifEmpty { uiState.myCourses }
        var selectedCourseId by remember { mutableStateOf(teachable.firstOrNull()?.id.orEmpty()) }
        var startTime by remember { mutableStateOf("09:00") }
        var endTime by remember { mutableStateOf("10:00") }
        var room by remember { mutableStateOf("") }
        var subject by remember { mutableStateOf("") }
        var note by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = { Text("Add ${DAY_LABELS[uiState.selectedDay]} Class Period") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        teachable.forEach { c ->
                            FilterChip(
                                selected = selectedCourseId == c.id,
                                onClick = { selectedCourseId = c.id },
                                label = { Text(c.name) }
                            )
                        }
                    }
                    OutlinedTextField(value = startTime, onValueChange = { startTime = it }, label = { Text("Start (HH:mm)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = endTime, onValueChange = { endTime = it }, label = { Text("End (HH:mm)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = room, onValueChange = { room = it }, label = { Text("Room / Lab (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = subject, onValueChange = { subject = it }, label = { Text("Subject (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = note, onValueChange = { note = it }, label = { Text("Schedule / holiday note") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (selectedCourseId.isNotBlank()) {
                            viewModel.createSlot(selectedCourseId, uiState.selectedDay, startTime, endTime, room, subject, note)
                            showAddDialog = false
                        }
                    },
                    shape = CircleShape
                ) { Text("Add Slot") }
            },
            dismissButton = { TextButton(onClick = { showAddDialog = false }) { Text("Cancel") } }
        )
    }
}
