package com.smartclass.lms.data.db.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "courses")
data class CourseEntity(
    @PrimaryKey val id: String,
    val institutionId: String,
    val ownerId: String,
    val ownerName: String?,
    val name: String,
    val section: String?,
    val subject: String?,
    val room: String?,
    val description: String?,
    val classCode: String?,
    val codeEnabled: Boolean,
    val status: String,
    val meetingLink: String?,
    val streamPermission: String,
    val myRole: String?,
    val isMuted: Boolean,
    val updatedAt: String
)

@Entity(tableName = "announcements")
data class AnnouncementEntity(
    @PrimaryKey val id: String,
    val courseId: String,
    val authorId: String,
    val authorName: String?,
    val content: String,
    val status: String,
    val isPinned: Boolean,
    val isImportant: Boolean,
    val publishedAt: String?,
    val commentsJson: String
)

@Entity(tableName = "classwork")
data class ClassworkEntity(
    @PrimaryKey val id: String,
    val courseId: String,
    val topicId: String?,
    val topicName: String?,
    val type: String,
    val title: String,
    val instructions: String?,
    val points: Double?,
    val dueAt: String?,
    val status: String,
    val mySubmissionStatus: String?,
    val isFavourite: Boolean,
    val folderName: String?
)

@Entity(tableName = "submission_drafts")
data class SubmissionDraftEntity(
    @PrimaryKey val assignmentId: String,
    val courseId: String,
    val textResponse: String,
    val localFileUrisJson: String,
    val syncStatus: String, // SYNCED | PENDING_SYNC | SYNCING | FAILED
    val idempotencyKey: String,
    val updatedAtMillis: Long,
    val errorMessage: String? = null,
    val baseSubmissionVersion: Int? = null,
    val baseAssignmentUpdatedAt: String? = null
)

@Entity(tableName = "exam_drafts")
data class ExamDraftEntity(
    @PrimaryKey val attemptId: String,
    val examId: String,
    val answersJson: String,
    val syncStatus: String,
    val updatedAtMillis: Long
)

@Entity(tableName = "notifications")
data class NotificationEntity(
    @PrimaryKey val id: String,
    val courseId: String?,
    val category: String,
    val priority: String,
    val title: String,
    val body: String,
    val referenceType: String?,
    val referenceId: String?,
    val isRead: Boolean,
    val createdAt: String
)
