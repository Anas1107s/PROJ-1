package com.smartclass.lms.data.auth

import android.app.Activity
import android.content.Context
import android.content.Intent
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.tasks.Task
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.OAuthProvider
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import com.google.firebase.auth.userProfileChangeRequest
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.suspendCancellableCoroutine
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

sealed class PhoneVerificationResult {
    data class CodeSent(val verificationId: String) : PhoneVerificationResult()
    data class AutoVerified(val idToken: String) : PhoneVerificationResult()
}

/**
 * Safe Firebase Auth wrapper supporting Email/Password, Phone OTP, and Google Sign-In.
 * Activates automatically when google-services.json is present and degrades cleanly otherwise.
 */
@Singleton
open class FirebaseAuthClient @Inject constructor(
    @ApplicationContext private val context: Context
) {
    open fun isConfigured(): Boolean = runCatching {
        FirebaseApp.getApps(context).isNotEmpty()
    }.getOrDefault(false)

    private fun auth(): FirebaseAuth = FirebaseAuth.getInstance()

    private fun webClientId(): String? {
        val id = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
        return if (id != 0) context.getString(id).takeIf { it.isNotBlank() } else null
    }

    open fun createGoogleSignInIntent(): Intent {
        if (!isConfigured()) {
            throw IllegalStateException("Firebase is not configured yet. Add google-services.json first.")
        }
        val clientId = webClientId()
            ?: throw IllegalStateException(
                "Google Sign-In requires a Web Client ID (default_web_client_id) in google-services.json. Enable Google Sign-In in Firebase Console and re-download google-services.json."
            )
        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(clientId)
            .requestEmail()
            .build()
        return GoogleSignIn.getClient(context, gso).signInIntent
    }

    open suspend fun signInWithGoogleIntentResult(
        data: Intent?,
        fallbackActivity: Activity? = null
    ): String {
        val account = try {
            GoogleSignIn.getSignedInAccountFromIntent(data).awaitTask()
        } catch (e: com.google.android.gms.common.api.ApiException) {
            // If legacy GoogleSignIn hits DEVELOPER_ERROR (10) (e.g. OAuth edge cache / cross-project mismatch),
            // seamlessly authenticate directly through Firebase's official OAuthProvider("google.com") on quizora-2cc75.
            if (e.statusCode == 10 && fallbackActivity != null) {
                return signInWithGoogleWebProvider(fallbackActivity)
            }
            if (e.statusCode == 10) {
                throw IllegalStateException(
                    "Google Sign-In configuration error (10): Add this device's debug SHA-1 fingerprint to Firebase Console (quizora-2cc75), re-download google-services.json, and rebuild the app."
                )
            }
            throw IllegalStateException("Google Sign-In failed (code ${e.statusCode}): ${e.localizedMessage ?: "Unknown error"}")
        }
        val googleIdToken = account.idToken
            ?: throw IllegalStateException("Google Sign-In did not return an ID token")
        val credential = GoogleAuthProvider.getCredential(googleIdToken, null)
        val result = auth().signInWithCredential(credential).awaitTask()
        val user = result.user ?: throw IllegalStateException("Firebase Google sign-in returned no user")
        return user.getIdToken(false).awaitTask().token
            ?: throw IllegalStateException("Firebase ID token is empty")
    }

    open suspend fun signInWithGoogleWebProvider(activity: Activity): String {
        if (!isConfigured()) {
            throw IllegalStateException("Firebase is not configured yet. Add google-services.json first.")
        }
        val pending = auth().pendingAuthResult
        val authResult = if (pending != null) {
            pending.awaitTask()
        } else {
            val provider = OAuthProvider.newBuilder("google.com")
                .addCustomParameter("prompt", "select_account")
                .build()
            auth().startActivityForSignInWithProvider(activity, provider).awaitTask()
        }
        val user = authResult.user
            ?: throw IllegalStateException("Firebase Google sign-in returned no user")
        return user.getIdToken(false).awaitTask().token
            ?: throw IllegalStateException("Firebase ID token is empty")
    }

    open suspend fun signInWithEmailAndPassword(email: String, password: String): String {
        val result = auth().signInWithEmailAndPassword(email, password).awaitTask()
        val user = result.user ?: throw IllegalStateException("Firebase sign-in returned no user")
        val tokenResult = user.getIdToken(false).awaitTask()
        return tokenResult.token ?: throw IllegalStateException("Firebase ID token is empty")
    }

    open suspend fun registerWithEmailAndPassword(
        email: String,
        password: String,
        displayName: String
    ): String {
        val result = auth().createUserWithEmailAndPassword(email, password).awaitTask()
        val user = result.user ?: throw IllegalStateException("Firebase registration returned no user")
        runCatching {
            user.updateProfile(
                userProfileChangeRequest {
                    this.displayName = displayName
                }
            ).awaitTask()
        }
        val tokenResult = user.getIdToken(true).awaitTask()
        return tokenResult.token ?: throw IllegalStateException("Firebase ID token is empty")
    }

    open suspend fun startPhoneVerification(
        activity: Activity,
        phoneNumber: String
    ): PhoneVerificationResult {
        if (!isConfigured()) {
            throw IllegalStateException("Firebase is not configured yet. Add google-services.json first.")
        }
        val credentialOrCode = suspendCancellableCoroutine<Any> { cont ->
            val callbacks = object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                    if (cont.isActive) cont.resume(credential)
                }

                override fun onVerificationFailed(e: FirebaseException) {
                    if (cont.isActive) cont.resumeWithException(e)
                }

                override fun onCodeSent(
                    verificationId: String,
                    token: PhoneAuthProvider.ForceResendingToken
                ) {
                    if (cont.isActive) cont.resume(verificationId)
                }
            }

            val options = PhoneAuthOptions.newBuilder(auth())
                .setPhoneNumber(phoneNumber)
                .setTimeout(60L, TimeUnit.SECONDS)
                .setActivity(activity)
                .setCallbacks(callbacks)
                .build()
            PhoneAuthProvider.verifyPhoneNumber(options)
        }

        return when (credentialOrCode) {
            is String -> PhoneVerificationResult.CodeSent(credentialOrCode)
            is PhoneAuthCredential -> {
                val res = auth().signInWithCredential(credentialOrCode).awaitTask()
                val token = res.user?.getIdToken(false)?.awaitTask()?.token
                    ?: throw IllegalStateException("Firebase phone auto-verify returned no token")
                PhoneVerificationResult.AutoVerified(token)
            }
            else -> throw IllegalStateException("Unexpected phone verification state")
        }
    }

    open suspend fun verifyPhoneOtp(verificationId: String, smsCode: String): String {
        val credential = PhoneAuthProvider.getCredential(verificationId, smsCode)
        val result = auth().signInWithCredential(credential).awaitTask()
        val user = result.user ?: throw IllegalStateException("Firebase phone sign-in returned no user")
        return user.getIdToken(false).awaitTask().token
            ?: throw IllegalStateException("Firebase ID token is empty")
    }

    open suspend fun getCurrentIdToken(): String? {
        if (!isConfigured()) return null
        val user = auth().currentUser ?: return null
        return user.getIdToken(false).awaitTask().token
    }

    open suspend fun deleteCurrentUserSafely() {
        runCatching {
            auth().currentUser?.delete()?.awaitTask()
        }
    }

    open suspend fun sendPasswordResetEmail(email: String) {
        auth().sendPasswordResetEmail(email).awaitTask()
    }

    open fun signOut() {
        if (isConfigured()) {
            runCatching { auth().signOut() }
            webClientId()?.let { clientId ->
                runCatching {
                    val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                        .requestIdToken(clientId)
                        .build()
                    GoogleSignIn.getClient(context, gso).signOut()
                }
            }
        }
    }
}

private suspend fun <T> Task<T>.awaitTask(): T = suspendCancellableCoroutine { cont ->
    addOnCompleteListener { task ->
        if (task.isSuccessful) {
            @Suppress("UNCHECKED_CAST")
            cont.resume(task.result as T)
        } else {
            cont.resumeWithException(task.exception ?: IllegalStateException("Firebase task failed"))
        }
    }
}
