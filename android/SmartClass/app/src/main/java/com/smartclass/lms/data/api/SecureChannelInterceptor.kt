package com.smartclass.lms.data.api

import com.smartclass.lms.data.security.E2eeActiveSession
import com.smartclass.lms.data.security.EncryptedPayloadWrapperDto
import com.smartclass.lms.data.security.SecureTransportManager
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Signs every REST call with ECDH-derived HMAC-SHA256 + Timestamp + Nonce anti-replay headers,
 * encrypts sensitive JSON payloads via AES-256-GCM envelopes, and transparently decrypts
 * encrypted server responses.
 */
@Singleton
class SecureChannelInterceptor @Inject constructor(
    private val secureTransport: SecureTransportManager
) : Interceptor {

    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val encodedPath = original.url.encodedPath

        // Handshake endpoints and binary multipart uploads bypass envelope wrapping
        val isHandshakeRoute = encodedPath.endsWith("/security/handshake") ||
            encodedPath.endsWith("/security/session-key")
        val contentType = original.body?.contentType()?.toString().orEmpty()
        val isMultipart = contentType.startsWith("multipart/", ignoreCase = true)

        if (isHandshakeRoute || isMultipart) {
            return chain.proceed(original)
        }

        val session = secureTransport.getOrEstablishSession()
            ?: return chain.proceed(original)

        val prepared = buildSignedRequest(original, session)
        val response = chain.proceed(prepared)

        // If backend rotated keys or expired session cleanly re-handshake once
        if (response.code == 401) {
            val peekBody = response.peekBody(1024).string()
            if (peekBody.contains("E2EE session", ignoreCase = true)) {
                response.close()
                secureTransport.invalidateSession()
                val refreshed = secureTransport.getOrEstablishSession() ?: return chain.proceed(original)
                val retryReq = buildSignedRequest(original, refreshed)
                return decryptIfEncrypted(chain.proceed(retryReq), refreshed)
            }
        }

        return decryptIfEncrypted(response, session)
    }

    private fun buildSignedRequest(original: Request, session: E2eeActiveSession): Request {
        val timestamp = System.currentTimeMillis().toString()
        val nonce = secureTransport.generateRandomHex(16)
        val encodedPath = original.url.encodedPath
        val encodedQuery = original.url.encodedQuery
        val originalUrl = if (encodedQuery != null) "$encodedPath?$encodedQuery" else encodedPath

        val rawBodyBytes = original.body?.let { body ->
            val buf = Buffer()
            body.writeTo(buf)
            buf.readByteArray()
        } ?: ByteArray(0)

        val isSensitiveBody = rawBodyBytes.isNotEmpty() && (
            encodedPath.contains("/auth/") ||
                encodedPath.contains("/users/me") ||
                encodedPath.contains("/submissions/") ||
                encodedPath.contains("/exam-attempts/") ||
                encodedPath.contains("/guardian/")
            )

        val finalBodyBytes: ByteArray
        val finalRequestBody = if (isSensitiveBody && original.body?.contentType()?.subtype == "json") {
            val plainText = String(rawBodyBytes, Charsets.UTF_8)
            val envelope = SecureTransportManager.encryptJsonPayload(
                sessionId = session.sessionId,
                encKey = session.encKey,
                timestamp = timestamp,
                nonce = nonce,
                plaintextJson = plainText
            )
            val wrappedJson = json.encodeToString(EncryptedPayloadWrapperDto(envelope))
            finalBodyBytes = wrappedJson.toByteArray(Charsets.UTF_8)
            wrappedJson.toRequestBody("application/json; charset=utf-8".toMediaType())
        } else {
            finalBodyBytes = rawBodyBytes
            original.body?.let {
                if (rawBodyBytes.isEmpty()) it
                else rawBodyBytes.toRequestBody(it.contentType())
            }
        }

        val signatureHex = SecureTransportManager.computeRequestSignatureHex(
            macKey = session.macKey,
            method = original.method,
            originalUrl = originalUrl,
            timestamp = timestamp,
            nonce = nonce,
            rawBodyBytes = finalBodyBytes
        )

        val builder = original.newBuilder()
            .header("X-SmartClass-Session", session.sessionId)
            .header("X-SmartClass-Timestamp", timestamp)
            .header("X-SmartClass-Nonce", nonce)
            .header("X-SmartClass-Signature", signatureHex)
            .header("X-SmartClass-Encrypt-Response", "1")

        if (finalRequestBody != null && original.method !in setOf("GET", "HEAD")) {
            builder.method(original.method, finalRequestBody)
        }
        return builder.build()
    }

    private fun decryptIfEncrypted(response: Response, session: E2eeActiveSession): Response {
        if (response.header("X-SmartClass-Encrypted") != "1") {
            return response
        }
        val body = response.body ?: return response
        val rawStr = body.string()
        val mediaType = body.contentType() ?: "application/json; charset=utf-8".toMediaType()
        val wrapper = runCatching {
            json.decodeFromString(EncryptedPayloadWrapperDto.serializer(), rawStr)
        }.getOrNull() ?: return response.newBuilder()
            .body(rawStr.toResponseBody(mediaType))
            .build()

        val decryptedJson = SecureTransportManager.decryptResponseEnvelope(
            sessionId = session.sessionId,
            encKey = session.encKey,
            envelope = wrapper.encryptedPayload
        )
        return response.newBuilder()
            .body(decryptedJson.toResponseBody(mediaType))
            .build()
    }
}
