package com.smartclass.lms.util

import com.smartclass.lms.BuildConfig
import com.smartclass.lms.data.local.SecureTokenStore
import com.smartclass.lms.data.security.SecureTransportManager
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.launch
import org.json.JSONObject
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SocketManager @Inject constructor(
    private val tokenStore: SecureTokenStore,
    private val secureTransport: SecureTransportManager
) {
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var socket: Socket? = null
    private val _courseUpdates = MutableSharedFlow<String>(extraBufferCapacity = 32)
    val courseUpdates = _courseUpdates.asSharedFlow()

    fun connectAndJoinCourse(courseId: String) {
        ioScope.launch {
            runCatching {
                val token = tokenStore.getAccessToken()
                val e2eeSession = secureTransport.getOrEstablishSession()
                if (socket == null) {
                    val opts = IO.Options().apply {
                        secure = BuildConfig.WS_BASE_URL.startsWith("https", ignoreCase = true)
                        if (!token.isNullOrBlank()) {
                            auth = buildMap {
                                put("token", token)
                                if (e2eeSession != null) {
                                    put("e2eeSessionId", e2eeSession.sessionId)
                                }
                            }
                            extraHeaders = mapOf("Authorization" to listOf("Bearer $token"))
                        }
                    }
                    socket = IO.socket("${BuildConfig.WS_BASE_URL}/stream", opts)
                    socket?.on("announcement.created") { _courseUpdates.tryEmit(courseId) }
                    socket?.on("announcement.updated") { _courseUpdates.tryEmit(courseId) }
                    socket?.on("announcement.deleted") { _courseUpdates.tryEmit(courseId) }
                    socket?.on("comment.created") { _courseUpdates.tryEmit(courseId) }
                    socket?.connect()
                }
                val payload = JSONObject().put("courseId", courseId)
                socket?.emit("joinCourse", payload)
            }
        }
    }

    fun leaveCourse(courseId: String) {
        runCatching {
            socket?.emit("leaveCourse", JSONObject().put("courseId", courseId))
        }
    }
}
