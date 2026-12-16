package com.smartclass.lms.data.db.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import com.smartclass.lms.data.db.entity.AnnouncementEntity
import com.smartclass.lms.data.db.entity.ClassworkEntity
import com.smartclass.lms.data.db.entity.CourseEntity
import com.smartclass.lms.data.db.entity.ExamDraftEntity
import com.smartclass.lms.data.db.entity.NotificationEntity
import com.smartclass.lms.data.db.entity.SubmissionDraftEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface CourseDao {
    @Query("SELECT * FROM courses WHERE status = 'ACTIVE' ORDER BY name ASC")
    fun observeActiveCourses(): Flow<List<CourseEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(courses: List<CourseEntity>)

    @Query("DELETE FROM courses")
    suspend fun clearAll()
}

@Dao
interface AnnouncementDao {
    @Query("SELECT * FROM announcements WHERE courseId = :courseId ORDER BY isPinned DESC, publishedAt DESC")
    fun observeForCourse(courseId: String): Flow<List<AnnouncementEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<AnnouncementEntity>)
}

@Dao
interface ClassworkDao {
    @Query("SELECT * FROM classwork WHERE courseId = :courseId ORDER BY dueAt ASC")
    fun observeForCourse(courseId: String): Flow<List<ClassworkEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<ClassworkEntity>)
}

@Dao
interface SubmissionDraftDao {
    @Query("SELECT * FROM submission_drafts WHERE assignmentId = :assignmentId")
    fun observeDraft(assignmentId: String): Flow<SubmissionDraftEntity?>

    @Query("SELECT * FROM submission_drafts ORDER BY updatedAtMillis DESC")
    fun observeAllDrafts(): Flow<List<SubmissionDraftEntity>>

    @Query("SELECT * FROM submission_drafts WHERE syncStatus IN ('PENDING_SYNC', 'FAILED')")
    suspend fun getPendingSyncDrafts(): List<SubmissionDraftEntity>

    @Query("SELECT COUNT(*) FROM submission_drafts WHERE syncStatus IN ('PENDING_SYNC', 'SYNCING', 'FAILED')")
    fun observePendingCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(draft: SubmissionDraftEntity)

    @Query("DELETE FROM submission_drafts WHERE assignmentId = :assignmentId")
    suspend fun deleteByAssignmentId(assignmentId: String)
}

@Dao
interface ExamDraftDao {
    @Query("SELECT * FROM exam_drafts WHERE attemptId = :attemptId")
    suspend fun getByAttempt(attemptId: String): ExamDraftEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(draft: ExamDraftEntity)
}

@Dao
interface NotificationDao {
    @Query("SELECT * FROM notifications ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<NotificationEntity>>

    @Query("SELECT COUNT(*) FROM notifications WHERE isRead = 0")
    fun observeUnreadCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<NotificationEntity>)

    @Query("UPDATE notifications SET isRead = 1 WHERE id = :id")
    suspend fun markRead(id: String)
}
