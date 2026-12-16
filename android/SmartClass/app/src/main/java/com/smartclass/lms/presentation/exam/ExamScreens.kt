package com.smartclass.lms.presentation.exam

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.db.dao.ExamDraftDao
import com.smartclass.lms.data.db.entity.ExamDraftEntity
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.time.Instant
import java.time.temporal.ChronoUnit
import javax.inject.Inject

data class ExamUiState(
    val isLoading: Boolean = false,
    val exams: List<ExamDto> = emptyList(),
    val questionBank: List<QuestionDto> = emptyList(),
    val activeAttempt: StartExamAttemptDto? = null,
    val remainingSeconds: Long = 0L,
    val selectedAnswers: Map<String, Pair<List<String>, String>> = emptyMap(),
    val result: ExamAttemptResultDto? = null,
    val analysis: List<QuestionAnalysisDto> = emptyList(),
    val feedbackMessage: String? = null
)

@Serializable
private data class CachedExamAnswerPayload(
    val selectedOptions: List<String> = emptyList(),
    val textAnswer: String = ""
)

@HiltViewModel
class ExamViewModel @Inject constructor(
    private val api: SmartClassApi,
    private val examDraftDao: ExamDraftDao
) : ViewModel() {

    private val json = Json { ignoreUnknownKeys = true }
    private var activeExamId: String? = null

    private val _uiState = MutableStateFlow(ExamUiState())
    val uiState: StateFlow<ExamUiState> = _uiState.asStateFlow()

    fun loadExams(courseId: String, isTeacher: Boolean, autoStartExamId: String? = null) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val exams = runCatching { api.listExams(courseId) }.getOrDefault(emptyList())
            val bank = if (isTeacher) runCatching { api.listQuestionBank(courseId) }.getOrDefault(emptyList()) else emptyList()
            _uiState.value = _uiState.value.copy(isLoading = false, exams = exams, questionBank = bank)
            if (!autoStartExamId.isNullOrBlank() && !isTeacher && _uiState.value.activeAttempt == null && _uiState.value.result == null) {
                startAttempt(autoStartExamId)
            }
        }
    }

    fun createQuestion(courseId: String, req: CreateQuestionRequest) {
        viewModelScope.launch {
            runCatching { api.createQuestion(courseId, req.copy(content = req.content.trim())) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        questionBank = listOf(it) + _uiState.value.questionBank,
                        feedbackMessage = "Question added to bank"
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage("Failed to create question"))
                }
        }
    }

    fun createExam(courseId: String, req: CreateExamRequest) {
        viewModelScope.launch {
            runCatching { api.createExam(courseId, req.copy(title = req.title.trim())) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        exams = listOf(it) + _uiState.value.exams,
                        feedbackMessage = "Exam created"
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun startAttempt(examId: String) {
        activeExamId = examId
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            runCatching { api.startExamAttempt(examId) }
                .onSuccess { attempt ->
                    val serverAnswers = attempt.savedAnswers.associate {
                        it.questionId to Pair(it.selectedOptions.orEmpty(), it.textAnswer.orEmpty())
                    }.toMutableMap()

                    // Recover locally cached answers if the app crashed or lost connection before autosave
                    val cachedDraft = runCatching { examDraftDao.getByAttempt(attempt.attemptId) }.getOrNull()
                    if (cachedDraft != null && cachedDraft.syncStatus == "LOCAL") {
                        val recovered = runCatching {
                            json.decodeFromString<Map<String, CachedExamAnswerPayload>>(cachedDraft.answersJson)
                        }.getOrDefault(emptyMap())
                        recovered.forEach { (qid, ans) ->
                            serverAnswers[qid] = Pair(ans.selectedOptions, ans.textAnswer)
                        }
                    }

                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        activeAttempt = attempt,
                        remainingSeconds = attempt.remainingSeconds,
                        selectedAnswers = serverAnswers,
                        result = null
                    )
                    if (cachedDraft != null && cachedDraft.syncStatus == "LOCAL") {
                        autosaveAll(attempt.attemptId)
                    }
                    startServerCountdown(attempt.attemptId)
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        feedbackMessage = "Cannot start exam: ${it.localizedMessage}"
                    )
                }
        }
    }

    private fun startServerCountdown(attemptId: String) {
        viewModelScope.launch {
            while (_uiState.value.activeAttempt?.attemptId == attemptId && _uiState.value.result == null) {
                delay(1000)
                val next = _uiState.value.remainingSeconds - 1
                if (next <= 0) {
                    _uiState.value = _uiState.value.copy(remainingSeconds = 0)
                    submitAttempt()
                    break
                } else {
                    _uiState.value = _uiState.value.copy(remainingSeconds = next)
                    if (next % 30 == 0L) {
                        autosaveAll(attemptId)
                    }
                }
            }
        }
    }

    fun updateAnswer(questionId: String, selectedOptionIds: List<String>, textAnswer: String) {
        val current = _uiState.value.selectedAnswers.toMutableMap()
        current[questionId] = Pair(selectedOptionIds, textAnswer)
        _uiState.value = _uiState.value.copy(selectedAnswers = current)
        val attemptId = _uiState.value.activeAttempt?.attemptId ?: return
        viewModelScope.launch {
            val serialized = json.encodeToString(
                current.mapValues { CachedExamAnswerPayload(it.value.first, it.value.second) }
            )
            runCatching {
                examDraftDao.upsert(
                    ExamDraftEntity(
                        attemptId = attemptId,
                        examId = activeExamId.orEmpty(),
                        answersJson = serialized,
                        syncStatus = "LOCAL",
                        updatedAtMillis = System.currentTimeMillis()
                    )
                )
            }
            runCatching {
                api.autosaveExamAnswer(
                    attemptId,
                    AutosaveAnswerRequest(
                        questionId = questionId,
                        selectedOptions = selectedOptionIds.ifEmpty { null },
                        textAnswer = textAnswer.ifBlank { null }
                    )
                )
            }.onSuccess {
                runCatching {
                    examDraftDao.upsert(
                        ExamDraftEntity(
                            attemptId = attemptId,
                            examId = activeExamId.orEmpty(),
                            answersJson = serialized,
                            syncStatus = "SYNCED",
                            updatedAtMillis = System.currentTimeMillis()
                        )
                    )
                }
            }
        }
    }

    private suspend fun autosaveAll(attemptId: String) {
        _uiState.value.selectedAnswers.forEach { (qid, pair) ->
            runCatching {
                api.autosaveExamAnswer(
                    attemptId,
                    AutosaveAnswerRequest(
                        questionId = qid,
                        selectedOptions = pair.first.ifEmpty { null },
                        textAnswer = pair.second.ifBlank { null }
                    )
                )
            }
        }
    }

    fun submitAttempt() {
        val attemptId = _uiState.value.activeAttempt?.attemptId ?: return
        viewModelScope.launch {
            autosaveAll(attemptId)
            runCatching { api.submitExamAttempt(attemptId) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        result = it,
                        activeAttempt = null,
                        feedbackMessage = "Exam submitted!"
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Submit failed: ${it.localizedMessage}")
                }
        }
    }

    fun releaseResults(examId: String) {
        viewModelScope.launch {
            runCatching { api.releaseExamResults(examId) }
                .onSuccess { _uiState.value = _uiState.value.copy(feedbackMessage = "Results released") }
        }
    }

    fun loadAnalysis(examId: String) {
        viewModelScope.launch {
            runCatching { api.getExamAnalysis(examId) }
                .onSuccess { _uiState.value = _uiState.value.copy(analysis = it) }
        }
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedbackMessage = null)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExamsScreen(
    courseId: String,
    isTeacher: Boolean,
    uiState: ExamUiState,
    viewModel: ExamViewModel,
    onBack: () -> Unit,
    autoStartExamId: String? = null
) {
    LaunchedEffect(courseId, autoStartExamId) {
        viewModel.loadExams(courseId, isTeacher, autoStartExamId)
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

    var showCreateQuestion by remember { mutableStateOf(false) }
    var showCreateExam by remember { mutableStateOf(false) }
    var showAnalysisDialog by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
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
                        Text("Examinations", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium)
                    }
                    if (isTeacher && uiState.activeAttempt == null) {
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            TextButton(onClick = { showCreateQuestion = true }) { Text("+ Question") }
                            FilledTonalButton(onClick = { showCreateExam = true }, shape = CircleShape) { Text("+ Exam") }
                        }
                    }
                }
            }
        }
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                uiState.activeAttempt != null -> {
                    val att = uiState.activeAttempt
                    val mins = uiState.remainingSeconds / 60
                    val secs = uiState.remainingSeconds % 60
                    Column(Modifier.fillMaxSize()) {
                        Surface(
                            color = MaterialTheme.colorScheme.primaryContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Icon(Icons.Default.Timer, null, tint = MaterialTheme.colorScheme.onPrimaryContainer)
                                    Text(
                                        text = "%02d:%02d remaining".format(mins, secs),
                                        style = MaterialTheme.typography.titleSmall.copy(
                                            fontFamily = FontFamily.Monospace,
                                            fontFeatureSettings = "tnum"
                                        ),
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                }
                                Button(onClick = { viewModel.submitAttempt() }, shape = CircleShape) {
                                    Text("Submit")
                                }
                            }
                        }
                        LazyColumn(
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(att.questions) { q ->
                                val cur = uiState.selectedAnswers[q.id] ?: Pair(emptyList(), "")
                                ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text(q.content, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                            StatusChip("${q.points.toInt()} pts", mono = true)
                                        }
                                        if (q.type == "MCQ" || q.type == "TRUE_FALSE") {
                                            q.options.forEach { opt ->
                                                val optId = opt.id ?: opt.content
                                                Row(verticalAlignment = Alignment.CenterVertically) {
                                                    RadioButton(
                                                        selected = cur.first.contains(optId),
                                                        onClick = { viewModel.updateAnswer(q.id, listOf(optId), "") }
                                                    )
                                                    Text(opt.content, style = MaterialTheme.typography.bodyMedium)
                                                }
                                            }
                                        } else if (q.type == "MULTI_SELECT") {
                                            q.options.forEach { opt ->
                                                val optId = opt.id ?: opt.content
                                                Row(verticalAlignment = Alignment.CenterVertically) {
                                                    Checkbox(
                                                        checked = cur.first.contains(optId),
                                                        onCheckedChange = { checked ->
                                                            val next = if (checked) cur.first + optId else cur.first - optId
                                                            viewModel.updateAnswer(q.id, next, "")
                                                        }
                                                    )
                                                    Text(opt.content, style = MaterialTheme.typography.bodyMedium)
                                                }
                                            }
                                        } else {
                                            OutlinedTextField(
                                                value = cur.second,
                                                onValueChange = { viewModel.updateAnswer(q.id, emptyList(), it) },
                                                label = { Text("Your answer") },
                                                minLines = if (q.type == "LONG_ANSWER") 4 else 1,
                                                shape = RoundedCornerShape(12.dp),
                                                modifier = Modifier.fillMaxWidth()
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                uiState.result != null -> {
                    val res = uiState.result
                    Column(
                        Modifier.fillMaxSize().padding(20.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                            Column(
                                Modifier.fillMaxWidth().padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(
                                    modifier = Modifier.size(56.dp).clip(CircleShape).background(ext.successContainer),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.CheckCircle, null, tint = ext.onSuccessContainer, modifier = Modifier.size(30.dp))
                                }
                                Text("Exam Submitted", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Medium)
                                StatusChip(res.status, isPositive = true)
                                Text(
                                    "Auto-marked: ${res.autoScore ?: "-"} · Final: ${res.finalScore ?: "Pending review"}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                res.message?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                                Spacer(Modifier.height(6.dp))
                                Button(onClick = { viewModel.loadExams(courseId, isTeacher) }, shape = CircleShape) {
                                    Text("Back to exams")
                                }
                            }
                        }
                    }
                }

                uiState.isLoading -> LoadingView("Loading exams...")

                uiState.exams.isEmpty() -> EmptyStateView(
                    "No examinations yet",
                    if (isTeacher) "Add questions to your bank and create a timed exam." else "No exams scheduled in this class."
                )

                else -> {
                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(uiState.exams, key = { it.id }) { exam ->
                            ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Row(
                                        Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier.size(42.dp).clip(CircleShape).background(courseTheme.primary),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(Icons.Default.Quiz, null, tint = Color.White, modifier = Modifier.size(20.dp))
                                        }
                                        Column(Modifier.weight(1f)) {
                                            Text(exam.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium)
                                            Text(
                                                "${exam.durationMinutes} min · Starts ${formatFriendlyDateTime(exam.startsAt)}",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        StatusChip(exam.status, isPositive = exam.status == "PUBLISHED")
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (!isTeacher) {
                                            Button(onClick = { viewModel.startAttempt(exam.id) }, shape = CircleShape) {
                                                Text("Start / Resume")
                                            }
                                        } else {
                                            OutlinedButton(onClick = { viewModel.releaseResults(exam.id) }, shape = CircleShape) {
                                                Text("Release results")
                                            }
                                            FilledTonalButton(
                                                onClick = {
                                                    viewModel.loadAnalysis(exam.id)
                                                    showAnalysisDialog = true
                                                },
                                                shape = CircleShape
                                            ) {
                                                Text("Analysis")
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

    if (showCreateQuestion) {
        var content by remember { mutableStateOf("") }
        var optA by remember { mutableStateOf("") }
        var optB by remember { mutableStateOf("") }
        var correctIsA by remember { mutableStateOf(true) }
        AlertDialog(
            onDismissRequest = { showCreateQuestion = false },
            title = { Text("Add question") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = content, onValueChange = { content = it }, label = { Text("Question prompt") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = optA, onValueChange = { optA = it }, label = { Text("Option A") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = optB, onValueChange = { optB = it }, label = { Text("Option B") }, shape = RoundedCornerShape(12.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = correctIsA, onCheckedChange = { correctIsA = it })
                        Text("Option A is correct")
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (content.isNotBlank() && optA.isNotBlank() && optB.isNotBlank()) {
                            showCreateQuestion = false
                            viewModel.createQuestion(
                                courseId,
                                CreateQuestionRequest(
                                    type = "MCQ",
                                    content = content.trim(),
                                    points = 5.0,
                                    options = listOf(
                                        QuestionOptionInputDto(content = optA.trim(), isCorrect = correctIsA),
                                        QuestionOptionInputDto(content = optB.trim(), isCorrect = !correctIsA)
                                    )
                                )
                            )
                        }
                    },
                    shape = CircleShape
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showCreateQuestion = false }) { Text("Cancel") } }
        )
    }

    if (showCreateExam) {
        var title by remember { mutableStateOf("") }
        var duration by remember { mutableStateOf("30") }
        var windowDays by remember { mutableIntStateOf(7) }
        var randomize by remember { mutableStateOf(true) }
        val selectedQs = remember(uiState.questionBank) { uiState.questionBank.map { it.id }.toSet() }

        AlertDialog(
            onDismissRequest = { showCreateExam = false },
            title = { Text("Create exam") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Exam title") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = duration, onValueChange = { duration = it }, label = { Text("Duration (minutes)") }, shape = RoundedCornerShape(12.dp))
                    Text("Availability window", style = MaterialTheme.typography.labelLarge)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(1 to "24 hours", 3 to "3 days", 7 to "1 week", 14 to "2 weeks").forEach { (days, lbl) ->
                            FilterChip(selected = windowDays == days, onClick = { windowDays = days }, label = { Text(lbl) })
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = randomize, onCheckedChange = { randomize = it })
                        Text("Randomize questions & options")
                    }
                    StatusChip("Questions selected: ${selectedQs.size}/${uiState.questionBank.size}")
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (title.isNotBlank() && selectedQs.isNotEmpty()) {
                            showCreateExam = false
                            val now = Instant.now()
                            val end = now.plus(windowDays.toLong(), ChronoUnit.DAYS)
                            viewModel.createExam(
                                courseId,
                                CreateExamRequest(
                                    title = title.trim(),
                                    durationMinutes = (duration.toIntOrNull() ?: 30).coerceAtLeast(1),
                                    startsAt = now.toString(),
                                    endsAt = end.toString(),
                                    randomizeQuestions = randomize,
                                    randomizeOptions = randomize,
                                    questionIds = selectedQs.toList()
                                )
                            )
                        }
                    },
                    enabled = title.isNotBlank() && selectedQs.isNotEmpty(),
                    shape = CircleShape
                ) { Text("Publish exam") }
            },
            dismissButton = { TextButton(onClick = { showCreateExam = false }) { Text("Cancel") } }
        )
    }

    if (showAnalysisDialog) {
        AlertDialog(
            onDismissRequest = { showAnalysisDialog = false },
            title = { Text("Question analysis") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (uiState.analysis.isEmpty()) Text("No responses recorded yet.")
                    uiState.analysis.forEach { qa ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(12.dp)) {
                                Text(qa.content ?: "Question", style = MaterialTheme.typography.titleSmall)
                                Text(
                                    "${qa.accuracyPercent}% correct · ${qa.responsesCount} response(s)",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showAnalysisDialog = false }) { Text("Close") } }
        )
    }
}
