package com.smartclass.lms

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import androidx.hilt.work.HiltWorkerFactory
import androidx.work.Configuration
import dagger.hilt.android.HiltAndroidApp
import javax.inject.Inject

@HiltAndroidApp
class SmartClassApp : Application(), Configuration.Provider {

    @Inject
    lateinit var workerFactory: HiltWorkerFactory

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder()
            .setWorkerFactory(workerFactory)
            .build()

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            val generalChannel = NotificationChannel(
                CHANNEL_GENERAL,
                "Class Updates & Assignments",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Announcements, new assignments, comments, and attendance updates"
            }
            val priorityChannel = NotificationChannel(
                CHANNEL_PRIORITY,
                "Priority Alerts & Exams",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Upcoming exams, grades returned, and urgent notices"
            }
            nm.createNotificationChannel(generalChannel)
            nm.createNotificationChannel(priorityChannel)
        }
    }

    companion object {
        const val CHANNEL_GENERAL = "smartclass_general"
        const val CHANNEL_PRIORITY = "smartclass_priority"
    }
}
