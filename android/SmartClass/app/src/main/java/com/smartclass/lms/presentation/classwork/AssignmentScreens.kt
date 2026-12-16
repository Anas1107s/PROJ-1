package com.smartclass.lms.presentation.classwork

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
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
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.BuildConfig
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.db.entity.SubmissionDraftEntity
import com.smartclass.lms.data.repository.LmsRepository
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.AdaptiveContentBox
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import com.smartclass.lms.util.FileDownloadHelper
import com.smartclass.lms.util.SecurityIntegrityChecker
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.UUID
import javax.inject.Inject

data class AssignmentUiState(
    val isLoading: Boolean = true,
    val error: String? = null,
    val assignment: AssignmentDto? = null,
    val submission: SubmissionDto? = null,
    val offlineDraft: SubmissionDraftEntity? = null,
    val topics: List<TopicDto> = emptyList(),
    val rubrics: List<RubricDto> = emptyList(),
    val students: List<MemberDto> = emptyList(),
    val exams: List<ExamDto> = emptyList(),
    val newlyCreatedRubricId: String? = null,
    val classComments: List<CommentDto> = emptyList(),
    val contentHistory: AssignmentHistoryResponseDto? = null,
    val activeMediaTarget: MediaPlayerTarget? = null,
    val conflictState: OfflineConflictState? = null,
    val feedbackMessage: String? = null
)

@HiltViewModel
class AssignmentViewModel @Inject constructor(
    private val api: SmartClassApi,
    private val lmsRepository: LmsRepository,
    private val fileDownloadHelper: FileDownloadHelper
) : ViewModel() {

    private val _uiState = MutableStateFlow(AssignmentUiState())
    val uiState: StateFlow<AssignmentUiState> = _uiState.asStateFlow()

    private var currentCourseId: String? = null
    private var currentAssignmentId: String? = null

    fun loadAssignment(courseId: String, assignmentId: String) {
        currentCourseId = courseId
        currentAssignmentId = assignmentId
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            launch {
                lmsRepository.observeSubmissionDraft(assignmentId).collect { draft ->
                    _uiState.value = _uiState.value.copy(offlineDraft = draft)
                }
            }
            val assignRes = runCatching { api.getAssignment(courseId, assignmentId) }
            val subRes = runCatching { api.getMySubmission(courseId, assignmentId) }
            val classComments = runCatching { api.listAssignmentComments(courseId, assignmentId) }.getOrDefault(emptyList())
            val historyRes = runCatching { api.getAssignmentHistory(courseId, assignmentId) }.getOrNull()
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                assignment = assignRes.getOrNull(),
                submission = subRes.getOrNull(),
                classComments = classComments,
                contentHistory = historyRes,
                error = assignRes.exceptionOrNull()?.localizedMessage
            )
            val draft = _uiState.value.offlineDraft
            if (draft?.syncStatus == "CONFLICT") {
                populateConflictState(courseId, assignmentId, draft.textResponse, parseLocalUris(draft.localFileUrisJson))
            }
        }
    }

    fun loadCreationContext(courseId: String, editAssignmentId: String? = null) {
        viewModelScope.launch {
            val topics = runCatching { api.listTopics(courseId) }.getOrDefault(emptyList())
            val rubrics = runCatching { api.listRubrics(courseId) }.getOrDefault(emptyList())
            val members = runCatching { api.listMembers(courseId) }.getOrNull()
            val exams = runCatching { api.listExams(courseId) }.getOrDefault(emptyList())
            val existing = editAssignmentId?.let { runCatching { api.getAssignment(courseId, it) }.getOrNull() }
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                topics = topics,
                rubrics = rubrics,
                students = members?.students.orEmpty(),
                exams = exams,
                assignment = existing ?: _uiState.value.assignment
            )
        }
    }

    fun updateAssignment(
        courseId: String,
        assignmentId: String,
        req: UpdateAssignmentRequest,
        onSuccess: () -> Unit
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            runCatching {
                api.updateAssignment(courseId, assignmentId, req.copy(title = req.title?.trim()))
            }.onSuccess {
                _uiState.value = _uiState.value.copy(isLoading = false, feedbackMessage = "Updated ${it.title}")
                onSuccess()
            }.onFailure {
                _uiState.value = _uiState.value.copy(isLoading = false, feedbackMessage = it.toReadableMessage("Update failed"))
            }
        }
    }

    fun createRubric(
        courseId: String,
        title: String,
        criteria: List<RubricCriterionInputDto>
    ) {
        viewModelScope.launch {
            runCatching { api.createRubric(courseId, CreateRubricRequest(title = title.trim(), criteria = criteria)) }
                .onSuccess { created ->
                    _uiState.value = _uiState.value.copy(
                        rubrics = _uiState.value.rubrics + created,
                        newlyCreatedRubricId = created.id,
                        feedbackMessage = "Rubric '${created.title}' created"
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Rubric error: ${it.toReadableMessage()}")
                }
        }
    }

    fun openAttachment(fileObjectId: String?, displayName: String?) {
        val fid = fileObjectId ?: return
        viewModelScope.launch {
            if (isStreamableMediaName(displayName)) {
                runCatching { api.getSignedStreamUrl(fid) }
                    .onSuccess { signed ->
                        val base = BuildConfig.API_BASE_URL.trimEnd('/') + "/"
                        _uiState.value = _uiState.value.copy(
                            activeMediaTarget = MediaPlayerTarget(
                                fileId = fid,
                                title = displayName ?: signed.originalName,
                                mimeType = signed.mimeType,
                                streamUrl = base + signed.streamPath.trimStart('/')
                            )
                        )
                    }
                    .onFailure { downloadAttachmentExternally(fid, displayName) }
            } else {
                downloadAttachmentExternally(fid, displayName)
            }
        }
    }

    fun downloadAttachmentExternally(fileObjectId: String, displayName: String?) {
        viewModelScope.launch {
            fileDownloadHelper.downloadAndOpenAttachment(fileObjectId, displayName)
                .onSuccess { msg -> _uiState.value = _uiState.value.copy(feedbackMessage = msg) }
                .onFailure { _uiState.value = _uiState.value.copy(feedbackMessage = "Download failed: ${it.localizedMessage}") }
        }
    }

    fun dismissMediaPlayer() {
        _uiState.value = _uiState.value.copy(activeMediaTarget = null)
    }

    fun createAssignment(
        courseId: String,
        req: CreateAssignmentRequest,
        attachmentUris: List<Uri>,
        onSuccess: () -> Unit
    ) {
        val cleanTitle = req.title.trim()
        if (cleanTitle.isBlank()) {
            _uiState.value = _uiState.value.copy(feedbackMessage = "Title is required")
            return
        }
        if (!req.assignToAll && req.targetStudentIds.isNullOrEmpty()) {
            _uiState.value = _uiState.value.copy(feedbackMessage = "Select at least one student or enable All students")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            runCatching {
                val uploaded = attachmentUris.map { uri ->
                    val f = lmsRepository.uploadUri(uri).getOrThrow()
                    AttachmentInputDto(fileObjectId = f.id, attachmentType = "FILE", displayName = f.originalName)
                }
                api.createAssignment(courseId, req.copy(title = cleanTitle, attachments = req.attachments + uploaded))
            }.onSuccess {
                _uiState.value = _uiState.value.copy(isLoading = false, feedbackMessage = "Saved ${it.title}")
                onSuccess()
            }.onFailure {
                _uiState.value = _uiState.value.copy(isLoading = false, feedbackMessage = it.toReadableMessage("Save failed"))
            }
        }
    }

    fun saveDraft(courseId: String, assignmentId: String, textResponse: String, localUris: List<Uri>) {
        viewModelScope.launch {
            val baseVer = _uiState.value.submission?.version
            val baseAssignUpdated = _uiState.value.assignment?.updatedAt
            lmsRepository.saveOfflineDraftAndQueueTurnIn(
                courseId = courseId,
                assignmentId = assignmentId,
                textResponse = textResponse,
                localFileUris = localUris,
                queueImmediateUpload = false,
                baseSubmissionVersion = baseVer,
                baseAssignmentUpdatedAt = baseAssignUpdated
            )
            runCatching {
                val uploadedIds = localUris.mapNotNull { lmsRepository.uploadUri(it).getOrNull()?.id }
                api.saveSubmissionDraft(
                    courseId,
                    assignmentId,
                    SaveDraftRequest(
                        textResponse = textResponse.ifBlank { null },
                        fileObjectIds = uploadedIds.ifEmpty { null },
                        expectedVersion = baseVer,
                        expectedAssignmentUpdatedAt = baseAssignUpdated
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(submission = it, feedbackMessage = "Draft saved")
            }.onFailure { err ->
                if (err is retrofit2.HttpException && err.code() == 409) {
                    populateConflictState(courseId, assignmentId, textResponse, localUris)
                    _uiState.value = _uiState.value.copy(
                        feedbackMessage = "Sync conflict detected: compare and merge your draft with the server version."
                    )
                } else {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Draft saved locally (offline)")
                }
            }
        }
    }

    fun turnIn(
        courseId: String,
        assignmentId: String,
        textResponse: String,
        localUris: List<Uri>,
        markAsDone: Boolean = false
    ) {
        viewModelScope.launch {
            val idemKey = UUID.randomUUID().toString()
            val baseVer = _uiState.value.submission?.version
            val baseAssignUpdated = _uiState.value.assignment?.updatedAt
            runCatching {
                val uploadedIds = localUris.mapNotNull { uri ->
                    lmsRepository.uploadUri(uri).getOrThrow().id
                }
                val existingIds = _uiState.value.submission?.attachments?.map { it.fileObjectId }.orEmpty()
                api.turnInSubmission(
                    courseId,
                    assignmentId,
                    TurnInRequest(
                        textResponse = textResponse.ifBlank { null },
                        fileObjectIds = (existingIds + uploadedIds).distinct().ifEmpty { null },
                        markAsDone = markAsDone,
                        idempotencyKey = idemKey,
                        expectedVersion = baseVer,
                        expectedAssignmentUpdatedAt = baseAssignUpdated
                    )
                )
            }.onSuccess {
                runCatching { lmsRepository.deleteOfflineDraft(assignmentId) }
                _uiState.value = _uiState.value.copy(submission = it, conflictState = null, feedbackMessage = "Turned in!")
            }.onFailure { err ->
                if (err is retrofit2.HttpException && err.code() == 409) {
                    populateConflictState(courseId, assignmentId, textResponse, localUris)
                    _uiState.value = _uiState.value.copy(
                        feedbackMessage = "Conflict: server copy changed while offline. Resolve changes to submit."
                    )
                } else if (err is retrofit2.HttpException && err.code() in 400..499) {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Submission rejected: ${err.toReadableMessage()}")
                } else {
                    lmsRepository.saveOfflineDraftAndQueueTurnIn(
                        courseId = courseId,
                        assignmentId = assignmentId,
                        textResponse = textResponse,
                        localFileUris = localUris,
                        queueImmediateUpload = true,
                        baseSubmissionVersion = baseVer,
                        baseAssignmentUpdatedAt = baseAssignUpdated
                    )
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Queued offline for automatic upload")
                }
            }
        }
    }

    fun unsubmit(courseId: String, assignmentId: String) {
        viewModelScope.launch {
            runCatching { api.unsubmitSubmission(courseId, assignmentId) }
                .onSuccess { _uiState.value = _uiState.value.copy(submission = it, feedbackMessage = "Unsubmitted") }
                .onFailure { _uiState.value = _uiState.value.copy(feedbackMessage = "Cannot unsubmit: ${it.toReadableMessage()}") }
        }
    }

    fun addPrivateComment(submissionId: String, content: String) {
        viewModelScope.launch {
            runCatching { api.addPrivateComment(submissionId, CreateCommentRequest(content)) }
                .onSuccess {
                    val current = _uiState.value.submission
                    if (current != null) {
                        _uiState.value = _uiState.value.copy(
                            submission = current.copy(comments = current.comments + it)
                        )
                    }
                }
        }
    }

    fun addClassComment(courseId: String, assignmentId: String, content: String) {
        viewModelScope.launch {
            runCatching { api.addAssignmentComment(courseId, assignmentId, CreateCommentRequest(content)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        classComments = _uiState.value.classComments + it
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Class comment restricted or muted")
                }
        }
    }

    private fun parseLocalUris(rawJson: String): List<Uri> =
        runCatching {
            kotlinx.serialization.json.Json.decodeFromString<List<String>>(rawJson).map { Uri.parse(it) }
        }.getOrDefault(emptyList())

    private suspend fun populateConflictState(
        courseId: String,
        assignmentId: String,
        localText: String,
        localUris: List<Uri>
    ) {
        val latestAssign = runCatching { api.getAssignment(courseId, assignmentId) }.getOrNull() ?: _uiState.value.assignment
        val latestSub = runCatching { api.getMySubmission(courseId, assignmentId) }.getOrNull() ?: _uiState.value.submission
        _uiState.value = _uiState.value.copy(
            assignment = latestAssign,
            submission = latestSub,
            conflictState = OfflineConflictState(
                assignmentTitle = latestAssign?.title ?: "Assignment",
                localText = localText,
                serverText = latestSub?.textResponse.orEmpty(),
                localUris = localUris,
                serverSubmissionVersion = latestSub?.version,
                serverAssignmentUpdatedAt = latestAssign?.updatedAt
            )
        )
    }

    fun openConflictDialog() {
        val cid = currentCourseId ?: return
        val aid = currentAssignmentId ?: return
        val draft = _uiState.value.offlineDraft
        viewModelScope.launch {
            populateConflictState(
                courseId = cid,
                assignmentId = aid,
                localText = draft?.textResponse.orEmpty(),
                localUris = draft?.localFileUrisJson?.let(::parseLocalUris).orEmpty()
            )
        }
    }

    fun dismissConflict() {
        _uiState.value = _uiState.value.copy(conflictState = null)
    }

    fun resolveConflictUseServer() {
        val aid = currentAssignmentId ?: return
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { lmsRepository.deleteOfflineDraft(aid) }
            _uiState.value = _uiState.value.copy(conflictState = null, feedbackMessage = "Loaded latest server copy")
            loadAssignment(cid, aid)
        }
    }

    fun resolveConflictKeepMine() {
        val conflict = _uiState.value.conflictState ?: return
        resolveConflictSaveMerged(conflict.localText)
    }

    fun resolveConflictSaveMerged(mergedText: String) {
        val cid = currentCourseId ?: return
        val aid = currentAssignmentId ?: return
        val conflict = _uiState.value.conflictState ?: return
        viewModelScope.launch {
            runCatching {
                val uploadedIds = conflict.localUris.mapNotNull { lmsRepository.uploadUri(it).getOrNull()?.id }
                val existingIds = _uiState.value.submission?.attachments?.map { it.fileObjectId }.orEmpty()
                api.turnInSubmission(
                    cid,
                    aid,
                    TurnInRequest(
                        textResponse = mergedText.ifBlank { null },
                        fileObjectIds = (existingIds + uploadedIds).distinct().ifEmpty { null },
                        markAsDone = mergedText.isBlank() && existingIds.isEmpty() && uploadedIds.isEmpty(),
                        idempotencyKey = UUID.randomUUID().toString(),
                        expectedVersion = conflict.serverSubmissionVersion,
                        expectedAssignmentUpdatedAt = conflict.serverAssignmentUpdatedAt
                    )
                )
            }.onSuccess {
                runCatching { lmsRepository.deleteOfflineDraft(aid) }
                _uiState.value = _uiState.value.copy(
                    submission = it,
                    conflictState = null,
                    feedbackMessage = "Conflict resolved and turned in"
                )
            }.onFailure {
                _uiState.value = _uiState.value.copy(
                    feedbackMessage = "Could not resolve conflict: ${it.toReadableMessage()}"
                )
            }
        }
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedbackMessage = null)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreateAssignmentScreen(
    courseId: String,
    initialType: String,
    uiState: AssignmentUiState,
    viewModel: AssignmentViewModel,
    onBack: () -> Unit,
    editAssignmentId: String? = null,
    onOpenExams: () -> Unit = {}
) {
    LaunchedEffect(courseId, editAssignmentId) {
        viewModel.loadCreationContext(courseId, editAssignmentId)
    }

    val existing = if (editAssignmentId != null) uiState.assignment else null
    val effectiveType = existing?.type ?: initialType
    val apiType = if (effectiveType == "QUIZ") "QUIZ_ASSIGNMENT" else effectiveType

    var title by remember(existing?.id) { mutableStateOf(existing?.title.orEmpty()) }
    var instructions by remember(existing?.id) { mutableStateOf(existing?.instructions.orEmpty()) }
    var pointsStr by remember(existing?.id, effectiveType) {
        mutableStateOf(
            when {
                existing?.points != null -> existing.points.toInt().toString()
                effectiveType == "MATERIAL" -> ""
                else -> "100"
            }
        )
    }
    var dueAt by remember(existing?.id) { mutableStateOf(existing?.dueAt.orEmpty()) }
    var scheduledAt by remember(existing?.id) { mutableStateOf(existing?.scheduledAt.orEmpty()) }
    var selectedTopicId by remember(existing?.id) { mutableStateOf(existing?.topicId) }
    var selectedRubricId by remember(existing?.id) { mutableStateOf(existing?.rubricId) }
    LaunchedEffect(uiState.newlyCreatedRubricId) {
        uiState.newlyCreatedRubricId?.let { selectedRubricId = it }
    }
    var assignToAll by remember { mutableStateOf(true) }
    var selectedStudentIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var individualCopies by remember { mutableStateOf(false) }
    var attachedUris by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var showDueDatePicker by remember { mutableStateOf(false) }
    var showScheduleDatePicker by remember { mutableStateOf(false) }
    var showCreateRubricDialog by remember { mutableStateOf(false) }

    // Question MCQ vs Short-Answer state
    var isMultipleChoice by remember(existing?.id) { mutableStateOf(!existing?.questionOptions.isNullOrEmpty()) }
    var questionOptions by remember(existing?.id) {
        mutableStateOf(
            existing?.questionOptions?.takeIf { it.isNotEmpty() } ?: listOf("Option 1", "Option 2")
        )
    }
    var linkedExamId by remember(existing?.id) { mutableStateOf(existing?.linkedExamId) }

    fun endOfDayIso(daysFromNow: Long): String =
        LocalDate.now().plusDays(daysFromNow)
            .atTime(LocalTime.of(23, 59))
            .atZone(ZoneId.systemDefault())
            .toInstant()
            .toString()

    fun millisToEndOfDayIso(utcMillis: Long): String =
        Instant.ofEpochMilli(utcMillis)
            .atZone(ZoneOffset.UTC)
            .toLocalDate()
            .atTime(LocalTime.of(23, 59))
            .atZone(ZoneId.systemDefault())
            .toInstant()
            .toString()

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri?.let { attachedUris = attachedUris + it }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.Default.Close, "Close") }
                },
                title = {
                    Text(
                        if (editAssignmentId != null) "Edit ${effectiveType.lowercase()}"
                        else "Create ${effectiveType.lowercase().replaceFirstChar { it.uppercase() }}"
                    )
                },
                actions = {
                    Button(
                        onClick = {
                            val opts = if (effectiveType == "QUESTION" && isMultipleChoice) {
                                questionOptions.map { it.trim() }.filter { it.isNotBlank() }.ifEmpty { null }
                            } else null
                            val mergedInstructions = buildString {
                                if (instructions.isNotBlank()) append(instructions.trim())
                                linkedExamId?.let { eid ->
                                    val ex = uiState.exams.find { it.id == eid }
                                    if (ex != null) {
                                        if (isNotEmpty()) append("\n\n")
                                        append("Linked Exam: ${ex.title} (${ex.durationMinutes} min)")
                                    }
                                }
                            }.ifBlank { null }

                            if (editAssignmentId != null) {
                                viewModel.updateAssignment(
                                    courseId = courseId,
                                    assignmentId = editAssignmentId,
                                    req = UpdateAssignmentRequest(
                                        title = title.trim(),
                                        instructions = mergedInstructions,
                                        points = pointsStr.toDoubleOrNull()?.coerceAtLeast(0.0),
                                        dueAt = dueAt.ifBlank { null },
                                        scheduledAt = scheduledAt.ifBlank { null },
                                        status = if (scheduledAt.isNotBlank()) "SCHEDULED" else "PUBLISHED",
                                        topicId = selectedTopicId,
                                        rubricId = selectedRubricId,
                                        linkedExamId = linkedExamId
                                    ),
                                    onSuccess = onBack
                                )
                            } else {
                                viewModel.createAssignment(
                                    courseId,
                                    CreateAssignmentRequest(
                                        type = apiType,
                                        title = title.trim(),
                                        instructions = mergedInstructions,
                                        points = pointsStr.toDoubleOrNull()?.coerceAtLeast(0.0),
                                        dueAt = dueAt.ifBlank { null },
                                        scheduledAt = scheduledAt.ifBlank { null },
                                        status = if (scheduledAt.isNotBlank()) "SCHEDULED" else "PUBLISHED",
                                        topicId = selectedTopicId,
                                        rubricId = selectedRubricId,
                                        linkedExamId = linkedExamId,
                                        assignToAll = assignToAll,
                                        targetStudentIds = if (assignToAll) null else selectedStudentIds.toList(),
                                        individualCopies = individualCopies,
                                        questionOptions = opts
                                    ),
                                    attachedUris,
                                    onSuccess = onBack
                                )
                            }
                        },
                        enabled = title.isNotBlank() && (assignToAll || selectedStudentIds.isNotEmpty()) && !uiState.isLoading,
                        shape = CircleShape,
                        modifier = Modifier.padding(end = 8.dp)
                    ) { Text(if (editAssignmentId != null) "Save" else "Assign") }
                }
            )
        }
    ) { padding ->
        AdaptiveContentBox(
            maxWidth = 840.dp,
            modifier = Modifier.padding(padding)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Title *") },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = instructions,
                        onValueChange = { instructions = it },
                        label = { Text("Instructions (optional)") },
                        minLines = 3,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (initialType != "MATERIAL") {
                        OutlinedTextField(
                            value = pointsStr,
                            onValueChange = { pointsStr = it },
                            label = { Text("Points (leave blank for ungraded)") },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (dueAt.isBlank()) "No due date" else formatFriendlyDue(dueAt),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = if (dueAt.isBlank()) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.primary
                                )
                                if (dueAt.isNotBlank()) {
                                    TextButton(onClick = { dueAt = "" }) { Text("Clear") }
                                }
                            }
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                FilterChip(
                                    selected = false,
                                    onClick = { dueAt = endOfDayIso(1) },
                                    label = { Text("Tomorrow") }
                                )
                                FilterChip(
                                    selected = false,
                                    onClick = { dueAt = endOfDayIso(3) },
                                    label = { Text("In 3 days") }
                                )
                                FilterChip(
                                    selected = false,
                                    onClick = { dueAt = endOfDayIso(7) },
                                    label = { Text("Next week") }
                                )
                                AssistChip(
                                    onClick = { showDueDatePicker = true },
                                    leadingIcon = { Icon(Icons.Default.CalendarToday, null, Modifier.size(16.dp)) },
                                    label = { Text("Pick date") }
                                )
                            }
                        }
                    }
                }
            }

            if (uiState.topics.isNotEmpty()) {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Topic", style = MaterialTheme.typography.labelLarge)
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(selected = selectedTopicId == null, onClick = { selectedTopicId = null }, label = { Text("No topic") })
                            uiState.topics.forEach { t ->
                                FilterChip(selected = selectedTopicId == t.id, onClick = { selectedTopicId = t.id }, label = { Text(t.name) })
                            }
                        }
                    }
                }
            }

            if (effectiveType != "MATERIAL") {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Rubric", style = MaterialTheme.typography.labelLarge)
                            TextButton(onClick = { showCreateRubricDialog = true }) {
                                Text("+ Create rubric")
                            }
                        }
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(selected = selectedRubricId == null, onClick = { selectedRubricId = null }, label = { Text("None") })
                            uiState.rubrics.forEach { r ->
                                FilterChip(selected = selectedRubricId == r.id, onClick = { selectedRubricId = r.id }, label = { Text(r.title) })
                            }
                        }
                    }
                }
            }

            if (effectiveType == "QUESTION") {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Answer Format", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                            SegmentedButton(
                                selected = !isMultipleChoice,
                                onClick = { isMultipleChoice = false },
                                shape = SegmentedButtonDefaults.itemShape(0, 2)
                            ) { Text("Short answer") }
                            SegmentedButton(
                                selected = isMultipleChoice,
                                onClick = { isMultipleChoice = true },
                                shape = SegmentedButtonDefaults.itemShape(1, 2)
                            ) { Text("Multiple choice") }
                        }
                        if (isMultipleChoice) {
                            questionOptions.forEachIndexed { idx, opt ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    OutlinedTextField(
                                        value = opt,
                                        onValueChange = { updated ->
                                            questionOptions = questionOptions.toMutableList().also { it[idx] = updated }
                                        },
                                        label = { Text("Option ${idx + 1}") },
                                        singleLine = true,
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (questionOptions.size > 2) {
                                        IconButton(onClick = {
                                            questionOptions = questionOptions.toMutableList().also { it.removeAt(idx) }
                                        }) {
                                            Icon(Icons.Default.Close, contentDescription = "Remove option")
                                        }
                                    }
                                }
                            }
                            TextButton(onClick = { questionOptions = questionOptions + "Option ${questionOptions.size + 1}" }) {
                                Text("+ Add option")
                            }
                        }
                    }
                }
            }

            if (effectiveType == "QUIZ" || effectiveType == "QUIZ_ASSIGNMENT") {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Class Exam Link", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                            TextButton(onClick = onOpenExams) { Text("Manage Exams") }
                        }
                        if (uiState.exams.isEmpty()) {
                            Text(
                                "No class exams created yet. Tap 'Manage Exams' to create a timed MCQ quiz.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(selected = linkedExamId == null, onClick = { linkedExamId = null }, label = { Text("No linked exam") })
                                uiState.exams.forEach { ex ->
                                    FilterChip(
                                        selected = linkedExamId == ex.id,
                                        onClick = { linkedExamId = ex.id },
                                        label = { Text(ex.title) }
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (initialType != "MATERIAL") {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = individualCopies, onCheckedChange = { individualCopies = it })
                            Text("Make a copy for each student")
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = assignToAll, onCheckedChange = { assignToAll = it })
                            Text("Assign to all students")
                        }
                        if (!assignToAll) {
                            uiState.students.forEach { st ->
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(
                                        checked = selectedStudentIds.contains(st.userId),
                                        onCheckedChange = { checked ->
                                            selectedStudentIds = if (checked) selectedStudentIds + st.userId else selectedStudentIds - st.userId
                                        }
                                    )
                                    Text(st.displayName ?: st.email ?: st.userId)
                                }
                            }
                        }
                    }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Attachments (${attachedUris.size})", style = MaterialTheme.typography.titleSmall)
                        OutlinedButton(onClick = { picker.launch("*/*") }, shape = CircleShape) {
                            Icon(Icons.Default.AttachFile, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Attach file")
                        }
                    }
                    attachedUris.forEach { uri ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(uri.lastPathSegment ?: "File", modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            IconButton(onClick = { attachedUris = attachedUris - uri }) {
                                Icon(Icons.Default.Close, contentDescription = "Remove")
                            }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text("Publish schedule", style = MaterialTheme.typography.labelLarge)
                            Text(
                                text = if (scheduledAt.isBlank()) "Publish immediately on Assign"
                                else "Scheduled: ${formatFriendlyDateTime(scheduledAt)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        if (scheduledAt.isNotBlank()) {
                            TextButton(onClick = { scheduledAt = "" }) { Text("Clear") }
                        } else {
                            OutlinedButton(onClick = { showScheduleDatePicker = true }, shape = CircleShape) {
                                Icon(Icons.Default.Schedule, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Schedule")
                            }
                        }
                    }
                }
            }

            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        val opts = if (effectiveType == "QUESTION" && isMultipleChoice) {
                            questionOptions.map { it.trim() }.filter { it.isNotBlank() }.ifEmpty { null }
                        } else null
                        if (editAssignmentId != null) {
                            viewModel.updateAssignment(
                                courseId = courseId,
                                assignmentId = editAssignmentId,
                                req = UpdateAssignmentRequest(
                                    title = title.trim(),
                                    instructions = instructions.trim().ifBlank { null },
                                    points = pointsStr.toDoubleOrNull()?.coerceAtLeast(0.0),
                                    dueAt = dueAt.ifBlank { null },
                                    status = "DRAFT",
                                    topicId = selectedTopicId,
                                    rubricId = selectedRubricId,
                                    linkedExamId = linkedExamId
                                ),
                                onSuccess = onBack
                            )
                        } else {
                            viewModel.createAssignment(
                                courseId,
                                CreateAssignmentRequest(
                                    type = apiType,
                                    title = title.trim(),
                                    instructions = instructions.trim().ifBlank { null },
                                    points = pointsStr.toDoubleOrNull()?.coerceAtLeast(0.0),
                                    dueAt = dueAt.ifBlank { null },
                                    status = "DRAFT",
                                    topicId = selectedTopicId,
                                    rubricId = selectedRubricId,
                                    linkedExamId = linkedExamId,
                                    assignToAll = assignToAll,
                                    targetStudentIds = if (assignToAll) null else selectedStudentIds.toList(),
                                    individualCopies = individualCopies,
                                    questionOptions = opts
                                ),
                                attachedUris,
                                onSuccess = onBack
                            )
                        }
                    },
                    enabled = title.isNotBlank() && (assignToAll || selectedStudentIds.isNotEmpty()) && !uiState.isLoading,
                    shape = CircleShape,
                    modifier = Modifier.weight(1f)
                ) { Text("Save draft") }

                if (scheduledAt.isNotBlank()) {
                    Button(
                        onClick = {
                            val opts = if (effectiveType == "QUESTION" && isMultipleChoice) {
                                questionOptions.map { it.trim() }.filter { it.isNotBlank() }.ifEmpty { null }
                            } else null
                            if (editAssignmentId != null) {
                                viewModel.updateAssignment(
                                    courseId = courseId,
                                    assignmentId = editAssignmentId,
                                    req = UpdateAssignmentRequest(
                                        title = title.trim(),
                                        instructions = instructions.trim().ifBlank { null },
                                        points = pointsStr.toDoubleOrNull()?.coerceAtLeast(0.0),
                                        dueAt = dueAt.ifBlank { null },
                                        scheduledAt = scheduledAt,
                                        status = "SCHEDULED",
                                        topicId = selectedTopicId,
                                        rubricId = selectedRubricId,
                                        linkedExamId = linkedExamId
                                    ),
                                    onSuccess = onBack
                                )
                            } else {
                                viewModel.createAssignment(
                                    courseId,
                                    CreateAssignmentRequest(
                                        type = apiType,
                                        title = title.trim(),
                                        instructions = instructions.trim().ifBlank { null },
                                        points = pointsStr.toDoubleOrNull()?.coerceAtLeast(0.0),
                                        dueAt = dueAt.ifBlank { null },
                                        scheduledAt = scheduledAt,
                                        status = "SCHEDULED",
                                        topicId = selectedTopicId,
                                        rubricId = selectedRubricId,
                                        linkedExamId = linkedExamId,
                                        assignToAll = assignToAll,
                                        targetStudentIds = if (assignToAll) null else selectedStudentIds.toList(),
                                        individualCopies = individualCopies,
                                        questionOptions = opts
                                    ),
                                    attachedUris,
                                    onSuccess = onBack
                                )
                            }
                        },
                        enabled = title.isNotBlank() && (assignToAll || selectedStudentIds.isNotEmpty()) && !uiState.isLoading,
                        shape = CircleShape,
                        modifier = Modifier.weight(1f)
                    ) { Text("Schedule") }
                }
            }
        }
        }
    }

    if (showDueDatePicker) {
        val dateState = rememberDatePickerState()
        DatePickerDialog(
            onDismissRequest = { showDueDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    dateState.selectedDateMillis?.let { dueAt = millisToEndOfDayIso(it) }
                    showDueDatePicker = false
                }) { Text("Set due date") }
            },
            dismissButton = {
                TextButton(onClick = { showDueDatePicker = false }) { Text("Cancel") }
            }
        ) {
            DatePicker(state = dateState)
        }
    }

    if (showScheduleDatePicker) {
        val dateState = rememberDatePickerState()
        DatePickerDialog(
            onDismissRequest = { showScheduleDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    dateState.selectedDateMillis?.let { ms ->
                        scheduledAt = Instant.ofEpochMilli(ms)
                            .atZone(ZoneOffset.UTC)
                            .toLocalDate()
                            .atTime(LocalTime.of(8, 0))
                            .atZone(ZoneId.systemDefault())
                            .toInstant()
                            .toString()
                    }
                    showScheduleDatePicker = false
                }) { Text("Set schedule") }
            },
            dismissButton = {
                TextButton(onClick = { showScheduleDatePicker = false }) { Text("Cancel") }
            }
        ) {
            DatePicker(state = dateState)
        }
    }

    if (showCreateRubricDialog) {
        var rTitle by remember { mutableStateOf("") }
        var critTitle by remember { mutableStateOf("Content & Accuracy") }
        var critMax by remember { mutableStateOf("50") }
        var highLevel by remember { mutableStateOf("Exemplary (50)") }
        var midLevel by remember { mutableStateOf("Proficient (35)") }
        var lowLevel by remember { mutableStateOf("Developing (15)") }

        AlertDialog(
            onDismissRequest = { showCreateRubricDialog = false },
            title = { Text("Create Rubric") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = rTitle,
                        onValueChange = { rTitle = it },
                        label = { Text("Rubric title (required)") },
                        singleLine = true,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = critTitle,
                        onValueChange = { critTitle = it },
                        label = { Text("Criterion name") },
                        singleLine = true,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = critMax,
                        onValueChange = { critMax = it },
                        label = { Text("Max points") },
                        singleLine = true,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Text("Performance levels preview:", style = MaterialTheme.typography.labelMedium)
                    OutlinedTextField(value = highLevel, onValueChange = { highLevel = it }, label = { Text("Top level") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = midLevel, onValueChange = { midLevel = it }, label = { Text("Mid level") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = lowLevel, onValueChange = { lowLevel = it }, label = { Text("Base level") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val maxPts = (critMax.toDoubleOrNull() ?: 50.0).coerceAtLeast(1.0)
                        viewModel.createRubric(
                            courseId = courseId,
                            title = rTitle,
                            criteria = listOf(
                                RubricCriterionInputDto(
                                    title = critTitle.trim().ifBlank { "Criterion 1" },
                                    maxPoints = maxPts,
                                    levels = listOf(
                                        RubricLevelInputDto(title = highLevel.substringBefore(" (").trim().ifBlank { "Exemplary" }, points = maxPts),
                                        RubricLevelInputDto(title = midLevel.substringBefore(" (").trim().ifBlank { "Proficient" }, points = (maxPts * 0.7).toInt().toDouble()),
                                        RubricLevelInputDto(title = lowLevel.substringBefore(" (").trim().ifBlank { "Developing" }, points = (maxPts * 0.3).toInt().toDouble())
                                    )
                                )
                            )
                        )
                        showCreateRubricDialog = false
                    },
                    enabled = rTitle.isNotBlank(),
                    shape = CircleShape
                ) { Text("Create") }
            },
            dismissButton = {
                TextButton(onClick = { showCreateRubricDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AssignmentDetailScreen(
    courseId: String,
    assignmentId: String,
    uiState: AssignmentUiState,
    viewModel: AssignmentViewModel,
    onBack: () -> Unit,
    onOpenExams: () -> Unit = {},
    onStartExam: (String) -> Unit = {}
) {
    LaunchedEffect(courseId, assignmentId) {
        viewModel.loadAssignment(courseId, assignmentId)
    }

    val ext = LocalScholarisColors.current
    val context = LocalContext.current
    val courseTheme = remember(courseId) { classroomCourseTheme(courseId) }
    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(uiState.feedbackMessage) {
        uiState.feedbackMessage?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearFeedback()
        }
    }

    var textResponse by remember(uiState.submission?.id, uiState.offlineDraft?.assignmentId) {
        mutableStateOf(
            uiState.offlineDraft?.textResponse?.takeIf { it.isNotBlank() }
                ?: uiState.submission?.textResponse.orEmpty()
        )
    }
    var localUris by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var privateCommentText by remember { mutableStateOf("") }
    var classCommentText by remember { mutableStateOf("") }
    var showRubricDialog by remember { mutableStateOf(false) }
    var showHistoryDialog by remember { mutableStateOf(false) }
    var workSheetExpanded by remember { mutableStateOf(true) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri?.let { localUris = localUris + it }
    }

    val assignment = uiState.assignment
    val submission = uiState.submission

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
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                    }
                    Box(
                        modifier = Modifier
                            .size(34.dp)
                            .clip(CircleShape)
                            .background(courseTheme.primary),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.Assignment,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    Column(Modifier.weight(1f)) {
                        Text(
                            formatFriendlyDue(assignment?.dueAt),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            assignment?.title ?: "Assignment",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        },
        bottomBar = {
            // Google Classroom signature expandable "Your work" docked bottom sheet
            if (assignment != null && assignment.type != "MATERIAL") {
                val st = submission?.status ?: "ASSIGNED"
                val statusLabel = when {
                    st == "RETURNED" && submission?.grade != null ->
                        if (submission.grade.isExcused) "Excused" else "${submission.grade.earnedPoints ?: "-"} / ${assignment.points?.toInt() ?: "-"}"
                    st == "SUBMITTED" || st == "TO_REVIEW" -> "Turned in"
                    st == "MISSING" -> "Missing"
                    st == "GRADED" -> "Graded"
                    else -> "Assigned"
                }

                Surface(
                    shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp),
                    color = MaterialTheme.colorScheme.surface,
                    tonalElevation = 3.dp,
                    shadowElevation = 10.dp,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .navigationBarsPadding()
                    ) {
                        // Drag Handle + Always-visible "Your work" Bar
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { workSheetExpanded = !workSheetExpanded }
                                .padding(horizontal = 20.dp, vertical = 12.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Box(
                                modifier = Modifier
                                    .width(36.dp)
                                    .height(4.dp)
                                    .clip(CircleShape)
                                    .background(MaterialTheme.colorScheme.outlineVariant)
                            )
                            Spacer(Modifier.height(10.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(
                                        "Your work",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Medium
                                    )
                                    Icon(
                                        imageVector = if (workSheetExpanded) Icons.Default.KeyboardArrowDown else Icons.Default.KeyboardArrowUp,
                                        contentDescription = "Toggle Your work",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    uiState.offlineDraft?.syncStatus?.let {
                                        StatusChip("Sync: $it", mono = true)
                                    }
                                    StatusChip(
                                        text = statusLabel,
                                        isPositive = st == "SUBMITTED" || st == "TO_REVIEW" || st == "RETURNED" || st == "GRADED",
                                        isError = st == "MISSING",
                                        mono = st == "RETURNED"
                                    )
                                }
                            }
                        }

                        AnimatedVisibility(
                            visible = workSheetExpanded,
                            enter = expandVertically(),
                            exit = shrinkVertically()
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 360.dp)
                                    .verticalScroll(rememberScrollState())
                                    .padding(start = 20.dp, end = 20.dp, bottom = 16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                                if (uiState.offlineDraft?.syncStatus == "CONFLICT") {
                                    Surface(
                                        color = MaterialTheme.colorScheme.errorContainer,
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { viewModel.openConflictDialog() }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(Icons.Default.Warning, null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                                            Column(Modifier.weight(1f)) {
                                                Text(
                                                    "Offline sync conflict",
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MaterialTheme.colorScheme.onErrorContainer
                                                )
                                                Text(
                                                    "Tap to compare & merge your draft with the server version.",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onErrorContainer
                                                )
                                            }
                                        }
                                    }
                                }

                                submission?.attachments?.forEach { att ->
                                    Surface(
                                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                        modifier = Modifier.clickable {
                                            viewModel.openAttachment(att.fileObjectId, att.fileObject?.originalName ?: att.fileObjectId)
                                        }
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 12.dp, vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(Icons.Default.AttachFile, null, tint = courseTheme.primary, modifier = Modifier.size(18.dp))
                                            Text(
                                                att.fileObject?.originalName ?: att.fileObjectId,
                                                style = MaterialTheme.typography.bodySmall,
                                                modifier = Modifier.weight(1f)
                                            )
                                            Icon(Icons.Default.OpenInNew, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp))
                                        }
                                    }
                                }

                                localUris.forEach { uri ->
                                    Surface(
                                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(start = 12.dp, end = 4.dp, top = 2.dp, bottom = 2.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                uri.lastPathSegment ?: "Selected file",
                                                style = MaterialTheme.typography.bodySmall,
                                                modifier = Modifier.weight(1f),
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            IconButton(onClick = { localUris = localUris - uri }) {
                                                Icon(Icons.Default.Close, "Remove")
                                            }
                                        }
                                    }
                                }

                                val mcqChoices = assignment.questionOptions.orEmpty()
                                if (mcqChoices.isNotEmpty()) {
                                    Text("Select an option", style = MaterialTheme.typography.labelLarge)
                                    mcqChoices.forEach { choice ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .clickable { textResponse = choice }
                                                .padding(vertical = 4.dp, horizontal = 4.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            RadioButton(
                                                selected = textResponse == choice,
                                                onClick = { textResponse = choice }
                                            )
                                            Text(choice, style = MaterialTheme.typography.bodyMedium)
                                        }
                                    }
                                } else {
                                    OutlinedTextField(
                                        value = textResponse,
                                        onValueChange = { textResponse = it },
                                        label = { Text("Written response / link notes") },
                                        minLines = 2,
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }

                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = { picker.launch("*/*") },
                                        shape = CircleShape,
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Add work")
                                    }
                                    OutlinedButton(
                                        onClick = { viewModel.saveDraft(courseId, assignmentId, textResponse, localUris) },
                                        shape = CircleShape,
                                        modifier = Modifier.weight(1f)
                                    ) { Text("Save draft") }
                                }

                                    val isSubmitted = st in listOf("SUBMITTED", "TO_REVIEW", "GRADED")
                                    val isReturned = st == "RETURNED"
                                    val attemptsUsed = submission?.versions?.size ?: 0
                                    val maxAttemptsReached = assignment.maxAttempts != null && attemptsUsed >= assignment.maxAttempts!!
                                    val attemptsText = assignment.maxAttempts?.let { "Attempts: $attemptsUsed / $it" } ?: "Attempts: $attemptsUsed"
                                    Text(
                                        attemptsText,
                                        style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                                        color = if (maxAttemptsReached) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    if (isSubmitted && assignment.allowUnsubmit) {
                                        OutlinedButton(
                                            onClick = { viewModel.unsubmit(courseId, assignmentId) },
                                            shape = CircleShape,
                                            modifier = Modifier.fillMaxWidth()
                                        ) { Text("Unsubmit") }
                                    } else if (!isReturned || assignment.allowResubmission) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            if (localUris.isEmpty() && textResponse.isBlank() && !isReturned) {
                                                OutlinedButton(
                                                    onClick = { viewModel.turnIn(courseId, assignmentId, "", emptyList(), markAsDone = true) },
                                                    shape = CircleShape,
                                                    modifier = Modifier.weight(1f)
                                                ) { Text("Mark as done") }
                                            }
                                            Button(
                                                onClick = { viewModel.turnIn(courseId, assignmentId, textResponse, localUris) },
                                                enabled = !maxAttemptsReached,
                                                shape = CircleShape,
                                                modifier = Modifier.weight(1f)
                                            ) { Text(if (isReturned) "Resubmit" else "Turn in") }
                                        }
                                    }

                                    if (!submission?.versions.isNullOrEmpty()) {
                                        var showSubVersions by remember { mutableStateOf(false) }
                                        TextButton(
                                            onClick = { showSubVersions = !showSubVersions },
                                            contentPadding = PaddingValues(0.dp)
                                        ) {
                                            Text(
                                                if (showSubVersions) "Hide submission history (${submission!!.versions.size})"
                                                else "View submission history (${submission!!.versions.size}) · Latest: ${submission.versions.last().turnedInAt.take(16).replace('T', ' ')}",
                                                style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum")
                                            )
                                        }
                                        if (showSubVersions) {
                                            submission.versions.asReversed().forEach { v ->
                                                Surface(
                                                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                                                    shape = RoundedCornerShape(8.dp),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Column(Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                                        Text("Attempt #${v.versionNumber} · ${v.turnedInAt.take(16).replace('T', ' ')}", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                                                        if (!v.textResponse.isNullOrBlank()) {
                                                            Text(v.textResponse, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }

                                // Private comments inside "Your work" sheet just like Google Classroom
                                if (submission != null) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                                if (uiState.offlineDraft?.syncStatus == "CONFLICT") {
                                    Surface(
                                        color = MaterialTheme.colorScheme.errorContainer,
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { viewModel.openConflictDialog() }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(Icons.Default.Warning, null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                                            Column(Modifier.weight(1f)) {
                                                Text(
                                                    "Offline sync conflict",
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MaterialTheme.colorScheme.onErrorContainer
                                                )
                                                Text(
                                                    "Tap to compare & merge your draft with the server version.",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onErrorContainer
                                                )
                                            }
                                        }
                                    }
                                }
                                    Text("Private comments", style = MaterialTheme.typography.labelLarge)
                                    submission.comments.forEach { c ->
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Text("${c.authorName ?: "User"}:", style = MaterialTheme.typography.labelMedium, color = courseTheme.primary)
                                            Text(c.content, style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        OutlinedTextField(
                                            value = privateCommentText,
                                            onValueChange = { privateCommentText = it },
                                            placeholder = { Text("Add private comment...") },
                                            singleLine = true,
                                            shape = CircleShape,
                                            modifier = Modifier.weight(1f)
                                        )
                                        IconButton(onClick = {
                                            if (privateCommentText.isNotBlank()) {
                                                viewModel.addPrivateComment(submission.id, privateCommentText)
                                                privateCommentText = ""
                                            }
                                        }) {
                                            Icon(Icons.AutoMirrored.Filled.Send, "Send private comment", tint = courseTheme.primary)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    ) { padding ->
        if (uiState.isLoading && assignment == null) {
            Box(Modifier.padding(padding)) { LoadingView("Loading assignment...") }
            return@Scaffold
        }

        if (assignment == null) {
            Box(Modifier.padding(padding)) { ErrorStateView(uiState.error ?: "Assignment unavailable") }
            return@Scaffold
        }

        AdaptiveContentBox(
            maxWidth = 840.dp,
            modifier = Modifier.padding(padding)
        ) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = assignment.title,
                        style = MaterialTheme.typography.headlineMedium,
                        color = courseTheme.primary,
                        fontWeight = FontWeight.Normal
                    )
                    Text(
                        text = buildString {
                            append(assignment.points?.let { "${it.toInt()} points" } ?: "Ungraded")
                            if (assignment.dueAt != null) append(" · ${formatFriendlyDue(assignment.dueAt)}")
                        },
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    HorizontalDivider(color = courseTheme.primary, thickness = 1.5.dp)

                    if (!assignment.instructions.isNullOrBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(assignment.instructions, style = MaterialTheme.typography.bodyLarge)
                    }

                    if (assignment.type == "QUIZ" || assignment.type == "QUIZ_ASSIGNMENT" || assignment.linkedExamId != null) {
                        Spacer(Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            assignment.linkedExamId?.let { examId ->
                                Button(onClick = { onStartExam(examId) }, shape = CircleShape) {
                                    Icon(Icons.Default.PlayArrow, null, Modifier.size(18.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Start Timed Quiz Now")
                                }
                            }
                            FilledTonalButton(onClick = onOpenExams, shape = CircleShape) {
                                Icon(Icons.Default.Quiz, null, Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Class Exams")
                            }
                        }
                    }

                    if (assignment.attachments.isNotEmpty()) {
                        Spacer(Modifier.height(6.dp))
                        Text("Attachments", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                        assignment.attachments.forEach { att ->
                            ScholarisCard(
                                modifier = Modifier.fillMaxWidth(),
                                onClick = {
                                    val url = att.url?.takeIf { it.isNotBlank() }
                                    if (url != null) {
                                        SecurityIntegrityChecker.safeOpenExternalUrl(context, url)
                                    } else {
                                        viewModel.openAttachment(att.fileObjectId, att.displayName)
                                    }
                                }
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Icon(Icons.Default.Description, null, tint = courseTheme.primary)
                                    Text(
                                        att.displayName ?: att.url ?: att.attachmentType,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Icon(Icons.Default.OpenInNew, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }

                    if (assignment.rubric != null) {
                        OutlinedButton(onClick = { showRubricDialog = true }, shape = CircleShape) {
                            Icon(Icons.AutoMirrored.Filled.FactCheck, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Rubric: ${assignment.rubric.title}")
                        }
                    }
                    val historyData = uiState.contentHistory
                    if (historyData != null && historyData.history.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(onClick = { showHistoryDialog = true }, shape = CircleShape) {
                            Icon(Icons.Default.History, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Version history (v${historyData.currentVersion})")
                        }
                    }
                }
            }

            // Returned Grade Banner
            submission?.grade?.let { g ->
                if (submission.status == "RETURNED") {
                    item {
                        ScholarisCard(
                            modifier = Modifier.fillMaxWidth(),
                            containerColor = ext.successContainer,
                            borderColor = ext.success.copy(alpha = 0.35f)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(16.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text("Grade returned", style = MaterialTheme.typography.labelLarge, color = ext.onSuccessContainer)
                                    Text(
                                        if (g.isExcused) "Excused" else "${g.earnedPoints ?: "-"} / ${assignment.points?.toInt() ?: "-"}",
                                        style = MaterialTheme.typography.headlineMedium.copy(
                                            fontFamily = FontFamily.Monospace,
                                            fontFeatureSettings = "tnum"
                                        ),
                                        fontWeight = FontWeight.Bold,
                                        color = ext.onSuccessContainer
                                    )
                                }
                                Icon(Icons.Default.Verified, null, tint = ext.onSuccessContainer, modifier = Modifier.size(32.dp))
                            }
                        }
                    }
                }
            }

            // Class comments section
            item {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Spacer(Modifier.height(6.dp))
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Class comments (${uiState.classComments.size})",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Medium
                    )
                    uiState.classComments.forEach { c ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ScholarisAvatar(
                                name = c.authorName ?: "M",
                                modifier = Modifier.size(26.dp),
                                containerColor = MaterialTheme.colorScheme.secondaryContainer,
                                contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                            Column {
                                Text(c.authorName ?: "Member", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                                Text(c.content, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = classCommentText,
                            onValueChange = { classCommentText = it },
                            placeholder = { Text("Add class comment...") },
                            singleLine = true,
                            shape = CircleShape,
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(onClick = {
                            if (classCommentText.isNotBlank()) {
                                viewModel.addClassComment(courseId, assignmentId, classCommentText)
                                classCommentText = ""
                            }
                        }) {
                            Icon(Icons.AutoMirrored.Filled.Send, "Send class comment", tint = courseTheme.primary)
                        }
                    }
                }
            }
        }
        }
    }

    if (showRubricDialog && assignment?.rubric != null) {
        val rubric = assignment.rubric
        AlertDialog(
            onDismissRequest = { showRubricDialog = false },
            title = { Text(rubric.title) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    rubric.criteria.forEach { c ->
                        Text("${c.title} (${c.maxPoints} pts)", fontWeight = FontWeight.Bold)
                        c.levels.forEach { l ->
                            Text("  · ${l.title}: ${l.points} pts", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showRubricDialog = false }) { Text("Close") } }
        )
    }

    if (showHistoryDialog && uiState.contentHistory != null) {
        val historyData = uiState.contentHistory!!
        AlertDialog(
            onDismissRequest = { showHistoryDialog = false },
            title = { Text("Content version history (v${historyData.currentVersion})") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        "Current: ${historyData.currentTitle}",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    historyData.history.asReversed().forEach { v ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                    RoundedCornerShape(8.dp)
                                )
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                "v${v.version} · ${v.title}",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                            if (!v.editedAt.isNullOrBlank()) {
                                Text(
                                    "Edited: ${v.editedAt}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (!v.instructions.isNullOrBlank()) {
                                Text(
                                    v.instructions,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 4,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showHistoryDialog = false }) { Text("Close") } }
        )
    }

    uiState.activeMediaTarget?.let { target ->
        InAppMediaPlayerDialog(
            target = target,
            onDownloadExternally = {
                viewModel.downloadAttachmentExternally(target.fileId, target.title)
                viewModel.dismissMediaPlayer()
            },
            onDismiss = { viewModel.dismissMediaPlayer() }
        )
    }

    uiState.conflictState?.let { conflict ->
        OfflineConflictResolutionDialog(
            conflict = conflict,
            onUseServer = { viewModel.resolveConflictUseServer() },
            onKeepMine = { viewModel.resolveConflictKeepMine() },
            onSaveMerged = { merged -> viewModel.resolveConflictSaveMerged(merged) },
            onDismiss = { viewModel.dismissConflict() }
        )
    }
}
