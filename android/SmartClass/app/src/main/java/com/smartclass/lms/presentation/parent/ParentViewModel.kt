package com.smartclass.lms.presentation.parent

import android.content.Context
import android.content.Intent
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.api.validateEmailError
import com.smartclass.lms.util.FileDownloadHelper
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ParentPortalUiState(
    val isLoading: Boolean = true,
    val dashboard: GuardianDashboardDto? = null,
    val selectedStudentId: String? = null,
    val requests: List<GuardianRelationshipDto> = emptyList(),
    val effectivePermissions: Set<String> = emptySet(),
    val feedback: String? = null
)

@HiltViewModel
class ParentViewModel @Inject constructor(
    private val api: SmartClassApi,
    private val fileDownloadHelper: FileDownloadHelper
) : ViewModel() {

    private val _uiState = MutableStateFlow(ParentPortalUiState())
    val uiState: StateFlow<ParentPortalUiState> = _uiState.asStateFlow()

    fun loadDashboard(studentId: String? = _uiState.value.selectedStudentId) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val dash = runCatching { api.getGuardianDashboard(studentId) }.getOrNull()
            val reqs = runCatching { api.listGuardianRequests() }.getOrDefault(emptyList())
            val perms = runCatching { api.getMyRbacPermissions().permissions.toSet() }
                .getOrDefault(_uiState.value.effectivePermissions)
            val activeId = studentId ?: dash?.selectedChildOverview?.student?.id ?: dash?.linkedChildren?.firstOrNull()?.studentId
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                dashboard = dash,
                selectedStudentId = activeId,
                requests = reqs,
                effectivePermissions = perms
            )
        }
    }

    fun selectChild(studentId: String) {
        _uiState.value = _uiState.value.copy(selectedStudentId = studentId)
        loadDashboard(studentId)
    }

    fun requestChildLink(studentEmail: String, summaryFrequency: String = "WEEKLY") {
        val clean = studentEmail.trim().lowercase()
        val emailErr = validateEmailError(clean)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(feedback = emailErr)
            return
        }
        viewModelScope.launch {
            runCatching { api.requestGuardianLink(RequestGuardianLinkRequest(clean, summaryFrequency)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedback = "Parent-child link request sent for administrator review")
                    loadDashboard()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedback = it.toReadableMessage("Could not request link"))
                }
        }
    }

    fun sendMessageToTeacher(studentId: String, teacherId: String, courseId: String, subject: String, message: String) {
        val cleanSub = subject.trim()
        val cleanBody = message.trim()
        if (cleanSub.length < 2 || cleanBody.isBlank()) {
            _uiState.value = _uiState.value.copy(feedback = "Subject and message are required")
            return
        }
        viewModelScope.launch {
            runCatching {
                api.sendGuardianTeacherMessage(
                    GuardianDirectMessageRequest(
                        studentId = studentId,
                        teacherId = teacherId,
                        courseId = courseId,
                        subject = cleanSub,
                        message = cleanBody
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedback = "Message sent to teacher")
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedback = it.toReadableMessage("Unable to send message"))
            }
        }
    }

    fun openMaterialFile(fileObjectId: String, displayName: String?) {
        viewModelScope.launch {
            fileDownloadHelper.downloadAndOpenAttachment(fileObjectId, displayName)
                .onSuccess { msg -> _uiState.value = _uiState.value.copy(feedback = msg) }
                .onFailure { _uiState.value = _uiState.value.copy(feedback = it.toReadableMessage("Download failed")) }
        }
    }

    fun downloadProgressReport(context: Context, studentId: String, studentName: String) {
        viewModelScope.launch {
            runCatching { api.downloadGuardianChildReport(studentId) }
                .onSuccess { reportJson ->
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, "SmartClass Progress Report - $studentName")
                        putExtra(Intent.EXTRA_TEXT, reportJson.toString())
                    }
                    runCatching {
                        context.startActivity(Intent.createChooser(intent, "Share Progress Report"))
                    }
                    _uiState.value = _uiState.value.copy(feedback = "Progress report generated for $studentName")
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedback = it.toReadableMessage("Report download blocked"))
                }
        }
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedback = null)
    }
}
