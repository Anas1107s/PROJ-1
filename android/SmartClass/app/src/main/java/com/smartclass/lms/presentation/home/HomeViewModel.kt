package com.smartclass.lms.presentation.home

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.db.entity.SubmissionDraftEntity
import com.smartclass.lms.data.local.AppPreferences
import com.smartclass.lms.data.repository.AuthRepository
import com.smartclass.lms.data.repository.LmsRepository
import com.smartclass.lms.util.OfflineSyncWorker
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

data class HomeUiState(
    val isLoading: Boolean = true,
    val isCreatingClass: Boolean = false,
    val error: String? = null,
    val courses: List<CourseDto> = emptyList(),
    val archivedCourses: List<CourseDto> = emptyList(),
    val hiddenCourseIds: Set<String> = emptySet(),
    val syncOverCellular: Boolean = true,
    val pendingInvitations: List<InvitationDto> = emptyList(),
    val offlineDrafts: List<SubmissionDraftEntity> = emptyList(),
    val studentDashboard: StudentDashboardDto? = null,
    val teacherDashboard: TeacherDashboardDto? = null,
    val adminDashboard: AdminDashboardDto? = null,
    val guardianSummaries: List<GuardianSummaryDto> = emptyList(),
    val unreadNotifications: Int = 0,
    val pendingSyncCount: Int = 0,
    val effectivePermissions: Set<String> = emptySet(),
    val actionFeedback: String? = null
)

@HiltViewModel
class HomeViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val api: SmartClassApi,
    private val lmsRepository: LmsRepository,
    private val authRepository: AuthRepository,
    private val appPreferences: AppPreferences
) : ViewModel() {

    private val _uiState = MutableStateFlow(HomeUiState())
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            lmsRepository.observeCachedCourses().collect { cached ->
                if (_uiState.value.courses.isEmpty() && cached.isNotEmpty()) {
                    _uiState.value = _uiState.value.copy(
                        courses = cached.map {
                            CourseDto(
                                id = it.id,
                                institutionId = it.institutionId,
                                ownerId = it.ownerId,
                                ownerName = it.ownerName,
                                name = it.name,
                                section = it.section,
                                subject = it.subject,
                                room = it.room,
                                description = it.description,
                                classCode = it.classCode,
                                codeEnabled = it.codeEnabled,
                                status = it.status,
                                meetingLink = it.meetingLink,
                                streamPermission = it.streamPermission,
                                myRole = it.myRole,
                                isMuted = it.isMuted
                            )
                        }
                    )
                }
            }
        }
        viewModelScope.launch {
            lmsRepository.observePendingSyncCount().collect { count ->
                _uiState.value = _uiState.value.copy(pendingSyncCount = count)
            }
        }
        viewModelScope.launch {
            lmsRepository.observeAllOfflineDrafts().collect { drafts ->
                _uiState.value = _uiState.value.copy(offlineDrafts = drafts)
            }
        }
        viewModelScope.launch {
            lmsRepository.observeUnreadNotificationCount().collect { count ->
                _uiState.value = _uiState.value.copy(unreadNotifications = count)
            }
        }
        viewModelScope.launch {
            appPreferences.uiPreferences.collect { prefs ->
                _uiState.value = _uiState.value.copy(
                    hiddenCourseIds = prefs.hiddenCourseIds,
                    syncOverCellular = prefs.syncOverCellular
                )
            }
        }
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val roles = authRepository.getActiveSession()?.roles.orEmpty()

            val classesRes = lmsRepository.refreshClasses()
            runCatching { lmsRepository.refreshNotifications() }
            val myPerms = runCatching { api.getMyRbacPermissions().permissions.toSet() }
                .getOrDefault(_uiState.value.effectivePermissions)
            val archived = runCatching { api.listClasses(status = "ARCHIVED") }.getOrDefault(emptyList())
            val invites = runCatching { api.listMyInvitations() }.getOrDefault(emptyList())

            var studentDash: StudentDashboardDto? = null
            var teacherDash: TeacherDashboardDto? = null
            var adminDash: AdminDashboardDto? = null
            var guardianList: List<GuardianSummaryDto> = emptyList()

            if (roles.contains("ADMIN")) {
                adminDash = runCatching { api.getAdminDashboard() }.getOrNull()
            }
            if (roles.contains("GUARDIAN") && !roles.contains("STUDENT") && !roles.contains("TEACHER")) {
                guardianList = runCatching { api.getGuardianSummaries() }.getOrDefault(emptyList())
            } else {
                teacherDash = runCatching { api.getTeacherDashboard() }.getOrNull()
                studentDash = runCatching { api.getStudentDashboard() }.getOrNull()
            }

            classesRes
                .onSuccess { list ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        courses = list,
                        archivedCourses = archived,
                        pendingInvitations = invites,
                        studentDashboard = studentDash,
                        teacherDashboard = teacherDash,
                        adminDashboard = adminDash,
                        guardianSummaries = guardianList,
                        effectivePermissions = myPerms
                    )
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        archivedCourses = archived,
                        pendingInvitations = invites,
                        error = if (_uiState.value.courses.isEmpty()) err.localizedMessage else null,
                        studentDashboard = studentDash,
                        teacherDashboard = teacherDash,
                        adminDashboard = adminDash,
                        guardianSummaries = guardianList,
                        effectivePermissions = myPerms
                    )
                }
        }
    }

    fun joinClassByCode(code: String) {
        viewModelScope.launch {
            runCatching { api.joinByCode(JoinClassRequest(code.trim().uppercase())) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Joined ${it.name}")
                    refresh()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Unable to join: ${it.toReadableMessage()}")
                }
        }
    }

    fun createClass(
        name: String,
        section: String,
        subject: String,
        room: String,
        description: String? = null,
        onCreated: (String) -> Unit = {}
    ) {
        val cleanName = name.trim()
        if (cleanName.length < 2) {
            _uiState.value = _uiState.value.copy(actionFeedback = "Class name must be at least 2 characters")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isCreatingClass = true, actionFeedback = null)
            runCatching {
                api.createClass(
                    CreateClassRequest(
                        name = cleanName,
                        section = section.trim().ifBlank { null },
                        subject = subject.trim().ifBlank { null },
                        room = room.trim().ifBlank { null },
                        description = description?.trim()?.ifBlank { null }
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(
                    isCreatingClass = false,
                    actionFeedback = "Created class ${it.name}"
                )
                refresh()
                onCreated(it.id)
            }.onFailure {
                _uiState.value = _uiState.value.copy(
                    isCreatingClass = false,
                    actionFeedback = "Failed: ${it.toReadableMessage()}"
                )
            }
        }
    }

    fun acceptInvitation(token: String) {
        viewModelScope.launch {
            runCatching { api.acceptInvitation(AcceptInvitationRequest(token.trim())) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Joined class via invitation")
                    refresh()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Could not accept: ${it.toReadableMessage()}")
                }
        }
    }

    fun declineInvitation(invitationId: String) {
        viewModelScope.launch {
            runCatching { api.declineInvitation(invitationId) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Invitation declined")
                    refresh()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Could not decline: ${it.toReadableMessage()}")
                }
        }
    }

    fun archiveClass(courseId: String) {
        viewModelScope.launch {
            runCatching { api.archiveOrDeleteClass(courseId, permanent = false) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Class archived")
                    refresh()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Archive failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun restoreArchivedClass(courseId: String) {
        viewModelScope.launch {
            runCatching { api.updateClass(courseId, UpdateClassRequest(status = "ACTIVE")) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Restored ${it.name}")
                    refresh()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Restore failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun unenrollClass(courseId: String) {
        val myUid = authRepository.getActiveSession()?.userId ?: return
        viewModelScope.launch {
            runCatching { api.removeMember(courseId, myUid) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Unenrolled from class")
                    refresh()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Unenroll failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun deleteOfflineDraft(assignmentId: String) {
        viewModelScope.launch {
            lmsRepository.deleteOfflineDraft(assignmentId)
            _uiState.value = _uiState.value.copy(actionFeedback = "Draft removed")
        }
    }

    fun hideClass(courseId: String) {
        viewModelScope.launch {
            appPreferences.hideCourse(courseId)
            _uiState.value = _uiState.value.copy(actionFeedback = "Class hidden from home feed")
        }
    }

    fun unhideClass(courseId: String) {
        viewModelScope.launch {
            appPreferences.unhideCourse(courseId)
            _uiState.value = _uiState.value.copy(actionFeedback = "Class restored to home feed")
        }
    }

    fun reportClassAbuse(courseId: String, reason: String) {
        viewModelScope.launch {
            runCatching { api.reportAbuse(courseId, ReportAbuseRequest(reason)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Abuse report submitted to institution administrators")
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(actionFeedback = "Report failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun triggerSync() {
        OfflineSyncWorker.enqueue(context, allowCellular = _uiState.value.syncOverCellular)
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(actionFeedback = null)
    }
}
