package com.smartclass.lms.presentation.classdetail

import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.BuildConfig
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.api.validateEmailError
import com.smartclass.lms.data.repository.AuthRepository
import com.smartclass.lms.data.repository.LmsRepository
import com.smartclass.lms.presentation.common.MediaPlayerTarget
import com.smartclass.lms.presentation.common.isStreamableMediaName
import com.smartclass.lms.util.FileDownloadHelper
import com.smartclass.lms.util.SocketManager
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ClassDetailUiState(
    val isLoading: Boolean = true,
    val error: String? = null,
    val course: CourseDto? = null,
    val announcements: List<AnnouncementDto> = emptyList(),
    val classwork: List<AssignmentDto> = emptyList(),
    val topics: List<TopicDto> = emptyList(),
    val members: MembersResponseDto = MembersResponseDto(),
    val invitations: List<InvitationDto> = emptyList(),
    val gradebook: GradebookDto? = null,
    val rubrics: List<RubricDto> = emptyList(),
    val currentUserId: String = "",
    val effectivePermissions: Set<String> = emptySet(),
    val streamFilter: String = "all",
    val classworkSearch: String = "",
    val selectedTopicId: String? = null,
    val statusFilter: String? = null,
    val favouritesOnly: Boolean = false,
    val activeMediaTarget: MediaPlayerTarget? = null,
    val feedbackMessage: String? = null
)

@HiltViewModel
class ClassDetailViewModel @Inject constructor(
    private val api: SmartClassApi,
    private val lmsRepository: LmsRepository,
    private val authRepository: AuthRepository,
    private val socketManager: SocketManager,
    private val fileDownloadHelper: FileDownloadHelper
) : ViewModel() {

    private val _uiState = MutableStateFlow(ClassDetailUiState())
    val uiState: StateFlow<ClassDetailUiState> = _uiState.asStateFlow()

    private var currentCourseId: String? = null

    init {
        viewModelScope.launch {
            socketManager.courseUpdates.collect { updatedCourseId ->
                if (updatedCourseId == currentCourseId) {
                    refreshStreamOnly(updatedCourseId)
                }
            }
        }
    }

    fun loadClass(courseId: String) {
        currentCourseId = courseId
        socketManager.connectAndJoinCourse(courseId)
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            val course = runCatching { api.getClassDetail(courseId) }.getOrNull()
            val stream = lmsRepository.refreshStream(courseId, _uiState.value.streamFilter).getOrDefault(emptyList())
            val topics = runCatching { api.listTopics(courseId) }.getOrDefault(emptyList())
            val classwork = lmsRepository.refreshClasswork(
                courseId,
                topicId = _uiState.value.selectedTopicId,
                status = _uiState.value.statusFilter,
                search = _uiState.value.classworkSearch.ifBlank { null },
                favouritesOnly = if (_uiState.value.favouritesOnly) true else null
            ).getOrDefault(emptyList())
            val members = runCatching { api.listMembers(courseId) }.getOrDefault(MembersResponseDto())
            val gradebook = runCatching { api.getGradebook(courseId) }.getOrNull()
            val rubrics = runCatching { api.listRubrics(courseId) }.getOrDefault(emptyList())
            val invites = runCatching { api.listClassInvitations(courseId) }.getOrDefault(emptyList())
            val myPerms = runCatching { api.getMyRbacPermissions().permissions.toSet() }
                .getOrDefault(_uiState.value.effectivePermissions)
            val myUid = authRepository.getActiveSession()?.userId.orEmpty()

            _uiState.value = _uiState.value.copy(
                isLoading = false,
                course = course,
                announcements = stream,
                topics = topics,
                classwork = classwork,
                members = members,
                gradebook = gradebook,
                rubrics = rubrics,
                invitations = invites,
                currentUserId = myUid,
                effectivePermissions = myPerms
            )
        }
    }

    private fun refreshStreamOnly(courseId: String) {
        viewModelScope.launch {
            lmsRepository.refreshStream(courseId, _uiState.value.streamFilter)
                .onSuccess { _uiState.value = _uiState.value.copy(announcements = it) }
        }
    }

    fun setStreamFilter(filter: String) {
        val cid = currentCourseId ?: return
        _uiState.value = _uiState.value.copy(streamFilter = filter)
        refreshStreamOnly(cid)
    }

    fun setClassworkFilters(
        search: String = _uiState.value.classworkSearch,
        topicId: String? = _uiState.value.selectedTopicId,
        status: String? = _uiState.value.statusFilter,
        favouritesOnly: Boolean = _uiState.value.favouritesOnly
    ) {
        val cid = currentCourseId ?: return
        _uiState.value = _uiState.value.copy(
            classworkSearch = search,
            selectedTopicId = topicId,
            statusFilter = status,
            favouritesOnly = favouritesOnly
        )
        viewModelScope.launch {
            lmsRepository.refreshClasswork(
                cid,
                topicId = topicId,
                status = status,
                search = search.ifBlank { null },
                favouritesOnly = if (favouritesOnly) true else null
            ).onSuccess { _uiState.value = _uiState.value.copy(classwork = it) }
        }
    }

    fun postAnnouncement(
        content: String,
        status: String = "PUBLISHED",
        isImportant: Boolean = false,
        isPinned: Boolean = false,
        scheduledAt: String? = null,
        attachmentUris: List<Uri> = emptyList()
    ) {
        val cid = currentCourseId ?: return
        val cleanContent = content.trim()
        if (cleanContent.isBlank()) {
            _uiState.value = _uiState.value.copy(feedbackMessage = "Announcement message cannot be empty")
            return
        }
        viewModelScope.launch {
            runCatching {
                val uploaded = attachmentUris.map { uri ->
                    val f = lmsRepository.uploadUri(uri).getOrThrow()
                    AttachmentInputDto(fileObjectId = f.id, attachmentType = "FILE", displayName = f.originalName)
                }
                api.createAnnouncement(
                    cid,
                    CreateAnnouncementRequest(
                        content = cleanContent,
                        status = status,
                        isImportant = isImportant,
                        isPinned = isPinned,
                        scheduledAt = scheduledAt?.trim()?.ifBlank { null },
                        attachments = uploaded
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Announcement ${status.lowercase()}")
                refreshStreamOnly(cid)
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage("Failed to post announcement"))
            }
        }
    }

    fun togglePin(aid: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.togglePin(cid, aid) }
                .onSuccess { refreshStreamOnly(cid) }
        }
    }

    fun deleteAnnouncement(aid: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.deleteAnnouncement(cid, aid) }
                .onSuccess { refreshStreamOnly(cid) }
        }
    }

    fun editAnnouncement(aid: String, newContent: String) {
        val cid = currentCourseId ?: return
        val clean = newContent.trim()
        if (clean.isBlank()) {
            _uiState.value = _uiState.value.copy(feedbackMessage = "Announcement content cannot be empty")
            return
        }
        viewModelScope.launch {
            runCatching { api.updateAnnouncement(cid, aid, UpdateAnnouncementRequest(content = clean)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Post updated")
                    refreshStreamOnly(cid)
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Edit failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun reuseClassworkPost(sourceId: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.reusePost(cid, sourceId) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Reused post as draft: ${it.title}")
                    setClassworkFilters()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Reuse failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun deleteClassworkItem(aid: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.deleteAssignment(cid, aid) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Classwork archived")
                    setClassworkFilters()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage())
                }
        }
    }

    fun updateGradingSettings(gradingMode: String, missingWorkPolicy: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.updateGradingSettings(cid, UpdateGradingSettingsRequest(gradingMode, missingWorkPolicy)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Grading settings updated")
                    loadClass(cid)
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage())
                }
        }
    }

    fun addStreamComment(aid: String, content: String) {
        val cid = currentCourseId ?: return
        val clean = content.trim()
        if (clean.isBlank()) return
        viewModelScope.launch {
            runCatching { api.addStreamComment(cid, aid, CreateCommentRequest(clean)) }
                .onSuccess { refreshStreamOnly(cid) }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Comment failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun createTopic(name: String) {
        val cid = currentCourseId ?: return
        val clean = name.trim()
        if (clean.isBlank()) return
        viewModelScope.launch {
            runCatching { api.createTopic(cid, CreateTopicRequest(clean)) }
                .onSuccess { loadClass(cid) }
                .onFailure { _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage()) }
        }
    }

    fun toggleBookmark(assignmentId: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.toggleBookmark(cid, assignmentId, BookmarkRequest()) }
                .onSuccess { setClassworkFilters() }
        }
    }

    fun inviteMember(email: String, role: String) {
        val cid = currentCourseId ?: return
        val cleanEmail = email.trim().lowercase().ifBlank { null }
        if (cleanEmail != null) {
            val emailErr = validateEmailError(cleanEmail)
            if (emailErr != null) {
                _uiState.value = _uiState.value.copy(feedbackMessage = emailErr)
                return
            }
        }
        viewModelScope.launch {
            runCatching { api.inviteMember(cid, InviteMemberRequest(cleanEmail, role)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Invitation created (token: ${it.token})")
                    loadClass(cid)
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Invite failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun muteMember(userId: String, muted: Boolean) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.muteMember(cid, userId, MuteMemberRequest(muted)) }
                .onSuccess { loadClass(cid) }
        }
    }

    fun bulkMuteAllStudents(muted: Boolean) {
        val cid = currentCourseId ?: return
        val ids = _uiState.value.members.students.map { it.userId }
        if (ids.isEmpty()) return
        viewModelScope.launch {
            runCatching { api.bulkMuteMembers(cid, BulkMuteRequest(ids, muted)) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        feedbackMessage = if (muted) "Muted ${ids.size} student(s)" else "Unmuted ${ids.size} student(s)"
                    )
                    loadClass(cid)
                }
        }
    }

    fun removeMember(userId: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.removeMember(cid, userId) }
                .onSuccess { loadClass(cid) }
        }
    }

    fun resetClassCode() {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.resetClassCode(cid) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "New code: ${it.classCode}")
                    loadClass(cid)
                }
        }
    }

    fun updateClassSettings(req: UpdateClassRequest, onSaved: () -> Unit = {}) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.updateClass(cid, req) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(course = it, feedbackMessage = "Class settings saved")
                    onSaved()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Save failed: ${it.toReadableMessage()}")
                }
        }
    }

    fun exportGradebookCsv() {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            fileDownloadHelper.exportGradebookCsvAndShare(cid, _uiState.value.course?.name)
                .onSuccess { msg ->
                    _uiState.value = _uiState.value.copy(feedbackMessage = msg)
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Export failed: ${it.localizedMessage}")
                }
        }
    }

    fun openAttachment(att: AttachmentDto) {
        val fid = att.fileObjectId ?: return
        val name = att.displayName
        viewModelScope.launch {
            if (isStreamableMediaName(name)) {
                runCatching { api.getSignedStreamUrl(fid) }
                    .onSuccess { signed ->
                        val base = BuildConfig.API_BASE_URL.trimEnd('/') + "/"
                        _uiState.value = _uiState.value.copy(
                            activeMediaTarget = MediaPlayerTarget(
                                fileId = fid,
                                title = name ?: signed.originalName,
                                mimeType = signed.mimeType,
                                streamUrl = base + signed.streamPath.trimStart('/')
                            )
                        )
                    }
                    .onFailure {
                        downloadAttachmentExternally(fid, name)
                    }
            } else {
                downloadAttachmentExternally(fid, name)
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

    fun archiveClass(onDone: () -> Unit) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching { api.archiveOrDeleteClass(cid, permanent = false) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Class archived")
                    onDone()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Archive failed: ${it.localizedMessage}")
                }
        }
    }

    fun unenrollFromClass(onDone: () -> Unit) {
        val cid = currentCourseId ?: return
        val myUid = authRepository.getActiveSession()?.userId ?: return
        viewModelScope.launch {
            runCatching { api.removeMember(cid, myUid) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Unenrolled from class")
                    onDone()
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(feedbackMessage = "Could not unenroll: ${it.localizedMessage}")
                }
        }
    }

    fun sendDirectMessage(recipientId: String, subject: String, message: String) {
        val cid = currentCourseId ?: return
        val cleanSubject = subject.trim()
        val cleanBody = message.trim()
        if (cleanSubject.length < 2 || cleanBody.isBlank()) {
            _uiState.value = _uiState.value.copy(feedbackMessage = "Subject and message are required")
            return
        }
        viewModelScope.launch {
            runCatching {
                if (isTeacher()) {
                    api.sendTeacherDirectMessage(
                        TeacherDirectMessageRequest(
                            recipientId = recipientId,
                            courseId = cid,
                            subject = cleanSubject,
                            message = cleanBody
                        )
                    )
                } else {
                    api.sendStudentDirectMessage(
                        StudentDirectMessageRequest(
                            recipientId = recipientId,
                            courseId = cid,
                            subject = cleanSubject,
                            message = cleanBody
                        )
                    )
                }
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Message sent")
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage("Message blocked"))
            }
        }
    }

    fun reportMessage(announcementId: String, reason: String) {
        val cid = currentCourseId ?: return
        viewModelScope.launch {
            runCatching {
                api.reportAnnouncement(cid, announcementId, ReportMessageRequest(reason.trim().ifBlank { "Inappropriate content" }))
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedbackMessage = "Message reported to class teacher")
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedbackMessage = it.toReadableMessage("Could not report message"))
            }
        }
    }

    fun isTeacher(): Boolean {
        val role = _uiState.value.course?.myRole
        val globalRoles = authRepository.getActiveSession()?.roles.orEmpty()
        return role == "TEACHER" || role == "CO_TEACHER" || globalRoles.contains("ADMIN")
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedbackMessage = null)
    }
}
