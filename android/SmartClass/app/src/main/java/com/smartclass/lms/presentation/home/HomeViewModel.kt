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
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class DashboardRole(val label: String) {
    STUDENT("Student"),
    TEACHER("Teacher"),
    GUARDIAN("Parent"),
    ADMIN("Admin")
}

fun resolveAvailableDashboardRoles(rawRoles: List<String>): List<DashboardRole> {
    val roles = rawRoles.map { it.uppercase() }.toSet()
    val result = mutableListOf<DashboardRole>()
    if ("ADMIN" in roles) result.add(DashboardRole.ADMIN)
    if ("TEACHER" in roles || "CO_TEACHER" in roles) result.add(DashboardRole.TEACHER)
    if ("GUARDIAN" in roles) result.add(DashboardRole.GUARDIAN)
    if ("STUDENT" in roles) result.add(DashboardRole.STUDENT)
    if (result.isEmpty()) result.add(DashboardRole.STUDENT)
    return result
}

data class HomeUiState(
    val isLoading: Boolean = true,
    val isCreatingClass: Boolean = false,
    val error: String? = null,
    val availableRoles: List<DashboardRole> = listOf(DashboardRole.STUDENT),
    val selectedRole: DashboardRole = DashboardRole.STUDENT,
    val courses: List<CourseDto> = emptyList(),
    val archivedCourses: List<CourseDto> = emptyList(),
    val hiddenCourseIds: Set<String> = emptySet(),
    val syncOverCellular: Boolean = true,
    val pendingInvitations: List<InvitationDto> = emptyList(),
    val offlineDrafts: List<SubmissionDraftEntity> = emptyList(),
    val studentDashboard: StudentDashboardDto? = null,
    val teacherDashboard: TeacherDashboardDto? = null,
    val adminDashboard: AdminDashboardDto? = null,
    val guardianDashboard: GuardianDashboardDto? = null,
    val selectedChildId: String? = null,
    val guardianSummaries: List<GuardianSummaryDto> = emptyList(),
    val unreadNotifications: Int = 0,
    val pendingSyncCount: Int = 0,
    val effectivePermissions: Set<String> = emptySet(),
    val actionFeedback: String? = null,
    val searchQuery: String = "",
    val searchFilter: String = "all",
    val isSearching: Boolean = false,
    val teacherSearchResult: TeacherSearchResponseDto? = null,
    val adminSearchResult: AdminSearchResponseDto? = null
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
    private var searchJob: Job? = null
    // TEMP TEST PREVIEW
    private var previewSession: com.smartclass.lms.data.local.StoredAccountSession? = null

    fun setSession(session: com.smartclass.lms.data.local.StoredAccountSession?) {
        previewSession = if (PreviewDemoData.isPreviewSession(session)) session else null
    }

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

    fun selectDashboardRole(role: DashboardRole) {
        if (role !in _uiState.value.availableRoles) return
        if (_uiState.value.selectedRole == role) return
        searchJob?.cancel()
        _uiState.value = _uiState.value.copy(
            selectedRole = role,
            studentDashboard = null,
            teacherDashboard = null,
            adminDashboard = null,
            guardianDashboard = null,
            guardianSummaries = emptyList(),
            searchQuery = "",
            searchFilter = "all",
            isSearching = false,
            teacherSearchResult = null,
            adminSearchResult = null
        )
        refresh()
    }

    fun onSearchQueryChange(query: String) {
        _uiState.value = _uiState.value.copy(searchQuery = query)
        triggerRoleSearch(query, _uiState.value.searchFilter)
    }

    fun onSearchFilterChange(filter: String) {
        _uiState.value = _uiState.value.copy(searchFilter = filter)
        if (_uiState.value.searchQuery.trim().length >= 2) {
            triggerRoleSearch(_uiState.value.searchQuery, filter)
        }
    }

    fun clearSearch() {
        searchJob?.cancel()
        _uiState.value = _uiState.value.copy(
            searchQuery = "",
            isSearching = false,
            teacherSearchResult = null,
            adminSearchResult = null
        )
    }

    private fun triggerRoleSearch(rawQuery: String, filter: String) {
        searchJob?.cancel()
        val trimmed = rawQuery.trim()
        if (trimmed.length < 2) {
            _uiState.value = _uiState.value.copy(
                isSearching = false,
                teacherSearchResult = null,
                adminSearchResult = null
            )
            return
        }
        val activeRole = _uiState.value.selectedRole
        if (activeRole != DashboardRole.TEACHER && activeRole != DashboardRole.ADMIN) return

        searchJob = viewModelScope.launch {
            if (previewSession != null) {
                if (activeRole == DashboardRole.TEACHER) {
                    _uiState.value = _uiState.value.copy(
                        isSearching = false,
                        teacherSearchResult = PreviewDemoData.searchTeacher(trimmed, filter)
                    )
                } else {
                    _uiState.value = _uiState.value.copy(
                        isSearching = false,
                        adminSearchResult = PreviewDemoData.searchAdmin(trimmed, filter)
                    )
                }
                return@launch
            }
            delay(220)
            _uiState.value = _uiState.value.copy(isSearching = true)
            if (activeRole == DashboardRole.TEACHER) {
                val res = runCatching { api.teacherSearch(trimmed, type = filter, limit = 10) }.getOrNull()
                _uiState.value = _uiState.value.copy(
                    isSearching = false,
                    teacherSearchResult = res ?: TeacherSearchResponseDto()
                )
            } else {
                val res = runCatching { api.adminSearch(trimmed, type = filter, limit = 10) }.getOrNull()
                _uiState.value = _uiState.value.copy(
                    isSearching = false,
                    adminSearchResult = res ?: AdminSearchResponseDto()
                )
            }
        }
    }

    fun selectGuardianChild(studentId: String) {
        _uiState.value = _uiState.value.copy(selectedChildId = studentId)
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            // TEMP TEST PREVIEW — return instant mock data with zero network calls
            val preview = previewSession
            if (preview != null) {
                val available = resolveAvailableDashboardRoles(preview.roles)
                val activeRole = available.first()
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    error = null,
                    availableRoles = available,
                    selectedRole = activeRole,
                    courses = when (activeRole) {
                        DashboardRole.TEACHER -> PreviewDemoData.teacherCourses
                        DashboardRole.STUDENT -> PreviewDemoData.studentCourses
                        else -> emptyList()
                    },
                    archivedCourses = emptyList(),
                    pendingInvitations = emptyList(),
                    studentDashboard = if (activeRole == DashboardRole.STUDENT) PreviewDemoData.studentDashboard else null,
                    teacherDashboard = if (activeRole == DashboardRole.TEACHER) PreviewDemoData.teacherDashboard else null,
                    adminDashboard = if (activeRole == DashboardRole.ADMIN) PreviewDemoData.adminDashboard else null,
                    guardianDashboard = if (activeRole == DashboardRole.GUARDIAN) PreviewDemoData.guardianDashboard else null,
                    unreadNotifications = if (activeRole == DashboardRole.STUDENT) 2 else 0,
                    effectivePermissions = PreviewDemoData.permissionsForRole(activeRole)
                )
                return@launch
            }
            val rawRoles = authRepository.getActiveSession()?.roles.orEmpty()
            val available = resolveAvailableDashboardRoles(rawRoles)
            val activeRole = if (_uiState.value.selectedRole in available) {
                _uiState.value.selectedRole
            } else {
                available.first()
            }

            _uiState.value = _uiState.value.copy(
                isLoading = true,
                error = null,
                availableRoles = available,
                selectedRole = activeRole
            )

            runCatching { lmsRepository.refreshNotifications() }
            val myPerms = runCatching { api.getMyRbacPermissions().permissions.toSet() }
                .getOrDefault(_uiState.value.effectivePermissions)

            var studentDash: StudentDashboardDto? = null
            var teacherDash: TeacherDashboardDto? = null
            var adminDash: AdminDashboardDto? = null
            var guardianDash: GuardianDashboardDto? = null
            var guardianList: List<GuardianSummaryDto> = emptyList()
            var classesRes: Result<List<CourseDto>> = Result.success(emptyList())
            var archived: List<CourseDto> = emptyList()
            var invites: List<InvitationDto> = emptyList()

            when (activeRole) {
                DashboardRole.ADMIN -> {
                    adminDash = runCatching { api.getAdminDashboard() }.getOrNull()
                    classesRes = Result.success(emptyList())
                }
                DashboardRole.GUARDIAN -> {
                    guardianDash = runCatching {
                        api.getGuardianDashboard(_uiState.value.selectedChildId)
                    }.getOrNull()
                    guardianList = runCatching { api.getGuardianSummaries() }.getOrDefault(emptyList())
                    classesRes = Result.success(emptyList())
                }
                DashboardRole.TEACHER -> {
                    classesRes = lmsRepository.refreshClasses()
                    archived = runCatching { api.listClasses(status = "ARCHIVED") }.getOrDefault(emptyList())
                    invites = runCatching { api.listMyInvitations() }.getOrDefault(emptyList())
                    teacherDash = runCatching { api.getTeacherDashboard() }.getOrNull()
                }
                DashboardRole.STUDENT -> {
                    classesRes = lmsRepository.refreshClasses()
                    archived = runCatching { api.listClasses(status = "ARCHIVED") }.getOrDefault(emptyList())
                    invites = runCatching { api.listMyInvitations() }.getOrDefault(emptyList())
                    studentDash = runCatching { api.getStudentDashboard() }.getOrNull()
                }
            }

            classesRes
                .onSuccess { list ->
                    val roleCourses = when (activeRole) {
                        DashboardRole.TEACHER -> list.filter { it.myRole == "TEACHER" || it.myRole == "CO_TEACHER" }
                        DashboardRole.STUDENT -> list.filter { it.myRole != "TEACHER" && it.myRole != "CO_TEACHER" }
                        else -> emptyList()
                    }
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        availableRoles = available,
                        selectedRole = activeRole,
                        courses = roleCourses,
                        archivedCourses = archived,
                        pendingInvitations = invites,
                        studentDashboard = studentDash,
                        teacherDashboard = teacherDash,
                        adminDashboard = adminDash,
                        guardianDashboard = guardianDash,
                        selectedChildId = guardianDash?.selectedChildOverview?.student?.id ?: _uiState.value.selectedChildId,
                        guardianSummaries = guardianList,
                        effectivePermissions = myPerms
                    )
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        availableRoles = available,
                        selectedRole = activeRole,
                        archivedCourses = archived,
                        pendingInvitations = invites,
                        error = if (_uiState.value.courses.isEmpty()) err.localizedMessage else null,
                        studentDashboard = studentDash,
                        teacherDashboard = teacherDash,
                        adminDashboard = adminDash,
                        guardianDashboard = guardianDash,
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
