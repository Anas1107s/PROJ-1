package com.smartclass.lms.data.repository

import android.content.Context
import android.net.Uri
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.db.dao.*
import com.smartclass.lms.data.db.entity.*
import com.smartclass.lms.util.OfflineSyncWorker
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class LmsRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val api: SmartClassApi,
    private val courseDao: CourseDao,
    private val announcementDao: AnnouncementDao,
    private val classworkDao: ClassworkDao,
    private val draftDao: SubmissionDraftDao,
    private val notificationDao: NotificationDao
) {
    private val json = Json { ignoreUnknownKeys = true }

    fun observeCachedCourses(): Flow<List<CourseEntity>> = courseDao.observeActiveCourses()
    fun observeCachedAnnouncements(courseId: String): Flow<List<AnnouncementEntity>> = announcementDao.observeForCourse(courseId)
    fun observeCachedClasswork(courseId: String): Flow<List<ClassworkEntity>> = classworkDao.observeForCourse(courseId)
    fun observeSubmissionDraft(assignmentId: String): Flow<SubmissionDraftEntity?> = draftDao.observeDraft(assignmentId)
    fun observeAllOfflineDrafts(): Flow<List<SubmissionDraftEntity>> = draftDao.observeAllDrafts()
    fun observePendingSyncCount(): Flow<Int> = draftDao.observePendingCount()
    suspend fun deleteOfflineDraft(assignmentId: String) = draftDao.deleteByAssignmentId(assignmentId)
    fun observeNotifications(): Flow<List<NotificationEntity>> = notificationDao.observeAll()
    fun observeUnreadNotificationCount(): Flow<Int> = notificationDao.observeUnreadCount()

    suspend fun refreshClasses(): Result<List<CourseDto>> = runCatching {
        val list = api.listClasses()
        courseDao.upsertAll(
            list.map {
                CourseEntity(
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
                    isMuted = it.isMuted,
                    updatedAt = it.updatedAt.orEmpty()
                )
            }
        )
        list
    }

    suspend fun refreshStream(courseId: String, filter: String? = null): Result<List<AnnouncementDto>> = runCatching {
        val resp = api.listStream(courseId, filter)
        if (filter == null || filter == "all") {
            announcementDao.upsertAll(
                resp.items.map {
                    AnnouncementEntity(
                        id = it.id,
                        courseId = it.courseId,
                        authorId = it.authorId,
                        authorName = it.authorName,
                        content = it.content,
                        status = it.status,
                        isPinned = it.isPinned,
                        isImportant = it.isImportant,
                        publishedAt = it.publishedAt,
                        commentsJson = json.encodeToString(it.comments)
                    )
                }
            )
        }
        resp.items
    }

    suspend fun refreshClasswork(
        courseId: String,
        topicId: String? = null,
        status: String? = null,
        search: String? = null,
        favouritesOnly: Boolean? = null
    ): Result<List<AssignmentDto>> = runCatching {
        val items = api.listClasswork(courseId, topicId, status, null, search, favouritesOnly)
        if (topicId == null && status == null && search == null && favouritesOnly != true) {
            classworkDao.upsertAll(
                items.map {
                    ClassworkEntity(
                        id = it.id,
                        courseId = it.courseId,
                        topicId = it.topicId,
                        topicName = it.topic?.name,
                        type = it.type,
                        title = it.title,
                        instructions = it.instructions,
                        points = it.points,
                        dueAt = it.dueAt,
                        status = it.status,
                        mySubmissionStatus = it.mySubmissionStatus,
                        isFavourite = it.isFavourite,
                        folderName = it.folderName
                    )
                }
            )
        }
        items
    }

    suspend fun saveOfflineDraftAndQueueTurnIn(
        courseId: String,
        assignmentId: String,
        textResponse: String,
        localFileUris: List<Uri>,
        queueImmediateUpload: Boolean,
        baseSubmissionVersion: Int? = null,
        baseAssignmentUpdatedAt: String? = null
    ) {
        val entity = SubmissionDraftEntity(
            assignmentId = assignmentId,
            courseId = courseId,
            textResponse = textResponse,
            localFileUrisJson = json.encodeToString(localFileUris.map { it.toString() }),
            syncStatus = if (queueImmediateUpload) "PENDING_SYNC" else "SYNCED",
            idempotencyKey = UUID.randomUUID().toString(),
            updatedAtMillis = System.currentTimeMillis(),
            baseSubmissionVersion = baseSubmissionVersion,
            baseAssignmentUpdatedAt = baseAssignmentUpdatedAt
        )
        draftDao.upsert(entity)
        if (queueImmediateUpload) {
            OfflineSyncWorker.enqueue(context)
        }
    }

    suspend fun uploadUri(uri: Uri): Result<FileUploadDto> = runCatching {
        val mime = context.contentResolver.getType(uri) ?: "application/octet-stream"
        val name = uri.lastPathSegment?.substringAfterLast('/') ?: "upload.bin"
        val directCapBytes = 100L * 1024L * 1024L

        val fileSize = context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
        if (fileSize > directCapBytes) {
            // Chunked upload protocol for >100 MB media without exhausting mobile RAM
            val chunkSize = 4 * 1024 * 1024
            val totalChunks = ((fileSize + chunkSize - 1) / chunkSize).toInt().coerceAtLeast(1)
            val init = api.initChunkedUpload(
                InitChunkedUploadRequest(
                    originalName = name,
                    mimeType = mime,
                    totalSize = fileSize,
                    totalChunks = totalChunks
                )
            )
            context.contentResolver.openInputStream(uri)?.use { stream ->
                val buffer = ByteArray(chunkSize)
                var chunkIndex = 0
                while (true) {
                    val read = stream.read(buffer)
                    if (read <= 0) break
                    val chunkBytes = if (read == buffer.size) buffer else buffer.copyOf(read)
                    val part = MultipartBody.Part.createFormData(
                        "chunk",
                        "$name.part$chunkIndex",
                        chunkBytes.toRequestBody("application/octet-stream".toMediaTypeOrNull())
                    )
                    api.uploadChunk(init.uploadId, chunkIndex, part)
                    chunkIndex++
                }
            } ?: error("Unable to stream selected file")
            api.completeChunkedUpload(init.uploadId)
        } else {
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: error("Unable to read selected file")
            val part = MultipartBody.Part.createFormData(
                "file",
                name,
                bytes.toRequestBody(mime.toMediaTypeOrNull())
            )
            api.uploadFile(part)
        }
    }

    suspend fun refreshNotifications(): Result<NotificationsResponseDto> = runCatching {
        val res = api.listNotifications()
        notificationDao.upsertAll(
            res.items.map {
                NotificationEntity(
                    id = it.id,
                    courseId = it.courseId,
                    category = it.category,
                    priority = it.priority,
                    title = it.title,
                    body = it.body,
                    referenceType = it.referenceType,
                    referenceId = it.referenceId,
                    isRead = it.isRead,
                    createdAt = it.createdAt
                )
            }
        )
        res
    }

    suspend fun markNotificationRead(id: String) {
        notificationDao.markRead(id)
        runCatching { api.markNotificationRead(id) }
    }
}
