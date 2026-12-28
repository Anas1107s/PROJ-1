package com.smartclass.lms.presentation.auth

import android.app.Activity
import android.content.Intent
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.api.validateEmailError
import com.smartclass.lms.data.auth.PhoneVerificationResult
import com.smartclass.lms.data.local.StoredAccountSession
import com.smartclass.lms.data.repository.AuthRepository
import com.smartclass.lms.data.repository.AuthResult
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

data class AuthUiState(
    val isLoading: Boolean = false,
    val isLoggedIn: Boolean = false,
    val isAddingAccount: Boolean = false,
    val mfaRequired: Boolean = false,
    val firebaseEnabled: Boolean = false,
    val phoneVerificationId: String? = null,
    val emailOtpSentTo: String? = null,
    val emailOtpPurpose: String? = null,
    val needsInstitutionRegistration: Boolean = false,
    val error: String? = null,
    val infoMessage: String? = null,
    val activeSession: StoredAccountSession? = null,
    val biometricEnabled: Boolean = false
)

@HiltViewModel
class AuthViewModel @Inject constructor(
    private val authRepository: AuthRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(
        AuthUiState(
            isLoggedIn = authRepository.getActiveSession() != null,
            firebaseEnabled = authRepository.isFirebaseAuthEnabled(),
            activeSession = authRepository.getActiveSession(),
            biometricEnabled = authRepository.isBiometricEnabled()
        )
    )
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    private fun applyAuthResult(res: AuthResult) {
        when (res) {
            is AuthResult.Success -> _uiState.value = _uiState.value.copy(
                isLoading = false,
                isLoggedIn = true,
                isAddingAccount = false,
                mfaRequired = false,
                phoneVerificationId = null,
                emailOtpSentTo = null,
                emailOtpPurpose = null,
                needsInstitutionRegistration = false,
                activeSession = res.session
            )
            AuthResult.MfaRequired -> _uiState.value = _uiState.value.copy(
                isLoading = false,
                mfaRequired = true,
                infoMessage = "Enter your 6-digit authenticator code"
            )
            is AuthResult.PendingApproval -> _uiState.value = _uiState.value.copy(
                isLoading = false,
                emailOtpSentTo = null,
                emailOtpPurpose = null,
                infoMessage = res.message
            )
            is AuthResult.Error -> _uiState.value = _uiState.value.copy(
                isLoading = false,
                needsInstitutionRegistration = res.needsRegistration,
                error = res.message
            )
        }
    }

    fun login(email: String, password: String, mfaCode: String? = null, expectedRole: String? = null) {
        val emailErr = validateEmailError(email)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(error = emailErr)
            return
        }
        if (password.isBlank()) {
            _uiState.value = _uiState.value.copy(error = "Password is required")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            applyAuthResult(authRepository.login(email, password, mfaCode, expectedRole))
        }
    }

    fun sendEmailOtp(email: String, purpose: String = "REGISTER") {
        val emailErr = validateEmailError(email)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(error = emailErr)
            return
        }
        val clean = email.trim().lowercase()
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null, infoMessage = null)
            authRepository.sendEmailOtp(clean, purpose)
                .onSuccess { resp ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        emailOtpSentTo = clean,
                        emailOtpPurpose = purpose,
                        infoMessage = resp.message
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = it.toReadableMessage("Failed to send email verification code")
                    )
                }
        }
    }

    fun loginWithEmailOtp(email: String, otp: String, mfaCode: String? = null) {
        val emailErr = validateEmailError(email)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(error = emailErr)
            return
        }
        val cleanOtp = otp.trim()
        if (!cleanOtp.matches(Regex("^\\d{6}$"))) {
            _uiState.value = _uiState.value.copy(error = "Enter the 6-digit email verification code")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            applyAuthResult(authRepository.loginWithEmailOtp(email, cleanOtp, mfaCode))
        }
    }

    fun resetEmailOtp() {
        _uiState.value = _uiState.value.copy(
            emailOtpSentTo = null,
            emailOtpPurpose = null,
            error = null,
            infoMessage = null
        )
    }

    fun getGoogleSignInIntent(): Intent? {
        val res = authRepository.createGoogleSignInIntent()
        return res.getOrElse {
            _uiState.value = _uiState.value.copy(error = it.localizedMessage ?: "Google Sign-In unavailable")
            null
        }
    }

    fun handleGoogleSignInResult(
        activity: Activity? = null,
        data: Intent?,
        institutionSlug: String? = null,
        role: String = "STUDENT",
        expectedRole: String? = null
    ) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null, infoMessage = null)
            applyAuthResult(authRepository.loginWithGoogleResult(activity, data, institutionSlug, role, expectedRole))
        }
    }

    fun sendPhoneOtp(activity: Activity, phoneNumber: String) {
        val cleaned = phoneNumber.trim()
        if (!cleaned.startsWith("+") || cleaned.length < 8) {
            _uiState.value = _uiState.value.copy(
                error = "Enter phone number with country code (e.g. +919876543210)"
            )
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null, infoMessage = null)
            authRepository.startPhoneOtp(activity, cleaned)
                .onSuccess { result ->
                    when (result) {
                        is PhoneVerificationResult.CodeSent -> _uiState.value = _uiState.value.copy(
                            isLoading = false,
                            phoneVerificationId = result.verificationId,
                            infoMessage = "OTP sent to $cleaned"
                        )
                        is PhoneVerificationResult.AutoVerified -> {
                            applyAuthResult(
                                authRepository.exchangeFirebaseIdToken(
                                    idToken = result.idToken,
                                    institutionSlug = "smartclass-workspace"
                                )
                            )
                        }
                    }
                }
                .onFailure { err ->
                    val raw = err.localizedMessage.orEmpty()
                    val friendly = if (raw.contains("BILLING_NOT_ENABLED", ignoreCase = true)) {
                        "Firebase Phone SMS requires Blaze billing or a Firebase Console test phone number. Use Email & Password sign-in or add a test number in Firebase."
                    } else {
                        raw.ifBlank { "Failed to send OTP" }
                    }
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = friendly
                    )
                }
        }
    }

    fun verifyPhoneOtp(
        smsCode: String,
        institutionSlug: String? = null,
        displayName: String? = null,
        role: String = "STUDENT",
        mfaCode: String? = null,
        expectedRole: String? = null
    ) {
        val vid = _uiState.value.phoneVerificationId
        if (vid.isNullOrBlank() || smsCode.trim().length < 6) {
            _uiState.value = _uiState.value.copy(error = "Enter the 6-digit OTP code")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            applyAuthResult(
                authRepository.verifyPhoneOtpAndLogin(
                    verificationId = vid,
                    smsCode = smsCode,
                    institutionSlug = institutionSlug,
                    displayName = displayName,
                    role = role,
                    mfaCode = mfaCode,
                    expectedRole = expectedRole
                )
            )
        }
    }

    fun completeFirebaseRegistration(
        institutionSlug: String,
        displayName: String? = null,
        role: String = "STUDENT"
    ) {
        val resolvedSlug = institutionSlug.trim().ifBlank { "smartclass-workspace" }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            applyAuthResult(authRepository.completePendingFirebaseRegistration(resolvedSlug, displayName, role))
        }
    }

    fun resetPhoneOtp() {
        _uiState.value = _uiState.value.copy(phoneVerificationId = null, error = null, infoMessage = null)
    }

    fun register(
        email: String,
        password: String,
        displayName: String,
        institutionSlug: String = "smartclass-workspace",
        role: String = "STUDENT",
        emailOtp: String? = null,
        institutionName: String? = null
    ) {
        val cleanName = displayName.trim()
        if (cleanName.length < 2) {
            _uiState.value = _uiState.value.copy(error = "Full name must be at least 2 characters")
            return
        }
        val emailErr = validateEmailError(email)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(error = emailErr)
            return
        }
        if (password.length < 10) {
            _uiState.value = _uiState.value.copy(error = "Password must be at least 10 characters")
            return
        }
        val normalizedRole = role.trim().uppercase()
        if (normalizedRole == "ADMIN" && institutionName?.trim().orEmpty().length < 2) {
            _uiState.value = _uiState.value.copy(error = "Enter your school or college name (at least 2 characters)")
            return
        }
        val cleanOtp = emailOtp?.trim().orEmpty()
        if (!cleanOtp.matches(Regex("^\\d{6}$"))) {
            _uiState.value = _uiState.value.copy(error = "Enter the 6-digit Email OTP code sent to your inbox")
            return
        }
        val resolvedSlug = institutionSlug.trim().ifBlank { "smartclass-workspace" }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            when (
                val res = authRepository.register(
                    email = email,
                    password = password,
                    displayName = cleanName,
                    institutionSlug = resolvedSlug,
                    role = normalizedRole,
                    emailOtp = cleanOtp,
                    institutionName = institutionName
                )
            ) {
                is AuthResult.Success -> _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    isLoggedIn = true,
                    emailOtpSentTo = null,
                    emailOtpPurpose = null,
                    activeSession = res.session
                )
                is AuthResult.PendingApproval -> _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    emailOtpSentTo = null,
                    emailOtpPurpose = null,
                    infoMessage = res.message
                )
                is AuthResult.Error -> _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    error = res.message
                )
                AuthResult.MfaRequired -> Unit
            }
        }
    }

    fun forgotPassword(email: String) {
        val emailErr = validateEmailError(email)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(error = emailErr)
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null, infoMessage = null)
            authRepository.forgotPassword(email)
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        infoMessage = it.message ?: "Reset instructions generated."
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = it.localizedMessage ?: "Failed to request reset"
                    )
                }
        }
    }

    fun resetPassword(token: String, newPassword: String) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            authRepository.resetPassword(token, newPassword)
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        infoMessage = it.message ?: "Password reset complete"
                    )
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = it.localizedMessage ?: "Reset failed"
                    )
                }
        }
    }

    fun onBiometricUnlocked() {
        val session = authRepository.getActiveSession()
        if (session != null) {
            _uiState.value = _uiState.value.copy(isLoggedIn = true, activeSession = session)
        }
    }

    fun switchAccount(userId: String) {
        if (authRepository.switchAccount(userId)) {
            _uiState.value = _uiState.value.copy(
                isLoggedIn = true,
                isAddingAccount = false,
                activeSession = authRepository.getActiveSession()
            )
        }
    }

    fun beginAddAccount() {
        _uiState.value = _uiState.value.copy(
            isAddingAccount = true,
            error = null,
            infoMessage = "Sign in to add another account"
        )
    }

    fun cancelAddAccount() {
        _uiState.value = _uiState.value.copy(
            isAddingAccount = false,
            error = null,
            infoMessage = null
        )
    }

    // TEMP TEST PREVIEW — in-memory role preview session (never persisted or sent to backend)
    fun continueWithoutLogin(role: String) {
        val preview = com.smartclass.lms.presentation.home.PreviewDemoData.buildSession(role)
        _uiState.value = _uiState.value.copy(
            isLoading = false,
            isLoggedIn = true,
            isAddingAccount = false,
            activeSession = preview,
            error = null,
            infoMessage = null
        )
    }

    fun logout() {
        viewModelScope.launch {
            val current = _uiState.value.activeSession
            if (!com.smartclass.lms.presentation.home.PreviewDemoData.isPreviewSession(current)) {
                authRepository.logout()
            }
            _uiState.value = AuthUiState(
                isLoggedIn = false,
                firebaseEnabled = authRepository.isFirebaseAuthEnabled(),
                activeSession = null
            )
        }
    }

    fun clearError() {
        _uiState.value = _uiState.value.copy(error = null, infoMessage = null)
    }
}
