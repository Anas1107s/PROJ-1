package com.smartclass.lms.data.api

import com.smartclass.lms.data.api.dto.*
import kotlinx.serialization.json.JsonElement
import okhttp3.MultipartBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.*

interface SmartClassApi {

    // Auth
    @POST("auth/email-otp/send")
    suspend fun sendEmailOtp(@Body body: SendEmailOtpRequest): SendEmailOtpResponse

    @POST("auth/email-otp/verify")
    suspend fun verifyEmailOtp(@Body body: VerifyEmailOtpRequest): VerifyEmailOtpResponse

    @POST("auth/email-otp/login")
    suspend fun loginWithEmailOtp(@Body body: EmailOtpLoginRequest): AuthResponseDto

    @POST("auth/register")
    suspend fun register(@Body body: RegisterRequest): AuthResponseDto

    @POST("auth/bootstrap-institution")
    suspend fun bootstrapInstitution(@Body body: BootstrapInstitutionRequest): AuthResponseDto

    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): AuthResponseDto

    @POST("auth/firebase")
    suspend fun firebaseAuth(@Body body: FirebaseAuthRequest): AuthResponseDto

    @POST("auth/refresh")
    suspend fun refresh(@Body body: RefreshRequest): AuthResponseDto

    @POST("auth/logout")
    suspend fun logout(): MessageResponseDto

    @POST("auth/forgot-password")
    suspend fun forgotPassword(@Body body: ForgotPasswordRequest): MessageResponseDto

    @POST("auth/reset-password")
    suspend fun resetPassword(@Body body: ResetPasswordRequest): MessageResponseDto

    @POST("auth/change-password")
    suspend fun changePassword(@Body body: ChangePasswordRequest): MessageResponseDto

    @POST("auth/mfa/setup")
    suspend fun setupMfa(): MfaSetupDto

    @POST("auth/mfa/verify")
    suspend fun verifyMfa(@Body body: VerifyMfaRequest): Map<String, Boolean>

    @GET("auth/sessions")
    suspend fun listSessions(): List<SessionInfoDto>

    @DELETE("auth/sessions/{id}")
    suspend fun revokeSession(@Path("id") sessionId: String): MessageResponseDto

    // Users
    @GET("users/me")
    suspend fun getMe(): UserProfileDto

    @PATCH("users/me")
    suspend fun updateMe(@Body body: UpdateProfileRequest): UserProfileDto

    @GET("users/me/export")
    suspend fun exportMyData(): JsonElement

    @DELETE("users/me")
    suspend fun deleteMyAccount(): Map<String, Boolean>

    // Dashboards
    @GET("dashboard/student")
    suspend fun getStudentDashboard(): StudentDashboardDto

    @GET("dashboard/teacher")
    suspend fun getTeacherDashboard(): TeacherDashboardDto

    @POST("dashboard/teacher/direct-message")
    suspend fun sendTeacherDirectMessage(@Body body: TeacherDirectMessageRequest): JsonElement

    @POST("dashboard/student/direct-message")
    suspend fun sendStudentDirectMessage(@Body body: StudentDirectMessageRequest): JsonElement

    @POST("classes/{courseId}/members/direct")
    suspend fun addClassStudentDirect(
        @Path("courseId") courseId: String,
        @Body body: AddDirectMemberRequest
    ): JsonElement

    // Classes
    @GET("classes")
    suspend fun listClasses(@Query("status") status: String? = null): List<CourseDto>

    @POST("classes")
    suspend fun createClass(@Body body: CreateClassRequest): CourseDto

    @POST("classes/join")
    suspend fun joinByCode(@Body body: JoinClassRequest): CourseDto

    @GET("classes/{id}")
    suspend fun getClassDetail(@Path("id") courseId: String): CourseDto

    @PATCH("classes/{id}")
    suspend fun updateClass(@Path("id") courseId: String, @Body body: UpdateClassRequest): CourseDto

    @DELETE("classes/{id}")
    suspend fun archiveOrDeleteClass(@Path("id") courseId: String, @Query("permanent") permanent: Boolean = false): Map<String, String>

    @POST("classes/{id}/code/reset")
    suspend fun resetClassCode(@Path("id") courseId: String): ClassCodeResetDto

    @POST("classes/{id}/report-abuse")
    suspend fun reportAbuse(@Path("id") courseId: String, @Body body: ReportAbuseRequest): Map<String, String>

    // People & Invitations
    @GET("classes/{courseId}/members")
    suspend fun listMembers(@Path("courseId") courseId: String): MembersResponseDto

    @POST("classes/{courseId}/invitations")
    suspend fun inviteMember(@Path("courseId") courseId: String, @Body body: InviteMemberRequest): InvitationDto

    @GET("classes/{courseId}/invitations")
    suspend fun listClassInvitations(@Path("courseId") courseId: String): List<InvitationDto>

    @GET("invitations/mine")
    suspend fun listMyInvitations(): List<InvitationDto>

    @POST("invitations/accept")
    suspend fun acceptInvitation(@Body body: AcceptInvitationRequest): Map<String, String>

    @POST("invitations/{id}/decline")
    suspend fun declineInvitation(@Path("id") id: String): Map<String, Boolean>

    @PATCH("classes/{courseId}/members/{userId}/mute")
    suspend fun muteMember(
        @Path("courseId") courseId: String,
        @Path("userId") userId: String,
        @Body body: MuteMemberRequest
    ): Map<String, Boolean>

    @DELETE("classes/{courseId}/members/{userId}")
    suspend fun removeMember(@Path("courseId") courseId: String, @Path("userId") userId: String): Map<String, Boolean>

    @POST("classes/{courseId}/members/bulk-mute")
    suspend fun bulkMuteMembers(
        @Path("courseId") courseId: String,
        @Body body: BulkMuteRequest
    ): Map<String, Int>

    // Stream
    @GET("classes/{courseId}/announcements")
    suspend fun listStream(
        @Path("courseId") courseId: String,
        @Query("filter") filter: String? = null
    ): StreamResponseDto

    @POST("classes/{courseId}/announcements")
    suspend fun createAnnouncement(
        @Path("courseId") courseId: String,
        @Body body: CreateAnnouncementRequest
    ): AnnouncementDto

    @PATCH("classes/{courseId}/announcements/{aid}")
    suspend fun updateAnnouncement(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: UpdateAnnouncementRequest
    ): AnnouncementDto

    @POST("classes/{courseId}/announcements/{aid}/pin")
    suspend fun togglePin(@Path("courseId") courseId: String, @Path("aid") aid: String): AnnouncementDto

    @DELETE("classes/{courseId}/announcements/{aid}")
    suspend fun deleteAnnouncement(@Path("courseId") courseId: String, @Path("aid") aid: String): Map<String, Boolean>

    @POST("classes/{courseId}/announcements/{aid}/comments")
    suspend fun addStreamComment(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: CreateCommentRequest
    ): CommentDto

    @POST("classes/{courseId}/announcements/{aid}/report")
    suspend fun reportAnnouncement(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: ReportMessageRequest
    ): JsonElement

    // Classwork, Topics, Rubrics
    @GET("classes/{courseId}/topics")
    suspend fun listTopics(@Path("courseId") courseId: String): List<TopicDto>

    @POST("classes/{courseId}/topics")
    suspend fun createTopic(@Path("courseId") courseId: String, @Body body: CreateTopicRequest): TopicDto

    @GET("classes/{courseId}/classwork")
    suspend fun listClasswork(
        @Path("courseId") courseId: String,
        @Query("topicId") topicId: String? = null,
        @Query("status") status: String? = null,
        @Query("type") type: String? = null,
        @Query("search") search: String? = null,
        @Query("favouritesOnly") favouritesOnly: Boolean? = null
    ): List<AssignmentDto>

    @GET("classes/{courseId}/assignments/{aid}")
    suspend fun getAssignment(@Path("courseId") courseId: String, @Path("aid") aid: String): AssignmentDto

    @GET("classes/{courseId}/assignments/{aid}/history")
    suspend fun getAssignmentHistory(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String
    ): AssignmentHistoryResponseDto

    @POST("classes/{courseId}/assignments")
    suspend fun createAssignment(@Path("courseId") courseId: String, @Body body: CreateAssignmentRequest): AssignmentDto

    @PATCH("classes/{courseId}/assignments/{aid}")
    suspend fun updateAssignment(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: UpdateAssignmentRequest
    ): AssignmentDto

    @POST("classes/{courseId}/assignments/reuse/{sourceId}")
    suspend fun reusePost(@Path("courseId") courseId: String, @Path("sourceId") sourceId: String): AssignmentDto

    @DELETE("classes/{courseId}/assignments/{aid}")
    suspend fun deleteAssignment(@Path("courseId") courseId: String, @Path("aid") aid: String): Map<String, Boolean>

    @GET("classes/{courseId}/assignments/{aid}/comments")
    suspend fun listAssignmentComments(@Path("courseId") courseId: String, @Path("aid") aid: String): List<CommentDto>

    @POST("classes/{courseId}/assignments/{aid}/comments")
    suspend fun addAssignmentComment(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: CreateCommentRequest
    ): CommentDto

    @POST("classes/{courseId}/assignments/{aid}/bookmark")
    suspend fun toggleBookmark(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: BookmarkRequest
    ): Map<String, String>

    @GET("classes/{courseId}/rubrics")
    suspend fun listRubrics(@Path("courseId") courseId: String): List<RubricDto>

    @POST("classes/{courseId}/rubrics")
    suspend fun createRubric(@Path("courseId") courseId: String, @Body body: CreateRubricRequest): RubricDto

    // Submissions
    @GET("classes/{courseId}/assignments/{aid}/my-submission")
    suspend fun getMySubmission(@Path("courseId") courseId: String, @Path("aid") aid: String): SubmissionDto

    @GET("classes/{courseId}/assignments/{aid}/submissions")
    suspend fun listSubmissions(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Query("status") status: String? = null
    ): List<SubmissionDto>

    @PATCH("classes/{courseId}/assignments/{aid}/my-submission/draft")
    suspend fun saveSubmissionDraft(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: SaveDraftRequest
    ): SubmissionDto

    @POST("classes/{courseId}/assignments/{aid}/turn-in")
    suspend fun turnInSubmission(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: TurnInRequest
    ): SubmissionDto

    @POST("classes/{courseId}/assignments/{aid}/unsubmit")
    suspend fun unsubmitSubmission(@Path("courseId") courseId: String, @Path("aid") aid: String): SubmissionDto

    @GET("submissions/{id}")
    suspend fun getSubmissionById(@Path("id") submissionId: String): SubmissionDto

    @POST("submissions/{id}/comments")
    suspend fun addPrivateComment(@Path("id") submissionId: String, @Body body: CreateCommentRequest): CommentDto

    @POST("submissions/{id}/similarity")
    suspend fun analyzeSimilarity(@Path("id") submissionId: String): Map<String, String>

    // Grading & Gradebook
    @PATCH("submissions/{sid}/grade")
    suspend fun enterGrade(@Path("sid") submissionId: String, @Body body: EnterGradeRequest): GradeDto

    @POST("submissions/{sid}/return")
    suspend fun returnSubmission(@Path("sid") submissionId: String, @Body body: ReturnSubmissionRequest): SubmissionDto

    @GET("classes/{courseId}/gradebook")
    suspend fun getGradebook(@Path("courseId") courseId: String): GradebookDto

    @GET("classes/{courseId}/grades/export")
    suspend fun exportGradebookCsv(@Path("courseId") courseId: String): Response<ResponseBody>

    @PATCH("classes/{courseId}/grading-settings")
    suspend fun updateGradingSettings(
        @Path("courseId") courseId: String,
        @Body body: UpdateGradingSettingsRequest
    ): CourseDto

    @GET("classes/{courseId}/comment-bank")
    suspend fun listCommentBank(@Path("courseId") courseId: String): List<CommentBankEntryDto>

    @POST("classes/{courseId}/comment-bank")
    suspend fun addCommentBank(@Path("courseId") courseId: String, @Body body: CreateCommentRequest): CommentBankEntryDto

    // Exams & Question Bank
    @GET("classes/{courseId}/questions-bank")
    suspend fun listQuestionBank(@Path("courseId") courseId: String, @Query("search") search: String? = null): List<QuestionDto>

    @POST("classes/{courseId}/questions-bank")
    suspend fun createQuestion(@Path("courseId") courseId: String, @Body body: CreateQuestionRequest): QuestionDto

    @GET("classes/{courseId}/exams")
    suspend fun listExams(@Path("courseId") courseId: String): List<ExamDto>

    @POST("classes/{courseId}/exams")
    suspend fun createExam(@Path("courseId") courseId: String, @Body body: CreateExamRequest): ExamDto

    @POST("exams/{examId}/attempts")
    suspend fun startExamAttempt(@Path("examId") examId: String): StartExamAttemptDto

    @PATCH("exam-attempts/{attemptId}/answers")
    suspend fun autosaveExamAnswer(
        @Path("attemptId") attemptId: String,
        @Body body: AutosaveAnswerRequest
    ): ExamAnswerDto

    @POST("exam-attempts/{attemptId}/submit")
    suspend fun submitExamAttempt(@Path("attemptId") attemptId: String): ExamAttemptResultDto

    @GET("exam-attempts/{attemptId}/result")
    suspend fun getExamResult(@Path("attemptId") attemptId: String): ExamAttemptResultDto

    @POST("exams/{examId}/release-results")
    suspend fun releaseExamResults(@Path("examId") examId: String): Map<String, Int>

    @GET("exams/{examId}/analysis")
    suspend fun getExamAnalysis(@Path("examId") examId: String): List<QuestionAnalysisDto>

    // Attendance
    @GET("classes/{courseId}/attendance-sessions")
    suspend fun listAttendanceSessions(@Path("courseId") courseId: String): List<AttendanceSessionDto>

    @POST("classes/{courseId}/attendance-sessions")
    suspend fun createAttendanceSession(
        @Path("courseId") courseId: String,
        @Body body: CreateAttendanceSessionRequest
    ): AttendanceSessionDto

    @PATCH("attendance-sessions/{sid}/records")
    suspend fun recordAttendance(
        @Path("sid") sessionId: String,
        @Body body: RecordAttendanceRequest
    ): AttendanceSessionDto

    @GET("students/me/attendance-summary")
    suspend fun getMyAttendanceSummary(@Query("courseId") courseId: String? = null): AttendanceSummaryDto

    // Notifications
    @GET("notifications")
    suspend fun listNotifications(@Query("unreadOnly") unreadOnly: Boolean? = null): NotificationsResponseDto

    @PATCH("notifications/{id}/read")
    suspend fun markNotificationRead(@Path("id") id: String): Map<String, Boolean>

    @POST("notifications/read-all")
    suspend fun markAllNotificationsRead(): Map<String, Boolean>

    @GET("notification-settings")
    suspend fun getNotificationSettings(): List<NotificationSettingDto>

    @PATCH("notification-settings")
    suspend fun updateNotificationSetting(@Body body: UpdateNotificationSettingRequest): NotificationSettingDto

    @POST("fcm/register-token")
    suspend fun registerFcmToken(@Body body: RegisterFcmRequest): Map<String, String>

    @POST("notifications/test-email")
    suspend fun sendTestEmail(): Map<String, String>

    // Calendar, Analytics, Search, Files
    @GET("calendar/events")
    suspend fun getCalendarEvents(
        @Query("from") from: String? = null,
        @Query("to") to: String? = null,
        @Query("courseId") courseId: String? = null
    ): List<CalendarEventDto>

    @GET("analytics/student/me")
    suspend fun getMyAnalytics(): StudentAnalyticsDto

    @GET("analytics/class/{cid}")
    suspend fun getClassAnalytics(@Path("cid") courseId: String): ClassAnalyticsDto

    @GET("search")
    suspend fun search(@Query("q") query: String, @Query("type") type: String? = null): SearchResponseDto

    @Multipart
    @POST("files/upload")
    suspend fun uploadFile(@Part file: MultipartBody.Part): FileUploadDto

    @POST("files/chunked/init")
    suspend fun initChunkedUpload(@Body body: InitChunkedUploadRequest): InitChunkedUploadResponse

    @Multipart
    @POST("files/chunked/{uploadId}/{chunkIndex}")
    suspend fun uploadChunk(
        @Path("uploadId") uploadId: String,
        @Path("chunkIndex") chunkIndex: Int,
        @Part chunk: MultipartBody.Part
    ): ChunkUploadResponse

    @POST("files/chunked/{uploadId}/complete")
    suspend fun completeChunkedUpload(@Path("uploadId") uploadId: String): FileUploadDto

    @GET("files/{id}/signed-url")
    suspend fun getSignedStreamUrl(@Path("id") fileId: String): SignedStreamUrlDto

    @GET("files/{id}/download")
    @Streaming
    suspend fun downloadFile(@Path("id") fileId: String): Response<ResponseBody>

    // Admin
    @GET("admin/dashboard")
    suspend fun getAdminDashboard(): AdminDashboardDto

    @GET("admin/users")
    suspend fun listAdminUsers(
        @Query("search") search: String? = null,
        @Query("role") role: String? = null,
        @Query("approvalStatus") approvalStatus: String? = null
    ): AdminUsersResponseDto

    @POST("admin/users")
    suspend fun createAdminUser(@Body body: CreateInstitutionUserRequest): UserProfileDto

    @PATCH("admin/users/{id}")
    suspend fun updateAdminUser(@Path("id") userId: String, @Body body: AdminUpdateUserRequest): JsonElement

    @POST("admin/users/{id}/approve")
    suspend fun approveAdminUser(@Path("id") userId: String): JsonElement

    @POST("admin/users/{id}/reject")
    suspend fun rejectAdminUser(@Path("id") userId: String): JsonElement

    @DELETE("admin/users/{id}")
    suspend fun removeAdminUser(@Path("id") userId: String): JsonElement

    @POST("admin/users/{id}/roles")
    suspend fun assignAdminUserRole(@Path("id") userId: String, @Body body: AdminAssignRoleRequest): JsonElement

    @PATCH("admin/users/{id}/suspend")
    suspend fun suspendUser(@Path("id") userId: String): Map<String, Boolean>

    @PATCH("admin/users/{id}/activate")
    suspend fun activateUser(@Path("id") userId: String): Map<String, Boolean>

    @GET("admin/parent-links")
    suspend fun listAdminParentLinks(): List<AdminParentLinkItemDto>

    @POST("admin/parent-links")
    suspend fun linkAdminParentStudent(@Body body: AdminParentStudentLinkRequest): JsonElement

    @DELETE("admin/parent-links/{id}")
    suspend fun revokeAdminParentLink(@Path("id") id: String): JsonElement

    @GET("admin/classrooms")
    suspend fun listAdminClassrooms(): List<AdminClassroomItemDto>

    @POST("admin/classrooms")
    suspend fun createAdminClassroom(@Body body: AdminCreateClassroomRequest): JsonElement

    @PATCH("admin/classrooms/{courseId}")
    suspend fun updateAdminClassroom(@Path("courseId") courseId: String, @Body body: AdminUpdateClassroomRequest): JsonElement

    @DELETE("admin/classrooms/{courseId}")
    suspend fun deleteAdminClassroom(@Path("courseId") courseId: String, @Query("confirm") confirm: Boolean = true): JsonElement

    @POST("admin/classrooms/{courseId}/members")
    suspend fun assignAdminClassroomMember(@Path("courseId") courseId: String, @Body body: AdminAssignClassroomMemberRequest): JsonElement

    @POST("admin/classrooms/transfer-student")
    suspend fun transferAdminStudent(@Body body: AdminTransferStudentRequest): JsonElement

    @GET("admin/subjects")
    suspend fun listAdminSubjects(): List<AdminSubjectDto>

    @POST("admin/subjects")
    suspend fun createAdminSubject(@Body body: AdminCreateSubjectRequest): AdminSubjectDto

    @DELETE("admin/subjects/{id}")
    suspend fun deleteAdminSubject(@Path("id") id: String): JsonElement

    @GET("admin/academics/overview")
    suspend fun getAdminAcademicsOverview(): AdminAcademicOverviewDto

    @GET("admin/communications/overview")
    suspend fun getAdminCommunicationOverview(): AdminCommunicationOverviewDto

    @PATCH("admin/communications/policies")
    suspend fun updateAdminCommunicationPolicies(@Body body: AdminCommunicationPoliciesDto): AdminCommunicationPoliciesDto

    @DELETE("admin/communications/messages/{type}/{id}")
    suspend fun moderateAdminMessage(@Path("type") type: String, @Path("id") id: String): JsonElement

    @POST("admin/communications/announcements")
    suspend fun publishSchoolAnnouncement(@Body body: AdminPublishSchoolAnnouncementRequest): SchoolAnnouncementDto

    @GET("admin/reports")
    suspend fun getAdminReports(): AdminReportsDto

    @GET("admin/settings")
    suspend fun getAdminInstitutionSettings(): AdminInstitutionSettingsDto

    @PATCH("admin/settings")
    suspend fun updateAdminInstitutionSettings(@Body body: UpdateInstitutionSettingsRequest): AdminInstitutionSettingsDto

    // RBAC Permission Management
    @GET("rbac/me")
    suspend fun getMyRbacPermissions(): MyRbacPermissionsDto

    @GET("rbac/catalog")
    suspend fun getRbacCatalog(): RbacCatalogResponseDto

    @GET("rbac/roles")
    suspend fun getRbacRoleMatrix(): RbacRoleMatrixResponseDto

    @PATCH("rbac/roles/{roleCode}/permissions")
    suspend fun updateRbacRolePermissions(
        @Path("roleCode") roleCode: String,
        @Body body: UpdateRolePermissionsRequest
    ): JsonElement

    @POST("rbac/roles/{roleCode}/permissions/reset")
    suspend fun resetRbacRolePermissions(@Path("roleCode") roleCode: String): JsonElement

    @POST("admin/firestore/backup")
    suspend fun syncFirestoreBackup(): FirestoreSyncResultDto

    @POST("admin/firestore/restore")
    suspend fun restoreFromFirestore(): FirestoreSyncResultDto

    @GET("institutions/departments")
    suspend fun listDepartments(): List<DepartmentDto>

    @POST("institutions/departments")
    suspend fun createDepartment(@Body body: CreateDepartmentRequest): DepartmentDto

    @GET("institutions/academic-terms")
    suspend fun listAcademicTerms(): List<AcademicTermDto>

    @POST("institutions/academic-terms")
    suspend fun createAcademicTerm(@Body body: CreateTermRequest): AcademicTermDto

    @PATCH("institutions/academic-terms/{id}/activate")
    suspend fun activateAcademicTerm(@Path("id") id: String): AcademicTermDto

    @GET("audit-events")
    suspend fun listAuditEvents(@Query("eventType") eventType: String? = null): AuditEventsResponseDto

    // Guardian & Integrations
    @GET("guardian/progress-summary")
    suspend fun getGuardianSummaries(): List<GuardianSummaryDto>

    @GET("guardian/dashboard")
    suspend fun getGuardianDashboard(@Query("studentId") studentId: String? = null): GuardianDashboardDto

    @GET("guardian/children/{studentId}/overview")
    suspend fun getGuardianChildOverview(@Path("studentId") studentId: String): GuardianChildOverviewDto

    @GET("guardian/children/{studentId}/report")
    suspend fun downloadGuardianChildReport(@Path("studentId") studentId: String): JsonElement

    @POST("guardian/request")
    suspend fun requestGuardianLink(@Body body: RequestGuardianLinkRequest): GuardianRelationshipDto

    @POST("guardian/direct-message")
    suspend fun sendGuardianTeacherMessage(@Body body: GuardianDirectMessageRequest): JsonElement

    @GET("guardian/my-requests")
    suspend fun listGuardianRequests(): List<GuardianRelationshipDto>

    @POST("guardian/relationships/{id}/consent")
    suspend fun respondGuardianConsent(
        @Path("id") relationshipId: String,
        @Body body: GuardianConsentRequest
    ): GuardianRelationshipDto

    @GET("integrations")
    suspend fun listIntegrations(): List<IntegrationDto>

    // Academic Timetable
    @GET("timetable/mine")
    suspend fun listMyTimetable(): List<TimetableSlotDto>

    @GET("classes/{courseId}/timetable")
    suspend fun listClassTimetable(@Path("courseId") courseId: String): List<TimetableSlotDto>

    @POST("classes/{courseId}/timetable")
    suspend fun createTimetableSlot(
        @Path("courseId") courseId: String,
        @Body body: CreateTimetableSlotRequest
    ): TimetableSlotDto

    @PATCH("timetable/{slotId}")
    suspend fun updateTimetableSlot(
        @Path("slotId") slotId: String,
        @Body body: UpdateTimetableSlotRequest
    ): TimetableSlotDto

    @DELETE("timetable/{slotId}")
    suspend fun deleteTimetableSlot(@Path("slotId") slotId: String): Map<String, Boolean>

    // Assignment Deadline Extensions
    @POST("classes/{courseId}/assignments/{aid}/extensions")
    suspend fun grantAssignmentExtension(
        @Path("courseId") courseId: String,
        @Path("aid") aid: String,
        @Body body: GrantExtensionRequest
    ): Map<String, String>

    // Platform Super Admin
    @GET("super-admin/dashboard")
    suspend fun getSuperAdminDashboard(): SuperAdminDashboardDto

    @GET("super-admin/institutions")
    suspend fun listSuperAdminInstitutions(
        @Query("search") search: String? = null,
        @Query("status") status: String? = null,
        @Query("plan") plan: String? = null
    ): PlatformInstitutionsListDto

    @POST("super-admin/institutions")
    suspend fun createSuperAdminInstitution(@Body body: CreatePlatformInstitutionRequest): JsonElement

    @GET("super-admin/institutions/{id}")
    suspend fun getSuperAdminInstitutionDetail(@Path("id") id: String): PlatformInstitutionDetailDto

    @PATCH("super-admin/institutions/{id}")
    suspend fun updateSuperAdminInstitution(
        @Path("id") id: String,
        @Body body: UpdatePlatformInstitutionRequest
    ): PlatformInstitutionDto

    @POST("super-admin/institutions/{id}/approve")
    suspend fun approveSuperAdminInstitution(@Path("id") id: String): PlatformInstitutionDto

    @POST("super-admin/institutions/{id}/reject")
    suspend fun rejectSuperAdminInstitution(
        @Path("id") id: String,
        @Body body: InstitutionReasonRequest
    ): PlatformInstitutionDto

    @PATCH("super-admin/institutions/{id}/activate")
    suspend fun activateSuperAdminInstitution(@Path("id") id: String): PlatformInstitutionDto

    @PATCH("super-admin/institutions/{id}/suspend")
    suspend fun suspendSuperAdminInstitution(
        @Path("id") id: String,
        @Body body: InstitutionReasonRequest
    ): PlatformInstitutionDto

    @PATCH("super-admin/institutions/{id}/deactivate")
    suspend fun deactivateSuperAdminInstitution(
        @Path("id") id: String,
        @Body body: InstitutionReasonRequest
    ): PlatformInstitutionDto

    @POST("super-admin/institutions/{id}/admins")
    suspend fun provisionInstitutionAdmin(
        @Path("id") id: String,
        @Body body: ProvisionAdminRequest
    ): JsonElement

    @DELETE("super-admin/institutions/{id}/admins/{userId}")
    suspend fun revokeInstitutionAdmin(
        @Path("id") id: String,
        @Path("userId") userId: String
    ): JsonElement

    @GET("super-admin/users")
    suspend fun listSuperAdminUsers(
        @Query("search") search: String? = null,
        @Query("role") role: String? = null,
        @Query("status") status: String? = null
    ): PlatformUsersResponseDto

    @POST("super-admin/users/super-admins")
    suspend fun createSuperAdminAccount(@Body body: CreateSuperAdminRequest): PlatformUserDto

    @PATCH("super-admin/users/{id}/suspend")
    suspend fun suspendPlatformUser(@Path("id") id: String): JsonElement

    @PATCH("super-admin/users/{id}/activate")
    suspend fun activatePlatformUser(@Path("id") id: String): JsonElement

    @GET("super-admin/security-issues")
    suspend fun getPlatformSecurityIssues(): PlatformSecurityIssuesDto

    @GET("super-admin/settings")
    suspend fun getPlatformSettings(): PlatformSettingsDto

    @PATCH("super-admin/settings")
    suspend fun updatePlatformSettings(@Body body: UpdatePlatformSettingsRequest): PlatformSettingsDto

    @GET("super-admin/audit-logs")
    suspend fun listPlatformAuditLogs(
        @Query("eventType") eventType: String? = null,
        @Query("search") search: String? = null,
        @Query("limit") limit: Int = 80
    ): PlatformAuditLogsResponseDto
}
