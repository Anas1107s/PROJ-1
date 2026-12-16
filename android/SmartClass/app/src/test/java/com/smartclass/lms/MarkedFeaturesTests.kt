package com.smartclass.lms

import com.google.common.truth.Truth.assertThat
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.auth.FirebaseAuthClient
import com.smartclass.lms.data.db.dao.CourseDao
import com.smartclass.lms.data.local.SecureTokenStore
import com.smartclass.lms.data.local.StoredAccountSession
import com.smartclass.lms.data.repository.AuthRepository
import com.smartclass.lms.data.repository.AuthResult
import com.smartclass.lms.data.repository.LmsRepository
import com.smartclass.lms.presentation.auth.AuthViewModel
import com.smartclass.lms.presentation.classdetail.ClassDetailViewModel
import com.smartclass.lms.presentation.classwork.AssignmentViewModel
import com.smartclass.lms.presentation.grading.GradingViewModel
import com.smartclass.lms.presentation.profile.ProfileSettingsViewModel
import com.smartclass.lms.data.local.AppPreferences
import com.smartclass.lms.data.local.UserUiPreferences
import com.smartclass.lms.data.security.SecureTransportManager
import com.smartclass.lms.util.FileDownloadHelper
import com.smartclass.lms.util.SecurityIntegrityChecker
import java.security.KeyPairGenerator
import java.security.spec.ECGenParameterSpec
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import com.smartclass.lms.util.SocketManager
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Before
import org.junit.Test
import retrofit2.Response

@OptIn(ExperimentalCoroutinesApi::class)
class MarkedFeaturesTests {

    private val testDispatcher = UnconfinedTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private val teacherSession = StoredAccountSession(
        userId = "t1",
        email = "teacher@demo.edu",
        displayName = "Prof. Elena",
        institutionId = "inst-1",
        roles = listOf("TEACHER"),
        accessToken = "jwt-access",
        refreshToken = "refresh-1",
        sessionId = "sess-1"
    )

    @Test
    fun `auth MFA challenge flow transitions AuthViewModel into MFA prompt then authenticated session`() = runTest {
        val api = mockk<SmartClassApi>()
        val tokenStore = mockk<SecureTokenStore>(relaxed = true)
        val courseDao = mockk<CourseDao>(relaxed = true)
        every { tokenStore.getActiveSession() } returns null andThen teacherSession
        every { tokenStore.isBiometricEnabled() } returns false

        coEvery { api.login(LoginRequest("teacher@demo.edu", "Password!123", null, "Android")) } returns
            AuthResponseDto(mfaRequired = true)
        coEvery { api.login(LoginRequest("teacher@demo.edu", "Password!123", "123456", "Android")) } returns
            AuthResponseDto(
                accessToken = "jwt-access",
                refreshToken = "refresh-1",
                sessionId = "sess-1",
                expiresIn = 900,
                user = AuthUserDto(
                    id = "t1",
                    email = "teacher@demo.edu",
                    displayName = "Prof. Elena",
                    institutionId = "inst-1",
                    roles = listOf("TEACHER")
                )
            )

        val repo = AuthRepository(api, tokenStore, courseDao)
        val vm = AuthViewModel(repo)

        vm.login("teacher@demo.edu", "Password!123", null)
        assertThat(vm.uiState.value.mfaRequired).isTrue()
        assertThat(vm.uiState.value.isLoggedIn).isFalse()

        vm.login("teacher@demo.edu", "Password!123", "123456")
        assertThat(vm.uiState.value.mfaRequired).isFalse()
        assertThat(vm.uiState.value.isLoggedIn).isTrue()
        verify { tokenStore.saveActiveSession(any()) }
    }

    @Test
    fun `login falls back to Firebase on 401 and registration verifies Email OTP token`() = runTest {
        val api = mockk<SmartClassApi>()
        val tokenStore = mockk<SecureTokenStore>(relaxed = true)
        val courseDao = mockk<CourseDao>(relaxed = true)
        val firebaseClient = mockk<FirebaseAuthClient>(relaxed = true)
        every { firebaseClient.isConfigured() } returns true
        val unauthorizedBody = okhttp3.ResponseBody.create(null, """{"statusCode":401,"message":"Invalid credentials"}""")
        coEvery {
            api.login(LoginRequest("student@demo.edu", "DemoPass!2026#Safe", null, "Android"))
        } throws retrofit2.HttpException(retrofit2.Response.error<AuthResponseDto>(401, unauthorizedBody))
        coEvery { firebaseClient.signInWithEmailAndPassword("student@demo.edu", "DemoPass!2026#Safe") } returns "fb-id-token-1"
        coEvery {
            api.firebaseAuth(FirebaseAuthRequest(idToken = "fb-id-token-1", mfaCode = null))
        } returns AuthResponseDto(
            accessToken = "jwt-fb",
            refreshToken = "refresh-fb",
            sessionId = "sess-fb",
            expiresIn = 900,
            user = AuthUserDto(
                id = "s1",
                email = "student@demo.edu",
                displayName = "Aarav",
                institutionId = "inst-1",
                roles = listOf("STUDENT")
            )
        )

        val repo = AuthRepository(api, tokenStore, courseDao, firebaseClient)
        val loginRes = repo.login("student@demo.edu", "DemoPass!2026#Safe")
        assertThat(loginRes).isInstanceOf(AuthResult.Success::class.java)
        coVerify { api.firebaseAuth(FirebaseAuthRequest(idToken = "fb-id-token-1", mfaCode = null)) }

        coEvery {
            api.verifyEmailOtp(VerifyEmailOtpRequest("newuser@gmail.com", "482910", "REGISTER"))
        } returns VerifyEmailOtpResponse(verified = true, email = "newuser@gmail.com", verificationToken = "verif-tok-1")
        coEvery {
            api.register(
                RegisterRequest(
                    email = "newuser@gmail.com",
                    password = "StrongPass!123",
                    displayName = "New User",
                    institutionSlug = "smartclass-workspace",
                    role = "STUDENT",
                    emailVerificationToken = "verif-tok-1",
                    emailOtp = null
                )
            )
        } returns AuthResponseDto(
            accessToken = "jwt-otp",
            refreshToken = "refresh-otp",
            sessionId = "sess-otp",
            expiresIn = 900,
            user = AuthUserDto(
                id = "s2",
                email = "newuser@gmail.com",
                displayName = "New User",
                institutionId = "inst-1",
                roles = listOf("STUDENT")
            )
        )

        val regRes = repo.register("newuser@gmail.com", "StrongPass!123", "New User", "smartclass-workspace", "STUDENT", "482910")
        assertThat(regRes).isInstanceOf(AuthResult.Success::class.java)
    }

    @Test
    fun `profile settings loads sessions and revokes selected session (Section 4_10 and 7_2)`() = runTest {
        val api = mockk<SmartClassApi>()
        val tokenStore = mockk<SecureTokenStore>(relaxed = true)
        val courseDao = mockk<CourseDao>(relaxed = true)
        val prefs = mockk<AppPreferences>(relaxed = true)
        every { prefs.uiPreferences } returns flowOf(UserUiPreferences())
        every { tokenStore.isBiometricEnabled() } returns true
        coEvery { api.listSessions() } returns listOf(
            SessionInfoDto(id = "sess-1", ipAddress = "10.0.0.2", expiresAt = "2026-12-10T00:00:00Z")
        ) andThen emptyList()
        coEvery { api.revokeSession("sess-1") } returns MessageResponseDto(message = "Session revoked")

        val authRepo = AuthRepository(api, tokenStore, courseDao)
        val vm = ProfileSettingsViewModel(authRepo, prefs)

        vm.loadSessions()
        assertThat(vm.sessions.value).hasSize(1)

        vm.revokeSession("sess-1")
        assertThat(vm.feedback.value).isEqualTo("Session revoked")
        assertThat(vm.sessions.value).isEmpty()
    }

    @Test
    fun `class detail handles stream edit, classwork reuse, and grading settings (Sections 4_2, 4_3, 4_8, 4_9)`() = runTest {
        val api = mockk<SmartClassApi>(relaxed = true)
        val lmsRepo = mockk<LmsRepository>(relaxed = true)
        val authRepo = mockk<AuthRepository>(relaxed = true)
        val socketManager = mockk<SocketManager>(relaxed = true)
        val fileDownloadHelper = mockk<FileDownloadHelper>(relaxed = true)
        every { socketManager.courseUpdates } returns MutableSharedFlow()
        coEvery { fileDownloadHelper.exportGradebookCsvAndShare("c1", "Physics") } returns Result.success("Exported Physics_grades.csv (14 bytes)")
        every { authRepo.getActiveSession() } returns teacherSession

        val sampleCourse = CourseDto(
            id = "c1",
            institutionId = "inst-1",
            ownerId = "t1",
            name = "Physics",
            classCode = "PHY101",
            myRole = "TEACHER"
        )
        coEvery { api.getClassDetail("c1") } returns sampleCourse
        coEvery { lmsRepo.refreshStream("c1", any()) } returns Result.success(emptyList())
        coEvery { api.listTopics("c1") } returns emptyList()
        coEvery { lmsRepo.refreshClasswork("c1", any(), any(), any(), any()) } returns Result.success(emptyList())
        coEvery { api.listMembers("c1") } returns MembersResponseDto()
        coEvery { api.getGradebook("c1") } returns GradebookDto("c1", "TOTAL_POINTS", "MARK_MISSING_NO_AUTO_ZERO")
        coEvery { api.listRubrics("c1") } returns emptyList()
        coEvery { api.listClassInvitations("c1") } returns emptyList()
        coEvery { api.updateAnnouncement("c1", "ann-1", any()) } returns AnnouncementDto(
            id = "ann-1", courseId = "c1", authorId = "t1", content = "Updated announcement"
        )
        coEvery { api.reusePost("c1", "a1") } returns AssignmentDto(
            id = "a2", courseId = "c1", type = "ASSIGNMENT", title = "Lab 1 Copy", status = "DRAFT"
        )
        coEvery { api.exportGradebookCsv("c1") } returns Response.success("Student,Grade\n".toResponseBody())

        val vm = ClassDetailViewModel(api, lmsRepo, authRepo, socketManager, fileDownloadHelper)
        vm.loadClass("c1")

        vm.editAnnouncement("ann-1", "Updated announcement")
        assertThat(vm.uiState.value.feedbackMessage).isEqualTo("Post updated")

        vm.reuseClassworkPost("a1")
        assertThat(vm.uiState.value.feedbackMessage).contains("Reused post as draft: Lab 1 Copy")

        vm.updateGradingSettings("WEIGHTED_CATEGORIES", "EXCLUDE_UNTIL_GRADED")
        coVerify { api.updateGradingSettings("c1", UpdateGradingSettingsRequest("WEIGHTED_CATEGORIES", "EXCLUDE_UNTIL_GRADED")) }

        vm.exportGradebookCsv()
        coVerify { fileDownloadHelper.exportGradebookCsvAndShare("c1", "Physics") }
        assertThat(vm.uiState.value.feedbackMessage).contains("Exported Physics_grades.csv")
    }

    @Test
    fun `assignment viewmodel loads and posts class comments and handles turn-in and unsubmit (Section 4_5)`() = runTest {
        val api = mockk<SmartClassApi>(relaxed = true)
        val lmsRepo = mockk<LmsRepository>(relaxed = true)
        every { lmsRepo.observeSubmissionDraft("a1") } returns flowOf(null)
        coEvery { api.getAssignment("c1", "a1") } returns AssignmentDto(
            id = "a1", courseId = "c1", type = "ASSIGNMENT", title = "Essay", allowUnsubmit = true
        )
        coEvery { api.getMySubmission("c1", "a1") } returns SubmissionDto(
            id = "sub-1", assignmentId = "a1", studentId = "s1", status = "ASSIGNED"
        )
        coEvery { api.listAssignmentComments("c1", "a1") } returns emptyList()
        coEvery { api.addAssignmentComment("c1", "a1", CreateCommentRequest("When is lab due?")) } returns CommentDto(
            id = "cmt-1", content = "When is lab due?", authorId = "s1", authorName = "Aarav"
        )
        coEvery { api.turnInSubmission("c1", "a1", any()) } returns SubmissionDto(
            id = "sub-1", assignmentId = "a1", studentId = "s1", status = "SUBMITTED"
        )
        coEvery { api.unsubmitSubmission("c1", "a1") } returns SubmissionDto(
            id = "sub-1", assignmentId = "a1", studentId = "s1", status = "REOPENED"
        )

        val fileDownloadHelper = mockk<FileDownloadHelper>(relaxed = true)
        val vm = AssignmentViewModel(api, lmsRepo, fileDownloadHelper)
        vm.loadAssignment("c1", "a1")
        vm.addClassComment("c1", "a1", "When is lab due?")
        assertThat(vm.uiState.value.classComments).hasSize(1)

        vm.turnIn("c1", "a1", "Final essay text", emptyList())
        assertThat(vm.uiState.value.submission?.status).isEqualTo("SUBMITTED")

        vm.unsubmit("c1", "a1")
        assertThat(vm.uiState.value.submission?.status).isEqualTo("REOPENED")
    }

    @Test
    fun `teacher grading viewmodel supports rubric score entry, attachment download, and return without grade (Section 4_6)`() = runTest {
        val api = mockk<SmartClassApi>(relaxed = true)
        val rubric = RubricDto(
            id = "r1",
            courseId = "c1",
            title = "Essay Rubric",
            criteria = listOf(RubricCriterionDto(id = "crit-1", title = "Clarity", maxPoints = 50.0))
        )
        val initialSub = SubmissionDto(id = "sub-1", assignmentId = "a1", studentId = "s1", status = "SUBMITTED")
        coEvery { api.getAssignment("c1", "a1") } returns AssignmentDto(
            id = "a1", courseId = "c1", type = "ASSIGNMENT", title = "Essay", rubric = rubric
        )
        coEvery { api.listSubmissions("c1", "a1", null) } returns listOf(initialSub)
        coEvery { api.listCommentBank("c1") } returns listOf(CommentBankEntryDto("cb-1", "Well structured argument"))
        coEvery { api.enterGrade("sub-1", any()) } returns GradeDto(id = "g1", submissionId = "sub-1", earnedPoints = 45.0)
        coEvery { api.getSubmissionById("sub-1") } returns initialSub.copy(status = "RETURNED")
        coEvery { api.returnSubmission("sub-1", ReturnSubmissionRequest(withoutGrade = true)) } returns initialSub.copy(status = "RETURNED")
        coEvery { api.downloadFile("file-1") } returns Response.success("pdf-bytes".toResponseBody())

        val fileDownloadHelper = mockk<FileDownloadHelper>(relaxed = true)
        coEvery { fileDownloadHelper.downloadAndOpenAttachment("file-1", "essay.pdf") } returns Result.success("Saved essay.pdf (9 bytes)")

        val vm = GradingViewModel(api, fileDownloadHelper)
        vm.loadSubmissions("c1", "a1")
        assertThat(vm.uiState.value.assignment?.rubric?.title).isEqualTo("Essay Rubric")
        assertThat(vm.uiState.value.commentBank).hasSize(1)

        vm.saveGrade("sub-1", 45.0, false, "Rubric score", listOf(RubricScoreInput("crit-1", score = 45.0)))
        coVerify {
            api.enterGrade(
                "sub-1",
                EnterGradeRequest(
                    earnedPoints = 45.0,
                    isExcused = false,
                    changeReason = "Rubric score",
                    rubricScores = listOf(RubricScoreInput("crit-1", score = 45.0))
                )
            )
        }

        vm.downloadAttachment("file-1", "essay.pdf")
        coVerify { fileDownloadHelper.downloadAndOpenAttachment("file-1", "essay.pdf") }
        assertThat(vm.uiState.value.feedbackMessage).contains("Saved essay.pdf")

        vm.returnWork("sub-1", withoutGrade = true)
        coVerify { api.returnSubmission("sub-1", ReturnSubmissionRequest(withoutGrade = true)) }
    }

    @Test
    fun `secure transport derives ECDH HKDF keys, encrypts AES-256-GCM envelopes, and detects tamper`() {
        val kpg = KeyPairGenerator.getInstance("EC").apply {
            initialize(ECGenParameterSpec("secp256r1"))
        }
        val clientPair = kpg.generateKeyPair()
        val serverPair = kpg.generateKeyPair()

        val clientAgree = KeyAgreement.getInstance("ECDH").apply {
            init(clientPair.private)
            doPhase(serverPair.public, true)
        }
        val serverAgree = KeyAgreement.getInstance("ECDH").apply {
            init(serverPair.private)
            doPhase(clientPair.public, true)
        }

        val salt = "0123456789abcdef0123456789abcdef".toByteArray(Charsets.UTF_8)
        val (clientEnc, clientMac) = SecureTransportManager.deriveSessionKeysHkdf(clientAgree.generateSecret(), salt)
        val (serverEnc, serverMac) = SecureTransportManager.deriveSessionKeysHkdf(serverAgree.generateSecret(), salt)

        assertThat(clientEnc).hasLength(32)
        assertThat(clientMac).hasLength(32)
        assertThat(clientEnc).isEqualTo(serverEnc)
        assertThat(clientMac).isEqualTo(serverMac)

        val sessionId = "sess-e2ee-1"
        val ts = "1796450000000"
        val nonce = "abcdef0123456789abcdef0123456789"
        val envelope = SecureTransportManager.encryptJsonPayload(
            sessionId = sessionId,
            encKey = clientEnc,
            timestamp = ts,
            nonce = nonce,
            plaintextJson = """{"email":"teacher@smartclass.edu"}"""
        )

        // Verify server-side decryption using derived serverEnc + matching AAD
        val dec = java.util.Base64.getDecoder()
        val ct = dec.decode(envelope.ciphertext)
        val tag = dec.decode(envelope.tag)
        val combined = ByteArray(ct.size + tag.size).also {
            System.arraycopy(ct, 0, it, 0, ct.size)
            System.arraycopy(tag, 0, it, ct.size, tag.size)
        }
        val decipher = Cipher.getInstance("AES/GCM/NoPadding")
        decipher.init(
            Cipher.DECRYPT_MODE,
            SecretKeySpec(serverEnc, "AES"),
            GCMParameterSpec(128, dec.decode(envelope.iv))
        )
        decipher.updateAAD("$sessionId:$ts:$nonce".toByteArray(Charsets.UTF_8))
        val plaintext = String(decipher.doFinal(combined), Charsets.UTF_8)
        assertThat(plaintext).isEqualTo("""{"email":"teacher@smartclass.edu"}""")

        // Verify HMAC signature detects request body tampering
        val sig1 = SecureTransportManager.computeRequestSignatureHex(
            serverMac, "POST", "/api/v1/auth/login", ts, nonce, plaintext.toByteArray()
        )
        val sigTampered = SecureTransportManager.computeRequestSignatureHex(
            serverMac, "POST", "/api/v1/auth/login", ts, nonce, """{"email":"attacker@evil.test"}""".toByteArray()
        )
        assertThat(sig1).isNotEqualTo(sigTampered)
    }

    @Test
    fun `safe external url guard permits https and blocks javascript, file, and intent injection`() {
        assertThat(SecurityIntegrityChecker.isSafeExternalUrl("https://meet.google.com/abc-defg-hij")).isTrue()
        assertThat(SecurityIntegrityChecker.isSafeExternalUrl("http://localhost:3000/docs")).isTrue()
        assertThat(SecurityIntegrityChecker.isSafeExternalUrl("javascript:alert(document.cookie)")).isFalse()
        assertThat(SecurityIntegrityChecker.isSafeExternalUrl("file:///data/data/com.smartclass.lms/shared_prefs")).isFalse()
        assertThat(SecurityIntegrityChecker.isSafeExternalUrl("intent://scan/#Intent;scheme=zxing;end")).isFalse()
        assertThat(SecurityIntegrityChecker.isSafeExternalUrl("data:text/html,<script>alert(1)</script>")).isFalse()
    }
}
