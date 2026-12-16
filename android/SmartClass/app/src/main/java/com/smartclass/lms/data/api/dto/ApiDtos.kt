package com.smartclass.lms.data.api.dto

import kotlinx.serialization.Serializable

@Serializable
data class RegisterRequest(
    val email: String,
    val password: String,
    val displayName: String,
    val institutionSlug: String,
    val role: String = "STUDENT",
    val emailVerificationToken: String? = null,
    val emailOtp: String? = null
)

@Serializable
data class SendEmailOtpRequest(
    val email: String,
    val purpose: String = "REGISTER"
)

@Serializable
data class SendEmailOtpResponse(
    val message: String,
    val email: String,
    val purpose: String,
    val expiresInSeconds: Int = 600
)

@Serializable
data class VerifyEmailOtpRequest(
    val email: String,
    val otp: String,
    val purpose: String = "REGISTER"
)

@Serializable
data class VerifyEmailOtpResponse(
    val verified: Boolean,
    val email: String,
    val verificationToken: String
)

@Serializable
data class EmailOtpLoginRequest(
    val email: String,
    val otp: String,
    val mfaCode: String? = null,
    val deviceName: String = "Android"
)

@Serializable
data class BootstrapInstitutionRequest(
    val institutionName: String,
    val institutionSlug: String? = null,
    val adminEmail: String,
    val adminPassword: String,
    val adminDisplayName: String,
    val emailVerificationToken: String? = null,
    val emailOtp: String? = null
)

@Serializable
data class LoginRequest(
    val email: String,
    val password: String,
    val mfaCode: String? = null,
    val deviceName: String = "Android",
    val expectedRole: String? = null
)

@Serializable
data class FirebaseAuthRequest(
    val idToken: String,
    val institutionSlug: String? = null,
    val displayName: String? = null,
    val role: String? = null,
    val mfaCode: String? = null,
    val deviceName: String = "Android",
    val expectedRole: String? = null
)

@Serializable
data class RefreshRequest(val refreshToken: String)

@Serializable
data class ForgotPasswordRequest(val email: String)

@Serializable
data class ResetPasswordRequest(val token: String, val newPassword: String)

@Serializable
data class ChangePasswordRequest(val currentPassword: String, val newPassword: String)

@Serializable
data class VerifyMfaRequest(val code: String)

@Serializable
data class AuthUserDto(
    val id: String,
    val email: String,
    val displayName: String,
    val avatarUrl: String? = null,
    val institutionId: String,
    val roles: List<String> = emptyList()
)

@Serializable
data class AuthResponseDto(
    val accessToken: String? = null,
    val refreshToken: String? = null,
    val sessionId: String? = null,
    val expiresIn: Long? = null,
    val mfaRequired: Boolean? = null,
    val pendingApproval: Boolean? = null,
    val message: String? = null,
    val user: AuthUserDto? = null
)

@Serializable
data class MfaSetupDto(val mfaId: String, val secretHex: String, val note: String)

@Serializable
data class SessionInfoDto(
    val id: String,
    val ipAddress: String? = null,
    val createdAt: String? = null,
    val expiresAt: String? = null
)

@Serializable
data class MessageResponseDto(val message: String? = null, val devResetToken: String? = null)

@Serializable
data class UpdateProfileRequest(
    val displayName: String? = null,
    val phone: String? = null,
    val avatarUrl: String? = null
)

@Serializable
data class UserProfileDto(
    val id: String,
    val email: String,
    val displayName: String,
    val avatarUrl: String? = null,
    val phone: String? = null,
    val isActive: Boolean = true,
    val institutionId: String,
    val institutionName: String? = null,
    val roles: List<String> = emptyList()
)

@Serializable
data class CourseDto(
    val id: String,
    val institutionId: String,
    val ownerId: String,
    val ownerName: String? = null,
    val name: String,
    val section: String? = null,
    val subject: String? = null,
    val room: String? = null,
    val description: String? = null,
    val classCode: String? = null,
    val codeEnabled: Boolean = true,
    val status: String = "ACTIVE",
    val meetingLink: String? = null,
    val streamPermission: String = "STUDENTS_CAN_COMMENT",
    val showClassworkOnStream: Boolean = true,
    val guardianSummariesEnabled: Boolean = false,
    val showDeletedItemsToTeachers: Boolean = false,
    val gradingMode: String = "TOTAL_POINTS",
    val missingWorkPolicy: String = "MARK_MISSING_NO_AUTO_ZERO",
    val myRole: String? = null,
    val isMuted: Boolean = false,
    val studentCount: Int = 0,
    val prerequisiteCourseIds: List<String> = emptyList(),
    val settings: CourseSettingsWrapperDto? = null,
    val updatedAt: String? = null
)

@Serializable
data class CourseSettingsWrapperDto(
    val classroomPermissions: ClassroomPermissionSettingsDto? = null
)

@Serializable
data class ClassroomPermissionSettingsDto(
    val studentToStudentMessaging: Boolean = true,
    val studentToTeacherMessaging: Boolean = true,
    val groupMessaging: Boolean = true,
    val classroomDiscussions: Boolean = true,
    val studentComments: Boolean = true,
    val defaultAllowLateSubmissions: Boolean = false,
    val defaultAllowResubmissions: Boolean = true,
    val defaultMaxAttempts: Int? = null,
    val studentEditing: Boolean = true,
    val immediateMarksVisibility: Boolean = true,
    val liveClassParticipation: Boolean = true,
    val fileSharing: Boolean = true,
    val discussionParticipation: Boolean = true,
    val recordedLectureAccess: Boolean = true
)

@Serializable
data class AddDirectMemberRequest(val email: String)

@Serializable
data class TeacherDirectMessageRequest(
    val recipientId: String,
    val courseId: String? = null,
    val subject: String,
    val message: String
)

@Serializable
data class StudentDirectMessageRequest(
    val recipientId: String,
    val courseId: String,
    val subject: String,
    val message: String
)

@Serializable
data class ReportMessageRequest(val reason: String? = null)

@Serializable
data class CreateClassRequest(
    val name: String,
    val section: String? = null,
    val subject: String? = null,
    val room: String? = null,
    val description: String? = null,
    val meetingLink: String? = null
)

@Serializable
data class UpdateClassRequest(
    val name: String? = null,
    val section: String? = null,
    val subject: String? = null,
    val room: String? = null,
    val description: String? = null,
    val meetingLink: String? = null,
    val streamPermission: String? = null,
    val showClassworkOnStream: Boolean? = null,
    val guardianSummariesEnabled: Boolean? = null,
    val showDeletedItemsToTeachers: Boolean? = null,
    val codeEnabled: Boolean? = null,
    val gradingMode: String? = null,
    val missingWorkPolicy: String? = null,
    val status: String? = null,
    val classroomPermissions: ClassroomPermissionSettingsDto? = null
)

@Serializable
data class JoinClassRequest(val classCode: String)

@Serializable
data class ClassCodeResetDto(val classCode: String)

@Serializable
data class ReportAbuseRequest(val reason: String)

@Serializable
data class MemberDto(
    val userId: String,
    val displayName: String? = null,
    val email: String? = null,
    val avatarUrl: String? = null,
    val role: String,
    val isMuted: Boolean = false
)

@Serializable
data class MembersResponseDto(
    val teachers: List<MemberDto> = emptyList(),
    val students: List<MemberDto> = emptyList()
)

@Serializable
data class InviteMemberRequest(val email: String? = null, val role: String = "STUDENT")

@Serializable
data class InvitationDto(
    val id: String,
    val courseId: String,
    val email: String? = null,
    val token: String,
    val role: String,
    val status: String,
    val course: CourseDto? = null,
    val inviter: UserProfileDto? = null
)

@Serializable
data class AcceptInvitationRequest(val token: String)

@Serializable
data class MuteMemberRequest(val isMuted: Boolean)

@Serializable
data class BulkMuteRequest(val studentIds: List<String>, val isMuted: Boolean)

@Serializable
data class AssignmentContentVersionDto(
    val version: Int,
    val title: String,
    val instructions: String? = null,
    val dueAt: String? = null,
    val editedBy: String? = null,
    val editedAt: String? = null
)

@Serializable
data class AssignmentHistoryResponseDto(
    val assignmentId: String,
    val currentVersion: Int = 1,
    val currentTitle: String = "",
    val history: List<AssignmentContentVersionDto> = emptyList()
)

@Serializable
data class GuardianRelationshipDto(
    val id: String,
    val guardianId: String,
    val studentId: String,
    val status: String,
    val summaryFrequency: String = "WEEKLY",
    val guardian: AuthUserDto? = null,
    val student: AuthUserDto? = null
)

@Serializable
data class GuardianConsentRequest(val decision: String)

@Serializable
data class AttachmentInputDto(
    val fileObjectId: String? = null,
    val url: String? = null,
    val attachmentType: String = "FILE",
    val displayName: String? = null
)

@Serializable
data class AttachmentDto(
    val id: String? = null,
    val fileObjectId: String? = null,
    val url: String? = null,
    val attachmentType: String = "FILE",
    val displayName: String? = null
)

@Serializable
data class CommentDto(
    val id: String,
    val content: String,
    val authorId: String,
    val authorName: String? = null,
    val isPrivate: Boolean = false,
    val createdAt: String? = null
)

@Serializable
data class AnnouncementDto(
    val id: String,
    val courseId: String,
    val authorId: String,
    val authorName: String? = null,
    val content: String,
    val status: String = "PUBLISHED",
    val isPinned: Boolean = false,
    val isImportant: Boolean = false,
    val scheduledAt: String? = null,
    val publishedAt: String? = null,
    val attachments: List<AttachmentDto> = emptyList(),
    val comments: List<CommentDto> = emptyList()
)

@Serializable
data class StreamResponseDto(val items: List<AnnouncementDto> = emptyList(), val total: Int = 0)

@Serializable
data class CreateAnnouncementRequest(
    val content: String,
    val status: String = "PUBLISHED",
    val isPinned: Boolean = false,
    val isImportant: Boolean = false,
    val scheduledAt: String? = null,
    val attachments: List<AttachmentInputDto> = emptyList()
)

@Serializable
data class UpdateAnnouncementRequest(
    val content: String? = null,
    val status: String? = null,
    val isPinned: Boolean? = null,
    val isImportant: Boolean? = null
)

@Serializable
data class UpdateGradingSettingsRequest(
    val gradingMode: String? = null,
    val missingWorkPolicy: String? = null
)

@Serializable
data class CreateCommentRequest(val content: String)

@Serializable
data class TopicDto(val id: String, val courseId: String, val name: String, val position: Int = 0)

@Serializable
data class CreateTopicRequest(val name: String, val position: Int = 0)

@Serializable
data class RubricLevelDto(
    val id: String? = null,
    val title: String,
    val description: String? = null,
    val points: Double
)

@Serializable
data class RubricCriterionDto(
    val id: String? = null,
    val title: String,
    val description: String? = null,
    val maxPoints: Double,
    val levels: List<RubricLevelDto> = emptyList()
)

@Serializable
data class RubricDto(
    val id: String,
    val courseId: String,
    val title: String,
    val criteria: List<RubricCriterionDto> = emptyList()
)

@Serializable
data class RubricLevelInputDto(
    val title: String,
    val description: String? = null,
    val points: Double
)

@Serializable
data class RubricCriterionInputDto(
    val title: String,
    val description: String? = null,
    val maxPoints: Double,
    val levels: List<RubricLevelInputDto> = emptyList()
)

@Serializable
data class CreateRubricRequest(val title: String, val criteria: List<RubricCriterionInputDto>)

@Serializable
data class AssignmentDto(
    val id: String,
    val courseId: String,
    val topicId: String? = null,
    val topic: TopicDto? = null,
    val type: String,
    val title: String,
    val instructions: String? = null,
    val points: Double? = null,
    val dueAt: String? = null,
    val scheduledAt: String? = null,
    val status: String = "PUBLISHED",
    val assignToAll: Boolean = true,
    val individualCopies: Boolean = false,
    val allowUnsubmit: Boolean = true,
    val allowResubmission: Boolean = true,
    val allowLateSubmission: Boolean = false,
    val maxAttempts: Int? = null,
    val questionOptions: List<String>? = null,
    val rubricId: String? = null,
    val linkedExamId: String? = null,
    val rubric: RubricDto? = null,
    val attachments: List<AttachmentDto> = emptyList(),
    val mySubmissionStatus: String? = null,
    val isFavourite: Boolean = false,
    val folderName: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class CreateAssignmentRequest(
    val type: String,
    val title: String,
    val instructions: String? = null,
    val points: Double? = null,
    val dueAt: String? = null,
    val scheduledAt: String? = null,
    val status: String = "PUBLISHED",
    val topicId: String? = null,
    val rubricId: String? = null,
    val linkedExamId: String? = null,
    val assignToAll: Boolean = true,
    val targetStudentIds: List<String>? = null,
    val individualCopies: Boolean = false,
    val allowResubmission: Boolean = true,
    val allowLateSubmission: Boolean = false,
    val maxAttempts: Int? = null,
    val questionOptions: List<String>? = null,
    val attachments: List<AttachmentInputDto> = emptyList()
)

@Serializable
data class UpdateAssignmentRequest(
    val title: String? = null,
    val instructions: String? = null,
    val points: Double? = null,
    val dueAt: String? = null,
    val scheduledAt: String? = null,
    val status: String? = null,
    val topicId: String? = null,
    val rubricId: String? = null,
    val linkedExamId: String? = null,
    val allowResubmission: Boolean? = null,
    val allowLateSubmission: Boolean? = null,
    val maxAttempts: Int? = null
)

@Serializable
data class BookmarkRequest(val folderName: String? = null, val isFavourite: Boolean? = null)

@Serializable
data class FileUploadDto(
    val id: String,
    val originalName: String,
    val mimeType: String,
    val sizeBytes: Long,
    val sha256Hash: String,
    val status: String
)

@Serializable
data class SignedStreamUrlDto(
    val fileId: String,
    val mimeType: String,
    val originalName: String,
    val sizeBytes: Long = 0,
    val expiresAt: Long = 0,
    val streamPath: String
)

@Serializable
data class InitChunkedUploadRequest(
    val originalName: String,
    val mimeType: String,
    val totalSize: Long,
    val totalChunks: Int
)

@Serializable
data class InitChunkedUploadResponse(
    val uploadId: String,
    val totalChunks: Int,
    val maxBytes: Long
)

@Serializable
data class ChunkUploadResponse(
    val uploadId: String,
    val chunkIndex: Int,
    val receivedCount: Int,
    val totalChunks: Int
)

@Serializable
data class FirestoreSyncResultDto(
    val backedUp: Boolean? = null,
    val restored: Boolean? = null,
    val reason: String? = null,
    val counts: Map<String, Int> = emptyMap()
)

@Serializable
data class GradeDto(
    val id: String,
    val submissionId: String,
    val earnedPoints: Double? = null,
    val isExcused: Boolean = false,
    val gradedAt: String? = null
)

@Serializable
data class SubmissionVersionDto(
    val id: String,
    val versionNumber: Int,
    val textResponse: String? = null,
    val turnedInAt: String
)

@Serializable
data class SubmissionAttachmentDto(
    val id: String,
    val fileObjectId: String,
    val fileObject: FileUploadDto? = null
)

@Serializable
data class SubmissionDto(
    val id: String,
    val assignmentId: String,
    val studentId: String,
    val student: AuthUserDto? = null,
    val status: String,
    val textResponse: String? = null,
    val isMarkedDone: Boolean = false,
    val isLate: Boolean = false,
    val similarityScore: Double? = null,
    val turnedInAt: String? = null,
    val returnedAt: String? = null,
    val version: Int = 1,
    val updatedAt: String? = null,
    val attachments: List<SubmissionAttachmentDto> = emptyList(),
    val versions: List<SubmissionVersionDto> = emptyList(),
    val grade: GradeDto? = null,
    val comments: List<CommentDto> = emptyList()
)

@Serializable
data class SaveDraftRequest(
    val textResponse: String? = null,
    val fileObjectIds: List<String>? = null,
    val expectedVersion: Int? = null,
    val expectedAssignmentUpdatedAt: String? = null
)

@Serializable
data class TurnInRequest(
    val textResponse: String? = null,
    val fileObjectIds: List<String>? = null,
    val markAsDone: Boolean? = null,
    val idempotencyKey: String? = null,
    val expectedVersion: Int? = null,
    val expectedAssignmentUpdatedAt: String? = null
)

@Serializable
data class RubricScoreInput(val criterionId: String, val levelId: String? = null, val score: Double)

@Serializable
data class EnterGradeRequest(
    val earnedPoints: Double? = null,
    val isExcused: Boolean = false,
    val changeReason: String? = null,
    val rubricScores: List<RubricScoreInput>? = null
)

@Serializable
data class ReturnSubmissionRequest(val withoutGrade: Boolean = false)

@Serializable
data class GradebookCellDto(
    val assignmentId: String,
    val submissionId: String? = null,
    val status: String,
    val earnedPoints: Double? = null,
    val possiblePoints: Double? = null,
    val isExcused: Boolean = false
)

@Serializable
data class GradebookRowDto(
    val studentId: String,
    val studentName: String? = null,
    val studentEmail: String? = null,
    val overallPercentage: Double? = null,
    val totalEarned: Double = 0.0,
    val totalPossible: Double = 0.0,
    val cells: List<GradebookCellDto> = emptyList()
)

@Serializable
data class GradebookDto(
    val courseId: String,
    val gradingMode: String,
    val missingWorkPolicy: String,
    val assignments: List<AssignmentDto> = emptyList(),
    val rows: List<GradebookRowDto> = emptyList()
)

@Serializable
data class CommentBankEntryDto(val id: String, val content: String)

@Serializable
data class QuestionOptionDto(val id: String? = null, val content: String, val isCorrect: Boolean = false)

@Serializable
data class QuestionDto(
    val id: String,
    val type: String,
    val content: String,
    val explanation: String? = null,
    val points: Double = 1.0,
    val options: List<QuestionOptionDto> = emptyList()
)

@Serializable
data class QuestionOptionInputDto(val content: String, val isCorrect: Boolean = false)

@Serializable
data class CreateQuestionRequest(
    val type: String,
    val content: String,
    val explanation: String? = null,
    val points: Double = 1.0,
    val options: List<QuestionOptionInputDto> = emptyList()
)

@Serializable
data class ExamDto(
    val id: String,
    val courseId: String,
    val title: String,
    val instructions: String? = null,
    val durationMinutes: Int,
    val startsAt: String,
    val endsAt: String,
    val status: String,
    val randomizeQuestions: Boolean = false,
    val randomizeOptions: Boolean = false
)

@Serializable
data class CreateExamRequest(
    val title: String,
    val instructions: String? = null,
    val durationMinutes: Int,
    val startsAt: String,
    val endsAt: String,
    val randomizeQuestions: Boolean = false,
    val randomizeOptions: Boolean = false,
    val publishNow: Boolean = true,
    val questionIds: List<String>
)

@Serializable
data class ExamAnswerDto(
    val questionId: String,
    val selectedOptions: List<String>? = null,
    val textAnswer: String? = null,
    val isCorrect: Boolean? = null,
    val awardedPoints: Double? = null
)

@Serializable
data class StartExamAttemptDto(
    val attemptId: String,
    val status: String,
    val remainingSeconds: Long,
    val questions: List<QuestionDto> = emptyList(),
    val savedAnswers: List<ExamAnswerDto> = emptyList()
)

@Serializable
data class AutosaveAnswerRequest(
    val questionId: String,
    val selectedOptions: List<String>? = null,
    val textAnswer: String? = null
)

@Serializable
data class ExamAttemptResultDto(
    val id: String? = null,
    val attemptId: String? = null,
    val status: String,
    val autoScore: Double? = null,
    val finalScore: Double? = null,
    val message: String? = null,
    val answers: List<ExamAnswerDto> = emptyList()
)

@Serializable
data class QuestionAnalysisDto(
    val questionId: String,
    val content: String? = null,
    val type: String? = null,
    val maxPoints: Double = 0.0,
    val responsesCount: Int = 0,
    val correctCount: Int = 0,
    val accuracyPercent: Double = 0.0,
    val averagePoints: Double = 0.0
)

@Serializable
data class AttendanceRecordDto(
    val id: String? = null,
    val studentId: String,
    val status: String,
    val note: String? = null
)

@Serializable
data class AttendanceSessionDto(
    val id: String,
    val courseId: String,
    val title: String? = null,
    val sessionDate: String,
    val records: List<AttendanceRecordDto> = emptyList()
)

@Serializable
data class AttendanceRecordInputDto(
    val studentId: String,
    val status: String,
    val note: String? = null
)

@Serializable
data class CreateAttendanceSessionRequest(val title: String? = null, val sessionDate: String)

@Serializable
data class RecordAttendanceRequest(val records: List<AttendanceRecordInputDto>)

@Serializable
data class AttendanceSummaryDto(
    val total: Int = 0,
    val present: Int = 0,
    val late: Int = 0,
    val absent: Int = 0,
    val excused: Int = 0,
    val attendanceRatePercent: Double = 100.0
)

@Serializable
data class NotificationDto(
    val id: String,
    val courseId: String? = null,
    val category: String,
    val priority: String = "NORMAL",
    val title: String,
    val body: String,
    val referenceType: String? = null,
    val referenceId: String? = null,
    val isRead: Boolean = false,
    val createdAt: String
)

@Serializable
data class NotificationsResponseDto(
    val items: List<NotificationDto> = emptyList(),
    val total: Int = 0,
    val unreadCount: Int = 0
)

@Serializable
data class NotificationSettingDto(
    val id: String? = null,
    val courseId: String? = null,
    val category: String? = null,
    val pushEnabled: Boolean = true,
    val emailEnabled: Boolean = true,
    val quietStart: String? = null,
    val quietEnd: String? = null,
    val dailyDigest: Boolean = false
)

@Serializable
data class UpdateNotificationSettingRequest(
    val courseId: String? = null,
    val category: String? = null,
    val pushEnabled: Boolean = true,
    val emailEnabled: Boolean = true,
    val quietStart: String? = null,
    val quietEnd: String? = null,
    val dailyDigest: Boolean = false
)

@Serializable
data class RegisterFcmRequest(val token: String, val deviceId: String? = null, val platform: String = "ANDROID")

@Serializable
data class CalendarEventDto(
    val id: String,
    val eventType: String,
    val title: String,
    val courseId: String,
    val courseName: String? = null,
    val startsAt: String? = null,
    val endsAt: String? = null
)

@Serializable
data class StudentPendingSubmissionDto(
    val submissionId: String,
    val assignmentId: String,
    val assignmentTitle: String? = null,
    val courseId: String? = null,
    val courseName: String? = null,
    val status: String,
    val dueAt: String? = null
)

@Serializable
data class StudentGradePreviewDto(
    val assignmentId: String? = null,
    val assignmentTitle: String? = null,
    val courseId: String? = null,
    val courseName: String? = null,
    val earnedPoints: Double? = null,
    val possiblePoints: Double? = null,
    val returnedAt: String? = null
)

@Serializable
data class StudentAttendanceOverviewDto(
    val totalSessions: Int = 0,
    val presentOrLate: Int = 0,
    val absent: Int = 0,
    val attendanceRatePercent: Double = 100.0
)

@Serializable
data class StudentAcademicProgressDto(
    val completionRatePercent: Double = 100.0,
    val averageScorePercent: Double = 0.0
)

@Serializable
data class StudentDashboardDto(
    val classes: List<CourseDto> = emptyList(),
    val subjects: List<String> = emptyList(),
    val upcomingClasses: List<TeacherUpcomingClassDto> = emptyList(),
    val upcomingAssignments: List<AssignmentDto> = emptyList(),
    val missingAssignments: List<AssignmentDto> = emptyList(),
    val pendingSubmissions: List<StudentPendingSubmissionDto> = emptyList(),
    val recentAnnouncements: List<AnnouncementDto> = emptyList(),
    val recentGrades: List<StudentGradePreviewDto> = emptyList(),
    val upcomingExams: List<ExamDto> = emptyList(),
    val attendanceOverview: StudentAttendanceOverviewDto = StudentAttendanceOverviewDto(),
    val academicProgress: StudentAcademicProgressDto = StudentAcademicProgressDto(),
    val unreadNotifications: Int = 0,
    val recentNotifications: List<NotificationDto> = emptyList()
)

@Serializable
data class SubmissionQueueItemDto(
    val submissionId: String,
    val assignmentId: String,
    val assignmentTitle: String? = null,
    val courseId: String,
    val studentName: String? = null,
    val status: String,
    val turnedInAt: String? = null
)

@Serializable
data class TeacherUpcomingClassDto(
    val id: String,
    val courseId: String,
    val courseName: String = "",
    val dayOfWeek: Int = 1,
    val startTime: String = "",
    val endTime: String = "",
    val room: String? = null,
    val subject: String? = null
)

@Serializable
data class TeacherAttendanceSummaryDto(
    val sessionsCount: Int = 0,
    val recordsCount: Int = 0,
    val attendanceRatePercent: Double = 100.0
)

@Serializable
data class TeacherPerfSummaryDto(
    val gradedCount: Int = 0,
    val averagePercent: Double = 0.0
)

@Serializable
data class TeacherDashboardDto(
    val classes: List<CourseDto> = emptyList(),
    val totalAssignedStudents: Int = 0,
    val pendingReviewCount: Int = 0,
    val submissionsToGrade: List<SubmissionQueueItemDto> = emptyList(),
    val upcomingDeadlines: List<AssignmentDto> = emptyList(),
    val upcomingClasses: List<TeacherUpcomingClassDto> = emptyList(),
    val attendanceOverview: TeacherAttendanceSummaryDto = TeacherAttendanceSummaryDto(),
    val studentPerformanceOverview: TeacherPerfSummaryDto = TeacherPerfSummaryDto(),
    val recentActivity: List<AnnouncementDto> = emptyList()
)

@Serializable
data class GradeTrendPointDto(val assignmentId: String, val title: String, val percentage: Double)

@Serializable
data class SubjectPerformanceDto(
    val courseId: String,
    val courseName: String = "Class",
    val subject: String = "General",
    val averagePercent: Double? = null,
    val gradedCount: Int = 0,
    val completedCount: Int = 0,
    val totalCount: Int = 0
)

@Serializable
data class ExamPerformanceItemDto(
    val examId: String,
    val title: String? = null,
    val score: Double? = null,
    val status: String = "",
    val resultsReleased: Boolean = false
)

@Serializable
data class TeacherFeedbackItemDto(
    val assignmentId: String = "",
    val assignmentTitle: String = "",
    val courseName: String = "",
    val authorName: String = "Teacher",
    val message: String = "",
    val createdAt: String? = null
)

@Serializable
data class StudentAnalyticsDto(
    val assignmentCompletionRate: Double = 100.0,
    val totalAssigned: Int = 0,
    val completed: Int = 0,
    val missing: Int = 0,
    val attendanceRatePercent: Double = 100.0,
    val attendanceBreakdown: AttendanceSummaryDto? = null,
    val gradeTrend: List<GradeTrendPointDto> = emptyList(),
    val subjectPerformance: List<SubjectPerformanceDto> = emptyList(),
    val examPerformance: List<ExamPerformanceItemDto> = emptyList(),
    val teacherFeedback: List<TeacherFeedbackItemDto> = emptyList()
)

@Serializable
data class ClassAnalyticsDto(
    val courseId: String,
    val studentCount: Int = 0,
    val publishedAssignments: Int = 0,
    val missingCount: Int = 0,
    val submissionStatusCounts: Map<String, Int> = emptyMap(),
    val gradeDistribution: Map<String, Int> = emptyMap()
)

@Serializable
data class SearchResponseDto(
    val classes: List<CourseDto> = emptyList(),
    val announcements: List<AnnouncementDto> = emptyList(),
    val classwork: List<AssignmentDto> = emptyList(),
    val topics: List<TopicDto> = emptyList()
)

@Serializable
data class AdminAttendanceOverviewDto(
    val sessionsCount: Int = 0,
    val recordsCount: Int = 0,
    val presentOrLateCount: Int = 0,
    val absentCount: Int = 0,
    val attendanceRatePercent: Double = 0.0
)

@Serializable
data class AdminAssignmentCompletionDto(
    val totalAssignments: Int = 0,
    val totalSubmissions: Int = 0,
    val completedCount: Int = 0,
    val missingCount: Int = 0,
    val completionRatePercent: Double = 0.0
)

@Serializable
data class AdminExamPerfDto(
    val totalExams: Int = 0,
    val attemptsCount: Int = 0,
    val completedAttempts: Int = 0,
    val averageScore: Double = 0.0
)

@Serializable
data class AdminDashboardDto(
    val totalUsers: Int = 0,
    val activeUsers: Int = 0,
    val suspendedUsers: Int = 0,
    val pendingTeacherApprovals: Int = 0,
    val totalStudents: Int = 0,
    val totalTeachers: Int = 0,
    val totalParents: Int = 0,
    val totalCourses: Int = 0,
    val activeCourses: Int = 0,
    val totalDepartments: Int = 0,
    val attendanceOverview: AdminAttendanceOverviewDto = AdminAttendanceOverviewDto(),
    val assignmentCompletion: AdminAssignmentCompletionDto = AdminAssignmentCompletionDto(),
    val examPerformance: AdminExamPerfDto = AdminExamPerfDto(),
    val recentActivities: List<AuditEventDto> = emptyList()
)

@Serializable
data class AdminUserItemDto(
    val id: String,
    val email: String,
    val displayName: String,
    val phone: String? = null,
    val isActive: Boolean = true,
    val approvalStatus: String = "APPROVED",
    val isMessagingRestricted: Boolean = false,
    val lastLoginAt: String? = null,
    val roles: List<String> = emptyList()
)

@Serializable
data class AdminUsersResponseDto(val items: List<AdminUserItemDto> = emptyList(), val total: Int = 0)

@Serializable
data class AdminUpdateUserRequest(
    val displayName: String? = null,
    val phone: String? = null,
    val isActive: Boolean? = null,
    val isMessagingRestricted: Boolean? = null
)

@Serializable
data class AdminAssignRoleRequest(val role: String)

@Serializable
data class AdminParentStudentLinkRequest(
    val guardianEmail: String,
    val studentEmail: String,
    val summaryFrequency: String = "WEEKLY"
)

@Serializable
data class AdminParentLinkItemDto(
    val id: String,
    val status: String = "PENDING",
    val guardian: AuthUserDto? = null,
    val student: AuthUserDto? = null,
    val createdAt: String? = null
)

@Serializable
data class AdminClassroomItemDto(
    val id: String,
    val name: String,
    val section: String? = null,
    val subject: String? = null,
    val room: String? = null,
    val classCode: String? = null,
    val status: String = "ACTIVE",
    val ownerId: String = "",
    val ownerName: String = "",
    val teacherCount: Int = 0,
    val studentCount: Int = 0
)

@Serializable
data class AdminCreateClassroomRequest(
    val name: String,
    val section: String? = null,
    val subject: String? = null,
    val room: String? = null,
    val teacherId: String? = null,
    val departmentId: String? = null,
    val termId: String? = null
)

@Serializable
data class AdminUpdateClassroomRequest(
    val name: String? = null,
    val section: String? = null,
    val subject: String? = null,
    val room: String? = null,
    val status: String? = null
)

@Serializable
data class AdminAssignClassroomMemberRequest(val userId: String, val role: String)

@Serializable
data class AdminTransferStudentRequest(
    val studentId: String,
    val fromCourseId: String,
    val toCourseId: String
)

@Serializable
data class AdminSubjectDto(
    val id: String,
    val name: String,
    val code: String? = null,
    val description: String? = null
)

@Serializable
data class AdminCreateSubjectRequest(
    val name: String,
    val code: String? = null,
    val departmentId: String? = null
)

@Serializable
data class AdminAcademicOverviewDto(
    val assignments: List<AdminAcademicAssignmentDto> = emptyList(),
    val submissions: List<AdminAcademicSubmissionDto> = emptyList(),
    val attendanceSessions: List<AdminAcademicAttendanceDto> = emptyList(),
    val exams: List<AdminAcademicExamDto> = emptyList()
)

@Serializable
data class AdminAcademicAssignmentDto(
    val id: String,
    val courseId: String = "",
    val courseName: String = "",
    val title: String,
    val type: String = "ASSIGNMENT",
    val status: String = "PUBLISHED",
    val dueAt: String? = null
)

@Serializable
data class AdminAcademicSubmissionDto(
    val id: String,
    val assignmentTitle: String = "",
    val studentName: String = "",
    val status: String = "ASSIGNED",
    val isLate: Boolean = false,
    val earnedPoints: Double? = null
)

@Serializable
data class AdminAcademicAttendanceDto(
    val id: String,
    val courseName: String = "",
    val title: String = "",
    val sessionDate: String = "",
    val presentCount: Int = 0,
    val absentCount: Int = 0,
    val lateCount: Int = 0
)

@Serializable
data class AdminAcademicExamDto(
    val id: String,
    val courseName: String = "",
    val title: String,
    val status: String = "SCHEDULED",
    val durationMinutes: Int = 60,
    val startsAt: String? = null,
    val endsAt: String? = null,
    val attemptsCount: Int = 0,
    val averageScore: Double? = null
)

@Serializable
data class RbacPermissionDefDto(
    val id: String = "",
    val code: String,
    val category: String,
    val description: String,
    val scopeLevel: String = "CLASSROOM",
    val isSensitive: Boolean = false
)

@Serializable
data class MyRbacPermissionsDto(
    val userId: String = "",
    val institutionId: String = "",
    val roles: List<String> = emptyList(),
    val permissions: List<String> = emptyList()
)

@Serializable
data class RbacCatalogResponseDto(
    val categories: List<String> = emptyList(),
    val permissions: List<RbacPermissionDefDto> = emptyList()
)

@Serializable
data class RbacRoleMatrixItemDto(
    val code: String,
    val displayName: String,
    val description: String? = null,
    val scopeLevel: String = "CLASSROOM",
    val isCustomizable: Boolean = false,
    val defaultPermissions: List<String> = emptyList(),
    val effectivePermissions: List<String> = emptyList(),
    val overridesCount: Int = 0
)

@Serializable
data class RbacRoleMatrixResponseDto(
    val institutionId: String = "",
    val roles: List<RbacRoleMatrixItemDto> = emptyList()
)

@Serializable
data class RbacPermissionToggleRequest(val code: String, val granted: Boolean)

@Serializable
data class UpdateRolePermissionsRequest(
    val updates: List<RbacPermissionToggleRequest>
)

@Serializable
data class AdminCommunicationPoliciesDto(
    val studentMessagingEnabled: Boolean = true,
    val privateMessagingEnabled: Boolean = true,
    val groupDiscussionsEnabled: Boolean = true,
    val parentTeacherMessagingEnabled: Boolean = true
)

@Serializable
data class SchoolAnnouncementDto(
    val id: String,
    val title: String,
    val content: String,
    val audience: String = "ALL",
    val isPinned: Boolean = false,
    val createdAt: String = ""
)

@Serializable
data class AdminPublishSchoolAnnouncementRequest(
    val title: String,
    val content: String,
    val audience: String = "ALL",
    val isPinned: Boolean = false
)

@Serializable
data class AdminClassMessageDto(
    val id: String,
    val courseName: String = "",
    val authorName: String = "",
    val content: String = "",
    val createdAt: String = ""
)

@Serializable
data class AdminCommunicationOverviewDto(
    val policies: AdminCommunicationPoliciesDto = AdminCommunicationPoliciesDto(),
    val schoolAnnouncements: List<SchoolAnnouncementDto> = emptyList(),
    val reportedEvents: List<AuditEventDto> = emptyList(),
    val recentClassMessages: List<AdminClassMessageDto> = emptyList()
)

@Serializable
data class AdminStudentPerfReportDto(
    val studentId: String,
    val displayName: String,
    val email: String = "",
    val totalSubmissions: Int = 0,
    val completedCount: Int = 0,
    val averagePercent: Double? = null
)

@Serializable
data class AdminTeacherPerfReportDto(
    val teacherId: String,
    val displayName: String,
    val email: String = "",
    val classesCount: Int = 0,
    val assignmentsCreated: Int = 0,
    val attendanceSessionsHeld: Int = 0
)

@Serializable
data class AdminClassroomPerfReportDto(
    val courseId: String,
    val courseName: String,
    val studentCount: Int = 0,
    val assignmentsCount: Int = 0,
    val submissionCompletionPercent: Double = 0.0
)

@Serializable
data class AdminExamResultReportDto(
    val examId: String,
    val title: String,
    val attemptsCount: Int = 0,
    val averageScore: Double = 0.0
)

@Serializable
data class AdminReportsDto(
    val studentPerformance: List<AdminStudentPerfReportDto> = emptyList(),
    val teacherPerformance: List<AdminTeacherPerfReportDto> = emptyList(),
    val classroomPerformance: List<AdminClassroomPerfReportDto> = emptyList(),
    val examResults: List<AdminExamResultReportDto> = emptyList()
)

@Serializable
data class AdminInstitutionSettingsDto(
    val institutionId: String = "",
    val name: String = "",
    val slug: String = "",
    val domain: String = "",
    val contactEmail: String = "",
    val academicYear: String = "2026-2027",
    val brandingPrimaryColor: String = "#137333",
    val brandingTagline: String = "",
    val requireTeacherApproval: Boolean = false,
    val enforceMfaForStaff: Boolean = false,
    val allowSelfRegistration: Boolean = true,
    val emailDigestsEnabled: Boolean = true,
    val pushAnnouncementsEnabled: Boolean = true,
    val attendanceAlertsEnabled: Boolean = true,
    val communicationPolicies: AdminCommunicationPoliciesDto = AdminCommunicationPoliciesDto()
)

@Serializable
data class UpdateInstitutionSettingsRequest(
    val name: String? = null,
    val domain: String? = null,
    val contactEmail: String? = null,
    val academicYear: String? = null,
    val brandingPrimaryColor: String? = null,
    val brandingTagline: String? = null,
    val requireTeacherApproval: Boolean? = null,
    val enforceMfaForStaff: Boolean? = null,
    val allowSelfRegistration: Boolean? = null,
    val emailDigestsEnabled: Boolean? = null,
    val pushAnnouncementsEnabled: Boolean? = null,
    val attendanceAlertsEnabled: Boolean? = null
)

@Serializable
data class CreateInstitutionUserRequest(
    val email: String,
    val password: String,
    val displayName: String,
    val role: String
)

@Serializable
data class DepartmentDto(val id: String, val name: String, val code: String? = null)

@Serializable
data class CreateDepartmentRequest(val name: String, val code: String? = null)

@Serializable
data class AcademicTermDto(val id: String, val name: String, val startDate: String, val endDate: String, val isActive: Boolean)

@Serializable
data class CreateTermRequest(val name: String, val startDate: String, val endDate: String, val isActive: Boolean = false)

@Serializable
data class AuditEventDto(
    val id: String,
    val actorEmail: String? = null,
    val eventType: String,
    val resourceType: String? = null,
    val createdAt: String
)

@Serializable
data class AuditEventsResponseDto(val items: List<AuditEventDto> = emptyList(), val total: Int = 0)

@Serializable
data class GuardianWorkItemDto(val courseName: String? = null, val title: String? = null, val dueAt: String? = null)

@Serializable
data class GuardianActivityDto(val courseName: String? = null, val preview: String, val publishedAt: String? = null)

@Serializable
data class GuardianSummaryDto(
    val studentId: String,
    val studentName: String? = null,
    val missingWork: List<GuardianWorkItemDto> = emptyList(),
    val upcomingDeadlines: List<GuardianWorkItemDto> = emptyList(),
    val recentClassActivity: List<GuardianActivityDto> = emptyList()
)

@Serializable
data class RequestGuardianLinkRequest(
    val studentEmail: String,
    val summaryFrequency: String = "WEEKLY"
)

@Serializable
data class GuardianDirectMessageRequest(
    val studentId: String,
    val teacherId: String,
    val courseId: String,
    val subject: String,
    val message: String
)

@Serializable
data class GuardianLinkedChildCardDto(
    val studentId: String,
    val displayName: String = "Student",
    val email: String = "",
    val avatarUrl: String? = null,
    val attendanceRatePercent: Double = 100.0,
    val averageScorePercent: Double = 0.0,
    val completionRatePercent: Double = 100.0,
    val missingCount: Int = 0,
    val upcomingExamsCount: Int = 0
)

@Serializable
data class GuardianTeacherDto(
    val teacherId: String,
    val displayName: String = "Teacher",
    val email: String = "",
    val courseId: String,
    val courseName: String = "",
    val subject: String = "",
    val role: String = "TEACHER"
)

@Serializable
data class GuardianAttendanceRecordItemDto(
    val id: String = "",
    val courseName: String = "",
    val sessionDate: String = "",
    val status: String = "",
    val note: String? = null
)

@Serializable
data class GuardianAttendanceOverviewDto(
    val total: Int = 0,
    val present: Int = 0,
    val late: Int = 0,
    val absent: Int = 0,
    val excused: Int = 0,
    val attendanceRatePercent: Double = 100.0,
    val records: List<GuardianAttendanceRecordItemDto> = emptyList()
)

@Serializable
data class GuardianSubjectPerfDto(
    val courseId: String,
    val courseName: String = "",
    val subject: String = "",
    val averagePercent: Double? = null,
    val completedCount: Int = 0,
    val totalCount: Int = 0
)

@Serializable
data class GuardianGradeTrendDto(
    val assignmentId: String = "",
    val title: String = "",
    val courseName: String = "",
    val earnedPoints: Double? = null,
    val possiblePoints: Double? = null,
    val percentage: Double = 0.0,
    val returnedAt: String? = null
)

@Serializable
data class GuardianAssignmentItemDto(
    val id: String = "",
    val assignmentId: String = "",
    val courseId: String = "",
    val courseName: String = "",
    val title: String = "",
    val dueAt: String? = null,
    val points: Double? = null
)

@Serializable
data class GuardianAcademicsOverviewDto(
    val totalAssignments: Int = 0,
    val completedCount: Int = 0,
    val missingCount: Int = 0,
    val completionRatePercent: Double = 100.0,
    val averageScorePercent: Double = 0.0,
    val subjectPerformance: List<GuardianSubjectPerfDto> = emptyList(),
    val gradeTrend: List<GuardianGradeTrendDto> = emptyList(),
    val upcomingAssignments: List<GuardianAssignmentItemDto> = emptyList(),
    val missingWork: List<GuardianAssignmentItemDto> = emptyList()
)

@Serializable
data class GuardianExamScheduleDto(
    val id: String,
    val courseId: String = "",
    val courseName: String = "",
    val title: String = "",
    val startsAt: String = "",
    val endsAt: String = "",
    val durationMinutes: Int = 60,
    val status: String = ""
)

@Serializable
data class GuardianExamResultItemDto(
    val examId: String,
    val courseId: String = "",
    val courseName: String = "",
    val title: String = "",
    val score: Double? = null,
    val status: String = "",
    val submittedAt: String? = null
)

@Serializable
data class GuardianExamsOverviewDto(
    val upcomingExams: List<GuardianExamScheduleDto> = emptyList(),
    val results: List<GuardianExamResultItemDto> = emptyList()
)

@Serializable
data class GuardianFeedbackDto(
    val assignmentTitle: String = "",
    val courseName: String = "",
    val authorName: String = "Teacher",
    val message: String = "",
    val createdAt: String? = null
)

@Serializable
data class GuardianMaterialItemDto(
    val id: String,
    val courseId: String = "",
    val courseName: String = "",
    val title: String = "",
    val instructions: String? = null,
    val publishedAt: String? = null,
    val attachments: List<AttachmentDto> = emptyList()
)

@Serializable
data class GuardianAnnouncementItemDto(
    val id: String,
    val courseId: String = "",
    val courseName: String = "",
    val authorName: String = "Teacher",
    val preview: String = "",
    val publishedAt: String? = null
)

@Serializable
data class GuardianChildOverviewDto(
    val student: AuthUserDto,
    val authorizedTeachers: List<GuardianTeacherDto> = emptyList(),
    val attendance: GuardianAttendanceOverviewDto = GuardianAttendanceOverviewDto(),
    val academics: GuardianAcademicsOverviewDto = GuardianAcademicsOverviewDto(),
    val exams: GuardianExamsOverviewDto = GuardianExamsOverviewDto(),
    val teacherFeedback: List<GuardianFeedbackDto> = emptyList(),
    val upcomingClasses: List<TeacherUpcomingClassDto> = emptyList(),
    val materials: List<GuardianMaterialItemDto> = emptyList(),
    val recentClassAnnouncements: List<GuardianAnnouncementItemDto> = emptyList()
)

@Serializable
data class GuardianDashboardDto(
    val linkedChildren: List<GuardianLinkedChildCardDto> = emptyList(),
    val selectedChildOverview: GuardianChildOverviewDto? = null,
    val schoolAnnouncements: List<SchoolAnnouncementDto> = emptyList(),
    val unreadNotifications: Int = 0,
    val recentNotifications: List<NotificationDto> = emptyList()
)

@Serializable
data class IntegrationDto(
    val id: String,
    val serviceName: String,
    val authorizedScopes: List<String> = emptyList(),
    val isActive: Boolean = false,
    val connectionStatus: String = "DISCONNECTED"
)

@Serializable
data class TimetableCourseRefDto(
    val id: String,
    val name: String,
    val section: String? = null
)

@Serializable
data class TimetableSlotDto(
    val id: String,
    val courseId: String,
    val teacherId: String? = null,
    val dayOfWeek: Int,
    val startTime: String,
    val endTime: String,
    val room: String? = null,
    val subject: String? = null,
    val status: String = "SCHEDULED",
    val note: String? = null,
    val course: TimetableCourseRefDto? = null,
    val teacher: AuthUserDto? = null
)

@Serializable
data class CreateTimetableSlotRequest(
    val dayOfWeek: Int,
    val startTime: String,
    val endTime: String,
    val room: String? = null,
    val subject: String? = null,
    val note: String? = null
)

@Serializable
data class UpdateTimetableSlotRequest(
    val dayOfWeek: Int? = null,
    val startTime: String? = null,
    val endTime: String? = null,
    val room: String? = null,
    val status: String? = null,
    val note: String? = null
)

@Serializable
data class GrantExtensionRequest(
    val studentId: String,
    val extendedDueAt: String,
    val reason: String? = null
)

// ==================== PLATFORM SUPER ADMIN ====================

@Serializable
data class PlatformUsageStatsDto(
    val activeSessions24h: Int = 0,
    val activeUsersLast7d: Int = 0,
    val totalStorageFiles: Int = 0,
    val newInstitutionsLast30d: Int = 0,
    val auditEventsLast24h: Int = 0
)

@Serializable
data class PlatformActivityDto(
    val id: String,
    val institutionId: String? = null,
    val institutionName: String = "Platform",
    val actorEmail: String? = null,
    val eventType: String,
    val resourceType: String? = null,
    val resourceId: String? = null,
    val createdAt: String
)

@Serializable
data class SuperAdminDashboardDto(
    val totalInstitutions: Int = 0,
    val activeInstitutions: Int = 0,
    val pendingInstitutions: Int = 0,
    val suspendedInstitutions: Int = 0,
    val deactivatedInstitutions: Int = 0,
    val rejectedInstitutions: Int = 0,
    val totalUsers: Int = 0,
    val totalTeachers: Int = 0,
    val totalStudents: Int = 0,
    val totalParents: Int = 0,
    val totalAdmins: Int = 0,
    val totalSuperAdmins: Int = 0,
    val totalClassrooms: Int = 0,
    val activeClassrooms: Int = 0,
    val platformUsage: PlatformUsageStatsDto = PlatformUsageStatsDto(),
    val recentActivities: List<PlatformActivityDto> = emptyList()
)

@Serializable
data class InstitutionStatsSummaryDto(
    val userCount: Int = 0,
    val activeUsersCount: Int = 0,
    val adminCount: Int = 0,
    val teacherCount: Int = 0,
    val studentCount: Int = 0,
    val parentCount: Int = 0,
    val classroomCount: Int = 0,
    val activeClassroomCount: Int = 0
)

@Serializable
data class PlatformInstitutionDto(
    val id: String,
    val name: String,
    val slug: String,
    val domain: String? = null,
    val contactEmail: String? = null,
    val status: String = "ACTIVE",
    val isActive: Boolean = true,
    val subscriptionPlan: String = "STANDARD",
    val subscriptionStatus: String = "ACTIVE",
    val maxUsers: Int = 500,
    val maxClassrooms: Int = 100,
    val rejectionReason: String? = null,
    val suspendedReason: String? = null,
    val createdAt: String? = null,
    val updatedAt: String? = null,
    val stats: InstitutionStatsSummaryDto = InstitutionStatsSummaryDto()
)

@Serializable
data class PlatformInstitutionsListDto(
    val items: List<PlatformInstitutionDto> = emptyList(),
    val total: Int = 0
)

@Serializable
data class InstitutionDetailStatsDto(
    val totalUsers: Int = 0,
    val activeUsers: Int = 0,
    val adminCount: Int = 0,
    val teacherCount: Int = 0,
    val studentCount: Int = 0,
    val parentCount: Int = 0,
    val totalClassrooms: Int = 0,
    val activeClassrooms: Int = 0
)

@Serializable
data class PlatformUserDto(
    val id: String,
    val email: String,
    val displayName: String,
    val institutionId: String? = null,
    val institutionName: String? = null,
    val institutionSlug: String? = null,
    val roles: List<String> = emptyList(),
    val isActive: Boolean = true,
    val isVerified: Boolean = false,
    val mfaEnabled: Boolean = false,
    val lastLoginAt: String? = null,
    val createdAt: String? = null
)

@Serializable
data class PlatformInstitutionDetailDto(
    val institution: PlatformInstitutionDto,
    val stats: InstitutionDetailStatsDto = InstitutionDetailStatsDto(),
    val administrators: List<PlatformUserDto> = emptyList(),
    val recentActivities: List<PlatformActivityDto> = emptyList()
)

@Serializable
data class CreatePlatformInstitutionRequest(
    val name: String,
    val slug: String,
    val domain: String? = null,
    val contactEmail: String? = null,
    val subscriptionPlan: String = "STANDARD",
    val maxUsers: Int = 500,
    val maxClassrooms: Int = 100,
    val initialAdminEmail: String? = null,
    val initialAdminPassword: String? = null,
    val initialAdminName: String? = null
)

@Serializable
data class UpdatePlatformInstitutionRequest(
    val name: String? = null,
    val domain: String? = null,
    val contactEmail: String? = null,
    val subscriptionPlan: String? = null,
    val subscriptionStatus: String? = null,
    val maxUsers: Int? = null,
    val maxClassrooms: Int? = null
)

@Serializable
data class InstitutionReasonRequest(
    val reason: String? = null
)

@Serializable
data class ProvisionAdminRequest(
    val email: String,
    val password: String? = null,
    val displayName: String? = null
)

@Serializable
data class CreateSuperAdminRequest(
    val email: String,
    val password: String,
    val displayName: String
)

@Serializable
data class PlatformUsersResponseDto(
    val items: List<PlatformUserDto> = emptyList(),
    val total: Int = 0
)

@Serializable
data class SecurityIssuesSummaryDto(
    val recentSecurityAlertsCount: Int = 0,
    val suspendedAccountsCount: Int = 0,
    val adminsWithoutMfaCount: Int = 0
)

@Serializable
data class PlatformSecurityIssuesDto(
    val summary: SecurityIssuesSummaryDto = SecurityIssuesSummaryDto(),
    val alerts: List<PlatformActivityDto> = emptyList(),
    val suspendedAccounts: List<PlatformUserDto> = emptyList()
)

@Serializable
data class PlatformSettingsDto(
    val id: String = "",
    val key: String = "global",
    val platformName: String = "SmartClass Global Platform",
    val supportEmail: String = "support@smartclass.edu",
    val maintenanceMode: Boolean = false,
    val maintenanceMessage: String? = null,
    val allowUserSelfRegistration: Boolean = true,
    val requireEmailVerification: Boolean = true,
    val defaultUserRole: String = "STUDENT",
    val enforceMfaForAdmins: Boolean = false,
    val minPasswordLength: Int = 10,
    val sessionTimeoutMinutes: Int = 10080,
    val maxLoginAttempts: Int = 10,
    val emailNotificationsEnabled: Boolean = true,
    val pushNotificationsEnabled: Boolean = true,
    val globalAnnouncementBanner: String? = null,
    val institutionRegistrationMode: String = "OPEN",
    val defaultTrialDays: Int = 14,
    val defaultSubscriptionPlan: String = "STANDARD",
    val paidSubscriptionsEnabled: Boolean = false,
    val billingCurrency: String = "USD"
)

@Serializable
data class UpdatePlatformSettingsRequest(
    val platformName: String? = null,
    val supportEmail: String? = null,
    val maintenanceMode: Boolean? = null,
    val maintenanceMessage: String? = null,
    val allowUserSelfRegistration: Boolean? = null,
    val requireEmailVerification: Boolean? = null,
    val defaultUserRole: String? = null,
    val enforceMfaForAdmins: Boolean? = null,
    val minPasswordLength: Int? = null,
    val sessionTimeoutMinutes: Int? = null,
    val maxLoginAttempts: Int? = null,
    val emailNotificationsEnabled: Boolean? = null,
    val pushNotificationsEnabled: Boolean? = null,
    val globalAnnouncementBanner: String? = null,
    val institutionRegistrationMode: String? = null,
    val defaultTrialDays: Int? = null,
    val defaultSubscriptionPlan: String? = null,
    val paidSubscriptionsEnabled: Boolean? = null,
    val billingCurrency: String? = null
)

@Serializable
data class PlatformAuditLogsResponseDto(
    val items: List<PlatformActivityDto> = emptyList(),
    val total: Int = 0
)
