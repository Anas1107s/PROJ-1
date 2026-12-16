package com.smartclass.lms.data.api

import com.smartclass.lms.BuildConfig
import com.smartclass.lms.data.api.dto.AuthResponseDto
import com.smartclass.lms.data.api.dto.RefreshRequest
import com.smartclass.lms.data.local.SecureTokenStore
import com.smartclass.lms.data.local.StoredAccountSession
import com.smartclass.lms.data.security.SecureTransportManager
import kotlinx.serialization.json.Json
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.Route
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthInterceptor @Inject constructor(
    private val tokenStore: SecureTokenStore
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val path = original.url.encodedPath
        if (path.endsWith("/auth/login") || path.endsWith("/auth/register") || path.endsWith("/auth/refresh")) {
            return chain.proceed(original)
        }
        val token = tokenStore.getAccessToken()
        val request = if (!token.isNullOrBlank()) {
            original.newBuilder()
                .header("Authorization", "Bearer $token")
                .build()
        } else {
            original
        }
        return chain.proceed(request)
    }
}

@Singleton
class TokenAuthenticator @Inject constructor(
    private val tokenStore: SecureTokenStore,
    private val secureTransportManager: SecureTransportManager,
    private val secureChannelInterceptor: SecureChannelInterceptor
) : Authenticator {
    private val json = Json { ignoreUnknownKeys = true }

    override fun authenticate(route: Route?, response: Response): Request? {
        if (responseCount(response) >= 2) return null
        val refreshToken = tokenStore.getRefreshToken() ?: return null

        synchronized(this) {
            val latestToken = tokenStore.getAccessToken()
            val reqAuth = response.request.header("Authorization")?.removePrefix("Bearer ")
            if (latestToken != null && latestToken != reqAuth) {
                return response.request.newBuilder()
                    .header("Authorization", "Bearer $latestToken")
                    .build()
            }

            val client = secureTransportManager.buildHardenedBaseClientBuilder()
                .addInterceptor(secureChannelInterceptor)
                .build()
            val bodyJson = json.encodeToString(RefreshRequest.serializer(), RefreshRequest(refreshToken))
            val refreshReq = Request.Builder()
                .url("${BuildConfig.API_BASE_URL}auth/refresh")
                .post(bodyJson.toRequestBody("application/json".toMediaType()))
                .build()

            val refreshResp = runCatching { client.newCall(refreshReq).execute() }.getOrNull() ?: return null
            if (!refreshResp.isSuccessful) {
                tokenStore.clearActiveSession()
                return null
            }

            val raw = refreshResp.body?.string() ?: return null
            val auth = runCatching { json.decodeFromString(AuthResponseDto.serializer(), raw) }.getOrNull()
                ?: return null

            if (auth.accessToken != null && auth.refreshToken != null && auth.user != null) {
                tokenStore.saveActiveSession(
                    StoredAccountSession(
                        userId = auth.user.id,
                        email = auth.user.email,
                        displayName = auth.user.displayName,
                        institutionId = auth.user.institutionId,
                        roles = auth.user.roles,
                        accessToken = auth.accessToken,
                        refreshToken = auth.refreshToken,
                        sessionId = auth.sessionId.orEmpty()
                    )
                )
                return response.request.newBuilder()
                    .header("Authorization", "Bearer ${auth.accessToken}")
                    .build()
            }
            return null
        }
    }

    private fun responseCount(response: Response): Int {
        var count = 1
        var prior = response.priorResponse
        while (prior != null) {
            count++
            prior = prior.priorResponse
        }
        return count
    }
}
