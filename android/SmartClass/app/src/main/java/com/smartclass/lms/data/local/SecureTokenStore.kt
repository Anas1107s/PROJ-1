package com.smartclass.lms.data.local

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import javax.inject.Inject
import javax.inject.Singleton

@Serializable
data class StoredAccountSession(
    val userId: String,
    val email: String,
    val displayName: String,
    val institutionId: String,
    val roles: List<String>,
    val accessToken: String,
    val refreshToken: String,
    val sessionId: String
)

/**
 * Android Keystore-backed EncryptedSharedPreferences for sensitive auth tokens and sessions.
 * Never writes tokens to plaintext SharedPreferences or logs.
 */
@Singleton
class SecureTokenStore @Inject constructor(
    @ApplicationContext context: Context
) {
    private val json = Json { ignoreUnknownKeys = true }

    private val prefs: SharedPreferences by lazy {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "smartclass_secure_tokens",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    fun saveActiveSession(session: StoredAccountSession) {
        prefs.edit()
            .putString(KEY_ACCESS_TOKEN, session.accessToken)
            .putString(KEY_REFRESH_TOKEN, session.refreshToken)
            .putString(KEY_USER_ID, session.userId)
            .putString(KEY_EMAIL, session.email)
            .putString(KEY_DISPLAY_NAME, session.displayName)
            .putString(KEY_INSTITUTION_ID, session.institutionId)
            .putString(KEY_SESSION_ID, session.sessionId)
            .putString(KEY_ROLES, json.encodeToString(session.roles))
            .apply()

        val accounts = getSavedAccounts().toMutableList()
        accounts.removeAll { it.userId == session.userId }
        accounts.add(0, session)
        prefs.edit().putString(KEY_SAVED_ACCOUNTS, json.encodeToString(accounts)).apply()
    }

    fun getAccessToken(): String? = prefs.getString(KEY_ACCESS_TOKEN, null)
    fun getRefreshToken(): String? = prefs.getString(KEY_REFRESH_TOKEN, null)
    fun getUserId(): String? = prefs.getString(KEY_USER_ID, null)
    fun getEmail(): String? = prefs.getString(KEY_EMAIL, null)
    fun getDisplayName(): String? = prefs.getString(KEY_DISPLAY_NAME, null)
    fun getInstitutionId(): String? = prefs.getString(KEY_INSTITUTION_ID, null)
    fun getSessionId(): String? = prefs.getString(KEY_SESSION_ID, null)

    fun getRoles(): List<String> {
        val raw = prefs.getString(KEY_ROLES, null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<String>>(raw) }.getOrDefault(emptyList())
    }

    fun getActiveSession(): StoredAccountSession? {
        val token = getAccessToken() ?: return null
        val refresh = getRefreshToken() ?: return null
        val uid = getUserId() ?: return null
        return StoredAccountSession(
            userId = uid,
            email = getEmail().orEmpty(),
            displayName = getDisplayName().orEmpty(),
            institutionId = getInstitutionId().orEmpty(),
            roles = getRoles(),
            accessToken = token,
            refreshToken = refresh,
            sessionId = getSessionId().orEmpty()
        )
    }

    fun getSavedAccounts(): List<StoredAccountSession> {
        val raw = prefs.getString(KEY_SAVED_ACCOUNTS, null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<StoredAccountSession>>(raw) }.getOrDefault(emptyList())
    }

    fun switchAccount(userId: String): Boolean {
        val target = getSavedAccounts().find { it.userId == userId } ?: return false
        saveActiveSession(target)
        return true
    }

    fun setBiometricEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_BIOMETRIC_ENABLED, enabled).apply()
    }

    fun isBiometricEnabled(): Boolean = prefs.getBoolean(KEY_BIOMETRIC_ENABLED, false)

    fun clearActiveSession() {
        val currentId = getUserId()
        prefs.edit()
            .remove(KEY_ACCESS_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_USER_ID)
            .remove(KEY_EMAIL)
            .remove(KEY_DISPLAY_NAME)
            .remove(KEY_INSTITUTION_ID)
            .remove(KEY_SESSION_ID)
            .remove(KEY_ROLES)
            .apply()

        if (currentId != null) {
            val remaining = getSavedAccounts().filterNot { it.userId == currentId }
            prefs.edit().putString(KEY_SAVED_ACCOUNTS, json.encodeToString(remaining)).apply()
        }
    }

    companion object {
        private const val KEY_ACCESS_TOKEN = "access_token"
        private const val KEY_REFRESH_TOKEN = "refresh_token"
        private const val KEY_USER_ID = "user_id"
        private const val KEY_EMAIL = "email"
        private const val KEY_DISPLAY_NAME = "display_name"
        private const val KEY_INSTITUTION_ID = "institution_id"
        private const val KEY_SESSION_ID = "session_id"
        private const val KEY_ROLES = "roles"
        private const val KEY_BIOMETRIC_ENABLED = "biometric_enabled"
        private const val KEY_SAVED_ACCOUNTS = "saved_accounts"
    }
}
