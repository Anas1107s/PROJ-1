package com.smartclass.lms.data.repository

import android.app.Activity
import android.content.Intent
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.auth.FirebaseAuthClient
import com.smartclass.lms.data.auth.PhoneVerificationResult
import com.smartclass.lms.data.db.dao.CourseDao
import com.smartclass.lms.data.local.SecureTokenStore
import com.smartclass.lms.data.local.StoredAccountSession
import javax.inject.Inject
import javax.inject.Singleton

sealed class AuthResult {
    data class Success(val session: StoredAccountSession) : AuthResult()
    object MfaRequired : AuthResult()
    data class PendingApproval(val message: String) : AuthResult()
    data class Error(val message: String, val needsRegistration: Boolean = false) : AuthResult()
}

@Singleton
class AuthRepository private constructor(
    private val api: SmartClassApi,
    private val tokenStore: SecureTokenStore,
    private val courseDao: CourseDao,
    private val firebaseAuthClient: FirebaseAuthClient?,
    @Suppress("UNUSED_PARAMETER") unused: Unit
) {
    @Inject
    constructor(
        api: SmartClassApi,
        tokenStore: SecureTokenStore,
        courseDao: CourseDao,
        firebaseAuthClient: FirebaseAuthClient
    ) : this(api, tokenStore, courseDao, firebaseAuthClient, Unit)

    constructor(
        api: SmartClassApi,
        tokenStore: SecureTokenStore,
        courseDao: CourseDao
    ) : this(api, tokenStore, courseDao, null, Unit)

    fun isFirebaseAuthEnabled(): Boolean = firebaseAuthClient?.isConfigured() == true
    fun getActiveSession(): StoredAccountSession? = tokenStore.getActiveSession()
    fun getSavedAccounts(): List<StoredAccountSession> = tokenStore.getSavedAccounts()
    fun isBiometricEnabled(): Boolean = tokenStore.isBiometricEnabled()
    fun setBiometricEnabled(enabled: Boolean) = tokenStore.setBiometricEnabled(enabled)

    fun switchAccount(userId: String): Boolean = tokenStore.switchAccount(userId)

    suspend fun login(
        email: String,
        password: String,
        mfaCode: String? = null,
        expectedRole: String? = null
    ): AuthResult {
        val cleanEmail = email.trim().lowercase()
        val cleanRole = expectedRole?.trim()?.takeIf { it.isNotEmpty() }
        return try {
            val resp = try {
                api.login(LoginRequest(email = cleanEmail, password = password, mfaCode = mfaCode, expectedRole = cleanRole))
            } catch (primaryErr: retrofit2.HttpException) {
                if (primaryErr.code() == 401 && isFirebaseAuthEnabled()) {
                    val idToken = firebaseAuthClient!!.signInWithEmailAndPassword(cleanEmail, password)
                    api.firebaseAuth(FirebaseAuthRequest(idToken = idToken, expectedRole = cleanRole, mfaCode = mfaCode))
                } else {
                    throw primaryErr
                }
            }
            handleAuthResponse(resp)
        } catch (e: retrofit2.HttpException) {
            toHttpAuthError(e)
        } catch (e: Exception) {
            AuthResult.Error(e.localizedMessage ?: "Network error")
        }
    }

    suspend fun sendEmailOtp(email: String, purpose: String = "REGISTER"): Result<SendEmailOtpResponse> = runCatching {
        api.sendEmailOtp(SendEmailOtpRequest(email = email.trim().lowercase(), purpose = purpose))
    }

    suspend fun loginWithEmailOtp(email: String, otp: String, mfaCode: String? = null): AuthResult {
        return try {
            val resp = api.loginWithEmailOtp(
                EmailOtpLoginRequest(
                    email = email.trim().lowercase(),
                    otp = otp.trim(),
                    mfaCode = mfaCode
                )
            )
            handleAuthResponse(resp)
        } catch (e: retrofit2.HttpException) {
            toHttpAuthError(e)
        } catch (e: Exception) {
            AuthResult.Error(e.toReadableMessage("Email OTP sign-in failed"))
        }
    }

    fun createGoogleSignInIntent(): Result<Intent> = runCatching {
        val client = firebaseAuthClient
            ?: throw IllegalStateException("Firebase client unavailable")
        client.createGoogleSignInIntent()
    }

    suspend fun loginWithGoogleResult(
        activity: Activity? = null,
        data: Intent?,
        institutionSlug: String? = null,
        role: String = "STUDENT",
        expectedRole: String? = null
    ): AuthResult {
        return try {
            val client = firebaseAuthClient
                ?: return AuthResult.Error("Firebase client unavailable")
            val idToken = client.signInWithGoogleIntentResult(data, fallbackActivity = activity)
            exchangeFirebaseIdToken(
                idToken = idToken,
                institutionSlug = institutionSlug?.trim()?.takeIf { it.isNotEmpty() } ?: "smartclass-workspace",
                role = role,
                expectedRole = expectedRole
            )
        } catch (e: Exception) {
            AuthResult.Error(e.localizedMessage ?: "Google sign-in failed")
        }
    }

    suspend fun startPhoneOtp(activity: Activity, phoneNumber: String): Result<PhoneVerificationResult> =
        runCatching {
            val client = firebaseAuthClient
                ?: throw IllegalStateException("Firebase client unavailable")
            client.startPhoneVerification(activity, phoneNumber.trim())
        }

    suspend fun verifyPhoneOtpAndLogin(
        verificationId: String,
        smsCode: String,
        institutionSlug: String? = null,
        displayName: String? = null,
        role: String = "STUDENT",
        mfaCode: String? = null,
        expectedRole: String? = null
    ): AuthResult {
        return try {
            val client = firebaseAuthClient
                ?: return AuthResult.Error("Firebase client unavailable")
            val idToken = client.verifyPhoneOtp(verificationId, smsCode.trim())
            exchangeFirebaseIdToken(
                idToken = idToken,
                institutionSlug = institutionSlug?.trim()?.takeIf { it.isNotEmpty() },
                displayName = displayName?.trim()?.takeIf { it.isNotEmpty() },
                role = role,
                expectedRole = expectedRole,
                mfaCode = mfaCode
            )
        } catch (e: Exception) {
            AuthResult.Error(e.localizedMessage ?: "OTP verification failed")
        }
    }

    suspend fun exchangeFirebaseIdToken(
        idToken: String,
        institutionSlug: String? = null,
        displayName: String? = null,
        role: String = "STUDENT",
        mfaCode: String? = null,
        expectedRole: String? = null
    ): AuthResult {
        return try {
            val resp = api.firebaseAuth(
                FirebaseAuthRequest(
                    idToken = idToken,
                    institutionSlug = institutionSlug,
                    displayName = displayName,
                    role = if (institutionSlug != null) role else null,
                    expectedRole = expectedRole?.trim()?.takeIf { it.isNotEmpty() },
                    mfaCode = mfaCode
                )
            )
            handleAuthResponse(resp)
        } catch (e: retrofit2.HttpException) {
            toHttpAuthError(e)
        } catch (e: Exception) {
            AuthResult.Error(e.localizedMessage ?: "Network error")
        }
    }

    suspend fun completePendingFirebaseRegistration(
        institutionSlug: String,
        displayName: String? = null,
        role: String = "STUDENT"
    ): AuthResult {
        return try {
            val idToken = firebaseAuthClient?.getCurrentIdToken()
                ?: return AuthResult.Error("Please sign in with Google or Phone again.")
            exchangeFirebaseIdToken(
                idToken = idToken,
                institutionSlug = institutionSlug.trim(),
                displayName = displayName?.trim()?.takeIf { it.isNotEmpty() },
                role = role
            )
        } catch (e: Exception) {
            AuthResult.Error(e.localizedMessage ?: "Registration failed")
        }
    }

    private fun handleAuthResponse(resp: AuthResponseDto): AuthResult {
        if (resp.mfaRequired == true) {
            return AuthResult.MfaRequired
        }
        if (resp.pendingApproval == true) {
            return AuthResult.PendingApproval(
                resp.message ?: "Registration submitted and awaiting administrator approval."
            )
        }
        val session = persistAuthResponse(resp)
            ?: return AuthResult.Error("Invalid authentication response")
        return AuthResult.Success(session)
    }

    private fun toHttpAuthError(e: retrofit2.HttpException): AuthResult.Error {
        val msg = parseHttpError(e)
        val needsReg = e.code() == 401 && msg.contains("institution code", ignoreCase = true)
        return AuthResult.Error(msg, needsRegistration = needsReg)
    }

    suspend fun register(
        email: String,
        password: String,
        displayName: String,
        institutionSlug: String = "smartclass-workspace",
        role: String = "STUDENT",
        emailOtp: String? = null,
        institutionName: String? = null
    ): AuthResult {
        val resolvedSlug = institutionSlug.trim().ifBlank { "smartclass-workspace" }
        val cleanEmail = email.trim().lowercase()
        return try {
            val verificationToken = if (!emailOtp.isNullOrBlank()) {
                api.verifyEmailOtp(
                    VerifyEmailOtpRequest(
                        email = cleanEmail,
                        otp = emailOtp.trim(),
                        purpose = "REGISTER"
                    )
                ).verificationToken
            } else null

            val resp = when (role.trim().uppercase()) {
                "ADMIN" -> {
                    val instName = institutionName?.trim().orEmpty()
                    if (instName.length < 2) {
                        return AuthResult.Error("Enter your school or college name (at least 2 characters)")
                    }
                    val customSlug = institutionSlug.trim().takeIf {
                        it.isNotEmpty() && !it.equals("smartclass-workspace", ignoreCase = true)
                    }
                    api.bootstrapInstitution(
                        BootstrapInstitutionRequest(
                            institutionName = instName,
                            institutionSlug = customSlug,
                            adminEmail = cleanEmail,
                            adminPassword = password,
                            adminDisplayName = displayName.trim(),
                            emailVerificationToken = verificationToken,
                            emailOtp = if (verificationToken == null) emailOtp?.trim() else null
                        )
                    )
                }
                else -> {
                    api.register(
                        RegisterRequest(
                            email = cleanEmail,
                            password = password,
                            displayName = displayName.trim(),
                            institutionSlug = resolvedSlug,
                            role = role,
                            emailVerificationToken = verificationToken,
                            emailOtp = if (verificationToken == null) emailOtp?.trim() else null
                        )
                    )
                }
            }
            handleAuthResponse(resp)
        } catch (e: retrofit2.HttpException) {
            AuthResult.Error(parseHttpError(e))
        } catch (e: Exception) {
            AuthResult.Error(e.localizedMessage ?: "Network error")
        }
    }

    suspend fun forgotPassword(email: String): Result<MessageResponseDto> = runCatching {
        if (isFirebaseAuthEnabled()) {
            firebaseAuthClient!!.sendPasswordResetEmail(email.trim())
            MessageResponseDto(message = "Password reset link sent to ${email.trim()} via Firebase.")
        } else {
            api.forgotPassword(ForgotPasswordRequest(email.trim()))
        }
    }

    suspend fun resetPassword(token: String, newPassword: String): Result<MessageResponseDto> = runCatching {
        api.resetPassword(ResetPasswordRequest(token.trim(), newPassword))
    }

    suspend fun changePassword(current: String, next: String): Result<MessageResponseDto> = runCatching {
        api.changePassword(ChangePasswordRequest(current, next))
    }

    suspend fun setupMfa(): Result<MfaSetupDto> = runCatching { api.setupMfa() }
    suspend fun verifyMfa(code: String): Result<Map<String, Boolean>> = runCatching { api.verifyMfa(VerifyMfaRequest(code)) }
    suspend fun listSessions(): Result<List<SessionInfoDto>> = runCatching { api.listSessions() }
    suspend fun revokeSession(sessionId: String): Result<MessageResponseDto> = runCatching { api.revokeSession(sessionId) }

    suspend fun getProfile(): Result<UserProfileDto> = runCatching { api.getMe() }
    suspend fun updateProfile(displayName: String?, phone: String?): Result<UserProfileDto> = runCatching {
        api.updateMe(
            UpdateProfileRequest(
                displayName = displayName?.trim()?.ifBlank { null },
                phone = phone?.trim()?.ifBlank { null }
            )
        )
    }

    suspend fun logout() {
        runCatching { api.logout() }
        firebaseAuthClient?.signOut()
        tokenStore.clearActiveSession()
        courseDao.clearAll()
    }

    private fun persistAuthResponse(resp: AuthResponseDto): StoredAccountSession? {
        val access = resp.accessToken ?: return null
        val refresh = resp.refreshToken ?: return null
        val user = resp.user ?: return null
        val session = StoredAccountSession(
            userId = user.id,
            email = user.email,
            displayName = user.displayName,
            institutionId = user.institutionId,
            roles = user.roles,
            accessToken = access,
            refreshToken = refresh,
            sessionId = resp.sessionId.orEmpty()
        )
        tokenStore.saveActiveSession(session)
        return session
    }

    private fun parseHttpError(e: retrofit2.HttpException): String {
        val raw = runCatching { e.response()?.errorBody()?.string() }.getOrNull()
        if (!raw.isNullOrBlank()) {
            runCatching {
                val obj = org.json.JSONObject(raw)
                if (obj.has("message")) {
                    val v = obj.get("message")
                    val text = when (v) {
                        is org.json.JSONArray -> (0 until v.length())
                            .mapNotNull { v.optString(it).takeIf { s -> s.isNotBlank() } }
                            .joinToString("; ")
                        is String -> v
                        else -> v?.toString().orEmpty()
                    }
                    if (text.isNotBlank()) return text
                }
            }
        }
        return "Request failed (${e.code()})"
    }
}
