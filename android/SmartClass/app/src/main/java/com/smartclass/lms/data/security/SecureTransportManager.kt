package com.smartclass.lms.data.security

import com.smartclass.lms.BuildConfig
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.CertificatePinner
import okhttp3.ConnectionSpec
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.spec.ECGenParameterSpec
import java.security.spec.X509EncodedKeySpec
import java.util.Base64
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import javax.inject.Inject
import javax.inject.Singleton

@Serializable
data class SecurityHandshakeResponse(
    val keyId: String,
    val algorithm: String,
    val signatureAlgorithm: String = "HMAC-SHA256",
    val serverPublicKey: String,
    val ttlSeconds: Long = 3600,
    val serverTimestamp: Long = 0,
    val supportsEncryptedEnvelope: Boolean = true
)

@Serializable
data class NegotiateSessionKeyRequest(
    val clientPublicKey: String,
    val deviceNonce: String,
    val keyId: String? = null
)

@Serializable
data class NegotiateSessionKeyResponse(
    val sessionId: String,
    val keyId: String,
    val algorithm: String,
    val expiresAt: Long
)

@Serializable
data class EncryptedEnvelopeDto(
    val iv: String,
    val tag: String,
    val ciphertext: String,
    val keyId: String? = null,
    val sessionId: String? = null
)

@Serializable
data class EncryptedPayloadWrapperDto(
    val encryptedPayload: EncryptedEnvelopeDto
)

data class E2eeActiveSession(
    val sessionId: String,
    val keyId: String,
    val encKey: ByteArray,
    val macKey: ByteArray,
    val expiresAtMs: Long
)

/**
 * Application-layer End-to-End Transport Security for SmartClass:
 * - Ephemeral ECDH (secp256r1 / P-256) key agreement per session
 * - RFC 5869 HKDF-SHA256 deriving distinct AES-256 encryption & HMAC-SHA256 signing keys
 * - Authenticated AES-256-GCM payload encryption with request timestamp + nonce AAD
 * - Anti-replay HMAC-SHA256 request signing on every REST call
 */
@Singleton
class SecureTransportManager @Inject constructor() {

    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val secureRandom = SecureRandom()

    @Volatile
    private var activeSession: E2eeActiveSession? = null

    private val handshakeClient: OkHttpClient by lazy {
        buildHardenedBaseClientBuilder().build()
    }

    fun getOrEstablishSession(): E2eeActiveSession? {
        val current = activeSession
        val now = System.currentTimeMillis()
        if (current != null && current.expiresAtMs - 60_000L > now) {
            return current
        }

        synchronized(this) {
            val rechecked = activeSession
            if (rechecked != null && rechecked.expiresAtMs - 60_000L > System.currentTimeMillis()) {
                return rechecked
            }

            val handshakeReq = Request.Builder()
                .url("${BuildConfig.API_BASE_URL}security/handshake")
                .get()
                .build()

            val handshakeResp = runCatching { handshakeClient.newCall(handshakeReq).execute() }.getOrNull()
                ?: return null
            if (!handshakeResp.isSuccessful) {
                handshakeResp.close()
                return null
            }

            val handshakeBody = handshakeResp.body?.string().orEmpty()
            handshakeResp.close()
            val handshake = runCatching {
                json.decodeFromString(SecurityHandshakeResponse.serializer(), handshakeBody)
            }.getOrNull() ?: return null

            val keyPairGen = KeyPairGenerator.getInstance("EC")
            keyPairGen.initialize(ECGenParameterSpec("secp256r1"), secureRandom)
            val clientPair = keyPairGen.generateKeyPair()
            val clientPubBase64 = Base64.getEncoder().encodeToString(clientPair.public.encoded)
            val deviceNonce = generateRandomHex(16)

            val negotiateBody = json.encodeToString(
                NegotiateSessionKeyRequest.serializer(),
                NegotiateSessionKeyRequest(
                    clientPublicKey = clientPubBase64,
                    deviceNonce = deviceNonce,
                    keyId = handshake.keyId
                )
            )
            val negotiateReq = Request.Builder()
                .url("${BuildConfig.API_BASE_URL}security/session-key")
                .post(negotiateBody.toRequestBody("application/json".toMediaType()))
                .build()

            val negotiateResp = runCatching { handshakeClient.newCall(negotiateReq).execute() }.getOrNull()
                ?: return null
            if (!negotiateResp.isSuccessful) {
                negotiateResp.close()
                return null
            }

            val negotiateRaw = negotiateResp.body?.string().orEmpty()
            negotiateResp.close()
            val sessionMeta = runCatching {
                json.decodeFromString(NegotiateSessionKeyResponse.serializer(), negotiateRaw)
            }.getOrNull() ?: return null

            val serverPubBytes = Base64.getDecoder().decode(handshake.serverPublicKey)
            val serverPublicKey = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(serverPubBytes))
            val agreement = KeyAgreement.getInstance("ECDH")
            agreement.init(clientPair.private)
            agreement.doPhase(serverPublicKey, true)
            val sharedSecret = agreement.generateSecret()

            val (encKey, macKey) = deriveSessionKeysHkdf(
                sharedSecret = sharedSecret,
                salt = deviceNonce.toByteArray(Charsets.UTF_8)
            )

            val established = E2eeActiveSession(
                sessionId = sessionMeta.sessionId,
                keyId = sessionMeta.keyId,
                encKey = encKey,
                macKey = macKey,
                expiresAtMs = sessionMeta.expiresAt
            )
            activeSession = established
            return established
        }
    }

    fun invalidateSession() {
        synchronized(this) {
            activeSession = null
        }
    }

    fun generateRandomHex(numBytes: Int = 16): String {
        val bytes = ByteArray(numBytes)
        secureRandom.nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    fun buildHardenedBaseClientBuilder(): OkHttpClient.Builder {
        val specs = if (BuildConfig.DEBUG) {
            listOf(ConnectionSpec.RESTRICTED_TLS, ConnectionSpec.CLEARTEXT)
        } else {
            listOf(ConnectionSpec.RESTRICTED_TLS)
        }
        val builder = OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(45, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .connectionSpecs(specs)

        val pinHost = BuildConfig.CERT_PIN_HOST.trim()
        val pinRaw = BuildConfig.CERT_PIN_SHA256.trim()
        if (pinHost.isNotEmpty() && pinRaw.isNotEmpty()) {
            val pinnerBuilder = CertificatePinner.Builder()
            pinRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }.forEach { pin ->
                val formatted = if (pin.startsWith("sha256/") || pin.startsWith("sha1/")) pin else "sha256/$pin"
                pinnerBuilder.add(pinHost, formatted)
            }
            builder.certificatePinner(pinnerBuilder.build())
        }
        return builder
    }

    companion object {
        private val HKDF_INFO = "SmartClass-E2EE-v1".toByteArray(Charsets.UTF_8)
        private const val GCM_TAG_BITS = 128
        private const val GCM_TAG_BYTES = 16

        fun deriveSessionKeysHkdf(sharedSecret: ByteArray, salt: ByteArray): Pair<ByteArray, ByteArray> {
            // RFC 5869 Extract
            val prkMac = Mac.getInstance("HmacSHA256")
            prkMac.init(SecretKeySpec(salt, "HmacSHA256"))
            val prk = prkMac.doFinal(sharedSecret)

            // RFC 5869 Expand -> 64 bytes (2 HMAC-SHA256 blocks)
            val expandMac = Mac.getInstance("HmacSHA256")
            val prkKey = SecretKeySpec(prk, "HmacSHA256")

            expandMac.init(prkKey)
            expandMac.update(HKDF_INFO)
            expandMac.update(0x01.toByte())
            val t1 = expandMac.doFinal() // First 32 bytes -> AES-256 encryption key

            expandMac.init(prkKey)
            expandMac.update(t1)
            expandMac.update(HKDF_INFO)
            expandMac.update(0x02.toByte())
            val t2 = expandMac.doFinal() // Second 32 bytes -> HMAC-SHA256 request integrity key

            return t1 to t2
        }

        fun encryptJsonPayload(
            sessionId: String,
            encKey: ByteArray,
            timestamp: String,
            nonce: String,
            plaintextJson: String,
            random: SecureRandom = SecureRandom()
        ): EncryptedEnvelopeDto {
            val iv = ByteArray(12).also { random.nextBytes(it) }
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.ENCRYPT_MODE,
                SecretKeySpec(encKey, "AES"),
                GCMParameterSpec(GCM_TAG_BITS, iv)
            )
            val aad = "$sessionId:$timestamp:$nonce".toByteArray(Charsets.UTF_8)
            cipher.updateAAD(aad)

            val output = cipher.doFinal(plaintextJson.toByteArray(Charsets.UTF_8))
            val ciphertext = output.copyOfRange(0, output.size - GCM_TAG_BYTES)
            val tag = output.copyOfRange(output.size - GCM_TAG_BYTES, output.size)

            val b64 = Base64.getEncoder()
            return EncryptedEnvelopeDto(
                iv = b64.encodeToString(iv),
                tag = b64.encodeToString(tag),
                ciphertext = b64.encodeToString(ciphertext)
            )
        }

        fun decryptResponseEnvelope(
            sessionId: String,
            encKey: ByteArray,
            envelope: EncryptedEnvelopeDto
        ): String {
            val dec = Base64.getDecoder()
            val iv = dec.decode(envelope.iv)
            val tag = dec.decode(envelope.tag)
            val ciphertext = dec.decode(envelope.ciphertext)
            val combined = ByteArray(ciphertext.size + tag.size)
            System.arraycopy(ciphertext, 0, combined, 0, ciphertext.size)
            System.arraycopy(tag, 0, combined, ciphertext.size, tag.size)

            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                SecretKeySpec(encKey, "AES"),
                GCMParameterSpec(GCM_TAG_BITS, iv)
            )
            cipher.updateAAD("$sessionId:resp".toByteArray(Charsets.UTF_8))
            return String(cipher.doFinal(combined), Charsets.UTF_8)
        }

        fun computeRequestSignatureHex(
            macKey: ByteArray,
            method: String,
            originalUrl: String,
            timestamp: String,
            nonce: String,
            rawBodyBytes: ByteArray
        ): String {
            val sha256Hex = MessageDigest.getInstance("SHA-256")
                .digest(rawBodyBytes)
                .joinToString("") { "%02x".format(it) }
            val canonical = "${method.uppercase()}\n$originalUrl\n$timestamp\n$nonce\n$sha256Hex"
            val mac = Mac.getInstance("HmacSHA256")
            mac.init(SecretKeySpec(macKey, "HmacSHA256"))
            return mac.doFinal(canonical.toByteArray(Charsets.UTF_8))
                .joinToString("") { "%02x".format(it) }
        }
    }
}
