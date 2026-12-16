package com.smartclass.lms.presentation.grading

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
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
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import com.smartclass.lms.util.FileDownloadHelper
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

data class GradingUiState(
    val isLoading: Boolean = true,
    val assignment: AssignmentDto? = null,
    val submissions: List<SubmissionDto> = emptyList(),
    val currentSubmission: SubmissionDto? = null,
    val commentBank: List<CommentBankEntryDto> = emptyList(),
    val statusFilter: String? = null,
    val feedbackMessage: String? = null
)

@HiltViewModel
class GradingViewModel @Inject constructor(
    private val api: SmartClassApi,
    private val fileDownloadHelper: FileDownloadHelper
) : ViewModel() {

    private val _uiState = MutableStateFlow(GradingUiState())
    val uiState: StateFlow<GradingUiState> = _uiState.asStateFlow()

    fun loadSubmissions(courseId: String, assignmentId: String, statusFilter: String? = null) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, statusFilter = statusFilter)
            val assignment = runCatching { api.getAssignment(courseId, assignmentId) }.getOrNull()
            val subs = runCatching { api.listSubmissions(courseId, assignmentId, statusFilter) }.getOrDefault(emptyList())
            val bank = runCatching { api.listCommentBank(courseId) }.getOrDefault(emptyList())
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                assignment = assignment ?: _uiState.value.assignment,
                submissions = subs,
                commentBank = bank,
                currentSubmission = subs.firstOrNull()
            )
        }
    }

    fun selectSubmission(submissionId: String) {
        viewModelScope.launch {
            runCatching { api.getSubmissionById(submissionId) }
                .onSuccess { _uiState.value = _uiState.value.copy(currentSubmission = it) }
        }
    }

    fun navigateRelative(delta: Int) {
        val list = _uiState.value.submissions
        val curId = _uiState.value.currentSubmission?.id ?: return
        val idx = list.indexOfFirst { it.id == curId }
        val nextIdx = idx + delta
        if (nextIdx in list.indices) {
            selectSubmission(list[nextIdx].id)
        }
    }

    fun saveGrade(
        submissionId: String,
        points: Double?,
        isExcused: Boolean,
        reason: String?,
        rubricScores: List<RubricScoreInput>? = null
    ) {
        viewModelScope.launch {
            runCatching {
                api.enterGrade(
                    submissionId,
                    EnterGradeRequest(
                        earnedPoints = points,
                        isExcused = isExcused,
                        changeReason = reason?.ifBlank { null },
                        rubricScores = rubricScores?.ifEmpty { null }
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Grade saved")
                selectSubmission(submissionId)
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Error: ${it.toReadableMessage()}")
            }
        }
    }

    fun downloadAttachment(fileObjectId: String, fileName: String) {
        viewModelScope.launch {
            fileDownloadHelper.downloadAndOpenAttachment(fileObjectId, fileName)
                .onSuccess { msg ->
                    _uiState.value = _uiState.value.copy(feedbackMessage = msg)
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Download error: ${it.localizedMessage}")
                }
        }
    }

    fun returnWork(submissionId: String, withoutGrade: Boolean) {
        viewModelScope.launch {
            runCatching { api.returnSubmission(submissionId, ReturnSubmissionRequest(withoutGrade)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Returned to student")
                    selectSubmission(submissionId)
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Cannot return: ${it.toReadableMessage()}")
                }
        }
    }

    fun addPrivateComment(submissionId: String, content: String) {
        viewModelScope.launch {
            runCatching { api.addPrivateComment(submissionId, CreateCommentRequest(content)) }
                .onSuccess { selectSubmission(submissionId) }
        }
    }

    fun addToCommentBank(courseId: String, content: String) {
        viewModelScope.launch {
            runCatching { api.addCommentBank(courseId, CreateCommentRequest(content)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        commentBank = listOf(it) + _uiState.value.commentBank,
                        feedbackMessage = "Added to comment bank"
                    )
                }
        }
    }

    fun runSimilarityCheck(submissionId: String) {
        viewModelScope.launch {
            runCatching { api.analyzeSimilarity(submissionId) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        feedbackMessage = "Advisory similarity score: ${it["topAdvisoryScorePercent"] ?: "0"}% (teacher review required)"
                    )
                    selectSubmission(submissionId)
                }
        }
    }

    fun grantDeadlineExtension(
        courseId: String,
        assignmentId: String,
        studentId: String,
        extendedDueIso: String,
        reason: String
    ) {
        viewModelScope.launch {
            runCatching {
                api.grantAssignmentExtension(
                    courseId,
                    assignmentId,
                    GrantExtensionRequest(
                        studentId = studentId,
                        extendedDueAt = extendedDueIso,
                        reason = reason.ifBlank { null }
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Deadline extension granted")
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Extension error: ${it.toReadableMessage()}")
            }
        }
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedbackMessage = null)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TeacherGradingScreen(
    courseId: String,
    assignmentId: String,
    uiState: GradingUiState,
    viewModel: GradingViewModel,
    onBack: () -> Unit
) {
    LaunchedEffect(courseId, assignmentId) {
        viewModel.loadSubmissions(courseId, assignmentId)
    }

    val ext = LocalScholarisColors.current
    val courseTheme = remember(courseId) { classroomCourseTheme(courseId) }
    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(uiState.feedbackMessage) {
        uiState.feedbackMessage?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearFeedback()
        }
    }

    var selectedTab by remember { mutableIntStateOf(0) } // 0 = Student work, 1 = Instructions
    var gradeText by remember(uiState.currentSubmission?.id) {
        mutableStateOf(uiState.currentSubmission?.grade?.earnedPoints?.toString().orEmpty())
    }
    var isExcused by remember(uiState.currentSubmission?.id) {
        mutableStateOf(uiState.currentSubmission?.grade?.isExcused == true)
    }
    var changeReason by remember(uiState.currentSubmission?.id) { mutableStateOf("") }
    var commentText by remember { mutableStateOf("") }
    var rubricInputs by remember(uiState.currentSubmission?.id) { mutableStateOf<Map<String, Double>>(emptyMap()) }
    var showCommentBank by remember { mutableStateOf(false) }
    var showExtensionDialog by remember { mutableStateOf(false) }

    val turnedInCount = remember(uiState.submissions) {
        uiState.submissions.count { it.status == "SUBMITTED" || it.status == "TO_REVIEW" }
    }
    val gradedCount = remember(uiState.submissions) {
        uiState.submissions.count { it.status == "GRADED" || it.status == "RETURNED" }
    }
    val assignedOrMissingCount = remember(uiState.submissions) {
        uiState.submissions.count { it.status == "ASSIGNED" || it.status == "MISSING" || it.status == "DRAFT" }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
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
                        Column(Modifier.weight(1f)) {
                            Text(
                                "Teacher Review",
                                style = MaterialTheme.typography.labelSmall,
                                color = courseTheme.primary
                            )
                            Text(
                                uiState.assignment?.title ?: "Assignment",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        StatusChip("${uiState.submissions.size} total", mono = true)
                    }
                }
                TabRow(selectedTabIndex = selectedTab, containerColor = MaterialTheme.colorScheme.surface) {
                    Tab(
                        selected = selectedTab == 0,
                        onClick = { selectedTab = 0 },
                        text = { Text("Student work") }
                    )
                    Tab(
                        selected = selectedTab == 1,
                        onClick = { selectedTab = 1 },
                        text = { Text("Instructions") }
                    )
                }
            }
        }
    ) { padding ->
        if (selectedTab == 1) {
            val a = uiState.assignment
            if (a == null) {
                Box(Modifier.padding(padding)) { LoadingView("Loading instructions...") }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        Text(
                            a.title,
                            style = MaterialTheme.typography.headlineSmall,
                            color = courseTheme.primary
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            buildString {
                                append(a.points?.let { "${it.toInt()} points" } ?: "Ungraded")
                                if (a.dueAt != null) append(" · ${formatFriendlyDue(a.dueAt)}")
                            },
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(8.dp))
                        HorizontalDivider(color = courseTheme.primary, thickness = 1.5.dp)
                    }
                    if (!a.instructions.isNullOrBlank()) {
                        item { Text(a.instructions, style = MaterialTheme.typography.bodyLarge) }
                    }
                    if (a.attachments.isNotEmpty()) {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Attachments", style = MaterialTheme.typography.titleSmall)
                                a.attachments.forEach { att ->
                                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                        Row(
                                            modifier = Modifier.padding(12.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(Icons.Default.Description, null, tint = courseTheme.primary)
                                            Text(att.displayName ?: att.url ?: att.attachmentType)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            // Google Classroom 3-column summary counters (Turned in | Assigned | Graded)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(MaterialTheme.colorScheme.surfaceContainerLow)
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                SummaryCountBlock("$turnedInCount", "Turned in", courseTheme.primary)
                SummaryCountBlock("$assignedOrMissingCount", "Assigned", MaterialTheme.colorScheme.onSurfaceVariant)
                SummaryCountBlock("$gradedCount", "Graded", ext.success)
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

            Row(
                modifier = Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(null to "All", "SUBMITTED" to "Turned in", "MISSING" to "Missing", "GRADED" to "Graded", "RETURNED" to "Returned")
                    .forEach { (st, label) ->
                        FilterChip(
                            selected = uiState.statusFilter == st,
                            onClick = { viewModel.loadSubmissions(courseId, assignmentId, st) },
                            label = { Text(label) }
                        )
                    }
            }

            if (uiState.isLoading && uiState.submissions.isEmpty()) {
                LoadingView("Loading student work...")
            } else {
                val sub = uiState.currentSubmission
                if (sub == null) {
                    EmptyStateView("No submissions match filter", "Students who turn in work will appear here for grading.")
                } else {
                    // Quick horizontal student switcher chips (Google Classroom roster quick-jump)
                    Row(
                        modifier = Modifier
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp, vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        uiState.submissions.forEach { item ->
                            val isSelected = item.id == sub.id
                            FilterChip(
                                selected = isSelected,
                                onClick = { viewModel.selectSubmission(item.id) },
                                label = {
                                    Text(
                                        item.student?.displayName?.substringBefore(' ') ?: "Student",
                                        maxLines = 1
                                    )
                                }
                            )
                        }
                    }

                    val curIdx = uiState.submissions.indexOfFirst { it.id == sub.id }
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp, vertical = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        // Student Switcher Card
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                IconButton(
                                    onClick = { viewModel.navigateRelative(-1) },
                                    enabled = curIdx > 0
                                ) {
                                    Icon(Icons.Default.ChevronLeft, "Previous student")
                                }
                                ScholarisAvatar(
                                    name = sub.student?.displayName ?: "Student",
                                    modifier = Modifier.size(38.dp),
                                    containerColor = courseTheme.primary
                                )
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        sub.student?.displayName ?: "Student",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        "Student ${if (curIdx >= 0) curIdx + 1 else 1} of ${uiState.submissions.size}",
                                        style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                StatusChip(
                                    text = sub.status,
                                    isPositive = sub.status == "RETURNED" || sub.status == "GRADED",
                                    isError = sub.status == "MISSING"
                                )
                                IconButton(
                                    onClick = { viewModel.navigateRelative(1) },
                                    enabled = curIdx in 0 until uiState.submissions.lastIndex
                                ) {
                                    Icon(Icons.Default.ChevronRight, "Next student")
                                }
                            }
                        }

                        if (!sub.textResponse.isNullOrBlank()) {
                            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("Submitted Response", style = MaterialTheme.typography.labelLarge, color = courseTheme.primary)
                                    Text(sub.textResponse, style = MaterialTheme.typography.bodyMedium)
                                }
                            }
                        }

                        if (sub.attachments.isNotEmpty()) {
                            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text("Submitted Files (${sub.attachments.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                    sub.attachments.forEach { att ->
                                        val label = att.fileObject?.originalName ?: att.fileObjectId
                                        OutlinedButton(
                                            onClick = { viewModel.downloadAttachment(att.fileObjectId, label) },
                                            shape = RoundedCornerShape(10.dp),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Icon(Icons.Default.Download, null, Modifier.size(18.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                    }
                                }
                            }
                        }

                        uiState.assignment?.rubric?.let { rubric ->
                            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text("Rubric: ${rubric.title}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                    rubric.criteria.forEach { crit ->
                                        val cid = crit.id ?: crit.title
                                        Text("${crit.title} (Max ${crit.maxPoints} pts)", style = MaterialTheme.typography.labelLarge)
                                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            crit.levels.forEach { lvl ->
                                                FilterChip(
                                                    selected = rubricInputs[cid] == lvl.points,
                                                    onClick = {
                                                        val updated = rubricInputs + (cid to lvl.points)
                                                        rubricInputs = updated
                                                        gradeText = updated.values.sum().toString()
                                                    },
                                                    label = { Text("${lvl.title} (${lvl.points})") }
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("Grade & Return", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                    OutlinedButton(onClick = { viewModel.runSimilarityCheck(sub.id) }, shape = CircleShape) {
                                        Icon(Icons.Default.Compare, null, Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Originality")
                                    }
                                }

                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(
                                        value = gradeText,
                                        onValueChange = { gradeText = it },
                                        label = {
                                            Text("Points${uiState.assignment?.points?.let { " / ${it.toInt()}" } ?: ""}")
                                        },
                                        textStyle = MaterialTheme.typography.titleMedium.copy(
                                            fontFamily = FontFamily.Monospace,
                                            fontFeatureSettings = "tnum"
                                        ),
                                        singleLine = true,
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.weight(1f)
                                    )
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Checkbox(checked = isExcused, onCheckedChange = { isExcused = it })
                                        Text("Excused", style = MaterialTheme.typography.bodyMedium)
                                    }
                                }

                                OutlinedTextField(
                                    value = changeReason,
                                    onValueChange = { changeReason = it },
                                    label = { Text("Grade audit note (optional)") },
                                    singleLine = true,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.fillMaxWidth()
                                )

                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = {
                                            val rubricPayload = rubricInputs.map { (critId, pts) ->
                                                RubricScoreInput(criterionId = critId, score = pts)
                                            }
                                            viewModel.saveGrade(sub.id, gradeText.toDoubleOrNull(), isExcused, changeReason, rubricPayload)
                                        },
                                        shape = CircleShape,
                                        modifier = Modifier.weight(1f)
                                    ) { Text("Save grade") }
                                    Button(
                                        onClick = { viewModel.returnWork(sub.id, withoutGrade = false) },
                                        shape = CircleShape,
                                        modifier = Modifier.weight(1f)
                                    ) { Text("Return") }
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    TextButton(onClick = { viewModel.returnWork(sub.id, withoutGrade = true) }) {
                                        Text("Return without grade")
                                    }
                                    TextButton(onClick = { showExtensionDialog = true }) {
                                        Icon(Icons.Default.MoreTime, null, Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Extend deadline")
                                    }
                                }
                            }
                        }

                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("Private comments", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                    TextButton(onClick = { showCommentBank = true }) { Text("Comment bank") }
                                }
                                sub.comments.forEach { c ->
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("${c.authorName ?: "User"}:", style = MaterialTheme.typography.labelMedium, color = courseTheme.primary)
                                        Text(c.content, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = commentText,
                                        onValueChange = { commentText = it },
                                        placeholder = { Text("Add private comment...") },
                                        singleLine = true,
                                        shape = CircleShape,
                                        modifier = Modifier.weight(1f)
                                    )
                                    IconButton(onClick = {
                                        if (commentText.isNotBlank()) {
                                            viewModel.addPrivateComment(sub.id, commentText)
                                            commentText = ""
                                        }
                                    }) {
                                        Icon(Icons.AutoMirrored.Filled.Send, "Send feedback", tint = courseTheme.primary)
                                    }
                                }
                            }
                        }
                    }

                    if (showCommentBank) {
                        AlertDialog(
                            onDismissRequest = { showCommentBank = false },
                            title = { Text("Comment bank") },
                            text = {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (uiState.commentBank.isEmpty()) {
                                        Text("No reusable comments yet.")
                                    }
                                    uiState.commentBank.forEach { entry ->
                                        ScholarisCard(
                                            modifier = Modifier.fillMaxWidth(),
                                            onClick = {
                                                commentText = entry.content
                                                showCommentBank = false
                                            }
                                        ) {
                                            Text(entry.content, modifier = Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium)
                                        }
                                    }
                                }
                            },
                            confirmButton = {
                                if (commentText.isNotBlank()) {
                                    TextButton(onClick = {
                                        viewModel.addToCommentBank(courseId, commentText)
                                        showCommentBank = false
                                    }) { Text("Save current to bank") }
                                }
                            },
                            dismissButton = { TextButton(onClick = { showCommentBank = false }) { Text("Close") } }
                        )
                    }

                    if (showExtensionDialog) {
                        val dateState = rememberDatePickerState()
                        var extReason by remember { mutableStateOf("") }
                        DatePickerDialog(
                            onDismissRequest = { showExtensionDialog = false },
                            confirmButton = {
                                TextButton(
                                    onClick = {
                                        val millis = dateState.selectedDateMillis
                                        if (millis != null) {
                                            val iso = java.time.Instant.ofEpochMilli(millis)
                                                .atZone(java.time.ZoneOffset.UTC)
                                                .toLocalDate()
                                                .atTime(23, 59)
                                                .atZone(java.time.ZoneId.systemDefault())
                                                .toInstant()
                                                .toString()
                                            viewModel.grantDeadlineExtension(
                                                courseId = courseId,
                                                assignmentId = assignmentId,
                                                studentId = sub.studentId,
                                                extendedDueIso = iso,
                                                reason = extReason
                                            )
                                            showExtensionDialog = false
                                        }
                                    },
                                    enabled = dateState.selectedDateMillis != null
                                ) { Text("Grant Extension") }
                            },
                            dismissButton = {
                                TextButton(onClick = { showExtensionDialog = false }) { Text("Cancel") }
                            }
                        ) {
                            Column {
                                DatePicker(state = dateState)
                                OutlinedTextField(
                                    value = extReason,
                                    onValueChange = { extReason = it },
                                    label = { Text("Reason (optional)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SummaryCountBlock(count: String, label: String, color: Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = count,
            style = MaterialTheme.typography.headlineSmall.copy(fontFeatureSettings = "tnum"),
            color = color
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}
