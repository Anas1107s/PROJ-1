package com.smartclass.lms.util

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.smartclass.lms.MainActivity
import com.smartclass.lms.R
import com.smartclass.lms.SmartClassApp
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.RegisterFcmRequest
import com.smartclass.lms.data.local.SecureTokenStore
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class SmartClassMessagingService : FirebaseMessagingService() {

    @Inject lateinit var api: SmartClassApi
    @Inject lateinit var tokenStore: SecureTokenStore

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        if (tokenStore.getAccessToken() != null) {
            CoroutineScope(Dispatchers.IO).launch {
                runCatching { api.registerFcmToken(RegisterFcmRequest(token = token)) }
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.notification?.title ?: message.data["title"] ?: "SmartClass Update"
        val body = message.notification?.body ?: message.data["body"] ?: ""
        val category = message.data["category"] ?: ""

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("referenceType", message.data["referenceType"])
            putExtra("referenceId", message.data["referenceId"])
            putExtra("courseId", message.data["courseId"])
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            System.currentTimeMillis().toInt(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val channelId = if (category == "EXAMINATION" || category == "GRADE_PUBLISHED") {
            SmartClassApp.CHANNEL_PRIORITY
        } else {
            SmartClassApp.CHANNEL_GENERAL
        }

        val notif = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        val nm = getSystemService(NotificationManager::class.java)
        nm.notify(System.currentTimeMillis().toInt(), notif)
    }
}
