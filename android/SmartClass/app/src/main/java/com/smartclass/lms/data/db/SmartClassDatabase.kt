package com.smartclass.lms.data.db

import androidx.room.Database
import androidx.room.RoomDatabase
import com.smartclass.lms.data.db.dao.AnnouncementDao
import com.smartclass.lms.data.db.dao.ClassworkDao
import com.smartclass.lms.data.db.dao.CourseDao
import com.smartclass.lms.data.db.dao.ExamDraftDao
import com.smartclass.lms.data.db.dao.NotificationDao
import com.smartclass.lms.data.db.dao.SubmissionDraftDao
import com.smartclass.lms.data.db.entity.AnnouncementEntity
import com.smartclass.lms.data.db.entity.ClassworkEntity
import com.smartclass.lms.data.db.entity.CourseEntity
import com.smartclass.lms.data.db.entity.ExamDraftEntity
import com.smartclass.lms.data.db.entity.NotificationEntity
import com.smartclass.lms.data.db.entity.SubmissionDraftEntity

@Database(
    entities = [
        CourseEntity::class,
        AnnouncementEntity::class,
        ClassworkEntity::class,
        SubmissionDraftEntity::class,
        ExamDraftEntity::class,
        NotificationEntity::class
    ],
    version = 2,
    exportSchema = false
)
abstract class SmartClassDatabase : RoomDatabase() {
    abstract fun courseDao(): CourseDao
    abstract fun announcementDao(): AnnouncementDao
    abstract fun classworkDao(): ClassworkDao
    abstract fun submissionDraftDao(): SubmissionDraftDao
    abstract fun examDraftDao(): ExamDraftDao
    abstract fun notificationDao(): NotificationDao
}
