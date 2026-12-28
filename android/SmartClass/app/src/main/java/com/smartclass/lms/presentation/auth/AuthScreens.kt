package com.smartclass.lms.presentation.auth

import android.app.Activity
import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import com.smartclass.lms.R
import com.smartclass.lms.data.api.validateEmailError
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.fragment.app.FragmentActivity
import com.smartclass.lms.presentation.common.GoogleGIcon
import com.smartclass.lms.presentation.common.LanguagePickerButton
import com.smartclass.lms.presentation.common.LocalAppStrings
import com.smartclass.lms.presentation.common.ScholarisCard
import com.smartclass.lms.util.BiometricHelper

private enum class LoginMethod { EMAIL, PHONE }

private data class RbacRoleOption(
    val code: String?,
    val label: String,
    val description: String
)

private val LOGIN_ROLE_OPTIONS = listOf(
    RbacRoleOption("STUDENT", "Student", "Verifies your account holds the Student role."),
    RbacRoleOption("TEACHER", "Teacher", "Verifies your account holds the Teacher role."),
    RbacRoleOption("GUARDIAN", "Parent", "Verifies your account holds the Parent/Guardian role."),
    RbacRoleOption("ADMIN", "Admin", "Verifies your account holds the Admin role.")
)

private val REGISTER_ROLE_OPTIONS = listOf(
    RbacRoleOption("STUDENT", "Student", "Join classrooms by code, submit coursework, take exams & track grades."),
    RbacRoleOption("TEACHER", "Teacher", "Create classrooms, post materials & assignments, grade & mark attendance."),
    RbacRoleOption("GUARDIAN", "Parent / Guardian", "Monitor linked children's attendance, marks, assignments & teacher feedback."),
    RbacRoleOption("ADMIN", "Admin", "Create & administer an institution, classes, users & RBAC permissions.")
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LoginScreen(
    uiState: AuthUiState,
    onLogin: (String, String, String?, String?) -> Unit,
    onGetGoogleSignInIntent: () -> Intent? = { null },
    onGoogleSignInResult: (Activity?, Intent?, String?, String, String?) -> Unit = { _, _, _, _, _ -> },
    onSendPhoneOtp: (Activity, String) -> Unit = { _, _ -> },
    onVerifyPhoneOtp: (String, String?, String?, String, String?, String?) -> Unit = { _, _, _, _, _, _ -> },
    onResetPhoneOtp: () -> Unit = {},
    onCompleteFirebaseRegistration: (String, String?, String) -> Unit = { _, _, _ -> },
    onBiometricSuccess: () -> Unit,
    onContinueWithoutLogin: (String) -> Unit = {}, // TEMP TEST PREVIEW
    onToggleTheme: () -> Unit = {},
    currentLanguage: String = "en",
    onSelectLanguage: (String) -> Unit = {},
    onCancelAddAccount: () -> Unit = {},
    onNavigateRegister: () -> Unit,
    onNavigateForgot: () -> Unit
) {
    val s = LocalAppStrings.current
    val roleLabels = mapOf(
        "STUDENT" to s.roleStudent,
        "TEACHER" to s.roleTeacher,
        "GUARDIAN" to s.roleParent,
        "ADMIN" to s.roleAdmin
    )
    var loginMethod by remember { mutableStateOf(LoginMethod.EMAIL) }
    var selectedLoginRole by remember { mutableStateOf<String?>(null) }
    var pendingRole by remember { mutableStateOf("STUDENT") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var phoneNumber by remember { mutableStateOf("") }
    var otpCode by remember { mutableStateOf("") }
    var mfaCode by remember { mutableStateOf("") }
    var pendingDisplayName by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    val activity = LocalContext.current as? FragmentActivity
    val emailFormatError = remember(email) { if (email.isNotBlank()) validateEmailError(email) else null }

    val googleLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK || result.data != null) {
            val firstTimeRole = selectedLoginRole?.takeIf { it in listOf("STUDENT", "TEACHER", "GUARDIAN") } ?: "STUDENT"
            onGoogleSignInResult(activity, result.data, "smartclass-workspace", firstTimeRole, selectedLoginRole)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .systemBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        // Top Brand Bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    modifier = Modifier.size(40.dp),
                    shape = RoundedCornerShape(11.dp),
                    color = Color(0xFF1E293B)
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.ic_launcher_foreground),
                        contentDescription = "SmartClass",
                        modifier = Modifier.fillMaxSize().scale(1.32f)
                    )
                }
                Text(
                    text = buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Smart") }
                        withStyle(SpanStyle(fontWeight = FontWeight.Normal, color = MaterialTheme.colorScheme.primary)) {
                            append("Class")
                        }
                    },
                    style = MaterialTheme.typography.titleLarge
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                LanguagePickerButton(
                    currentLanguageCode = currentLanguage,
                    onSelectLanguage = onSelectLanguage
                )
                IconButton(
                    onClick = onToggleTheme,
                    colors = IconButtonDefaults.iconButtonColors(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLowest
                    )
                ) {
                    Icon(
                        Icons.Default.Contrast,
                        contentDescription = "Toggle theme",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        Spacer(Modifier.height(22.dp))

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 480.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            if (uiState.isAddingAccount) {
                ScholarisCard(
                    modifier = Modifier.fillMaxWidth(),
                    containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Adding account (${uiState.activeSession?.email ?: "current saved"})",
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = onCancelAddAccount) {
                            Text("Back")
                        }
                    }
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    s.welcomeBack,
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Text(
                    s.signInSubtitle,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            ScholarisCard(elevation = 2.dp) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                        SegmentedButton(
                            selected = loginMethod == LoginMethod.EMAIL,
                            onClick = { loginMethod = LoginMethod.EMAIL },
                            shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
                            icon = { Icon(Icons.Default.Email, null, Modifier.size(16.dp)) }
                        ) { Text(s.passwordTab, maxLines = 1) }
                        SegmentedButton(
                            selected = loginMethod == LoginMethod.PHONE,
                            onClick = { loginMethod = LoginMethod.PHONE },
                            shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                            icon = { Icon(Icons.Default.Phone, null, Modifier.size(16.dp)) }
                        ) { Text(s.phoneTab, maxLines = 1) }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            s.signInAs,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            LOGIN_ROLE_OPTIONS.chunked(2).forEach { rowOptions ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    rowOptions.forEach { option ->
                                        FilterChip(
                                            selected = selectedLoginRole == option.code,
                                            onClick = { selectedLoginRole = option.code },
                                            label = {
                                                Text(
                                                    roleLabels[option.code] ?: option.label,
                                                    maxLines = 1,
                                                    modifier = Modifier.fillMaxWidth(),
                                                    textAlign = androidx.compose.ui.text.style.TextAlign.Center
                                                )
                                            },
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                }
                            }
                        }
                        val activeRoleDesc = LOGIN_ROLE_OPTIONS.firstOrNull { it.code == selectedLoginRole }?.description.orEmpty()
                        Text(
                            activeRoleDesc.ifBlank { s.selectRolePrompt },
                            style = MaterialTheme.typography.bodySmall,
                            color = if (selectedLoginRole == null) MaterialTheme.colorScheme.error
                            else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    if (loginMethod == LoginMethod.EMAIL) {
                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it },
                            label = { Text(s.emailAddress) },
                            leadingIcon = { Icon(Icons.Default.MailOutline, contentDescription = null) },
                            isError = emailFormatError != null,
                            supportingText = emailFormatError?.let { msg -> { Text(msg) } },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Email,
                                imeAction = ImeAction.Next
                            ),
                            modifier = Modifier.fillMaxWidth()
                        )

                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it },
                            label = { Text(s.password) },
                            leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                            trailingIcon = {
                                IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                    Icon(
                                        if (passwordVisible) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                        contentDescription = "Toggle password visibility"
                                    )
                                }
                            },
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Password,
                                imeAction = ImeAction.Done
                            ),
                            modifier = Modifier.fillMaxWidth()
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            TextButton(
                                onClick = onNavigateForgot,
                                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                            ) {
                                Text(s.forgotPassword)
                            }
                        }
                    } else {
                        OutlinedTextField(
                            value = phoneNumber,
                            onValueChange = { phoneNumber = it },
                            label = { Text("Mobile number") },
                            placeholder = { Text("+919876543210") },
                            leadingIcon = { Icon(Icons.Default.Phone, contentDescription = null) },
                            singleLine = true,
                            enabled = uiState.phoneVerificationId == null,
                            shape = RoundedCornerShape(12.dp),
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Phone,
                                imeAction = ImeAction.Done
                            ),
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (uiState.phoneVerificationId != null) {
                            OutlinedTextField(
                                value = otpCode,
                                onValueChange = { otpCode = it },
                                label = { Text("Verification code") },
                                leadingIcon = { Icon(Icons.Default.Pin, contentDescription = null) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Number,
                                    imeAction = ImeAction.Done
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )
                            TextButton(
                                onClick = {
                                    otpCode = ""
                                    onResetPhoneOtp()
                                },
                                modifier = Modifier.align(Alignment.End)
                            ) {
                                Text("Change number")
                            }
                        }
                    }

                    if (uiState.mfaRequired) {
                        OutlinedTextField(
                            value = mfaCode,
                            onValueChange = { mfaCode = it },
                            label = { Text("6-digit authenticator code") },
                            leadingIcon = { Icon(Icons.Default.VerifiedUser, contentDescription = null) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    if (uiState.needsInstitutionRegistration) {
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Text("Complete your profile", style = MaterialTheme.typography.titleSmall)
                                OutlinedTextField(
                                    value = pendingDisplayName,
                                    onValueChange = { pendingDisplayName = it },
                                    label = { Text("Your full name") },
                                    singleLine = true,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Text(
                                    "Select your role",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    listOf(
                                        "STUDENT" to "Student",
                                        "TEACHER" to "Teacher",
                                        "GUARDIAN" to "Parent"
                                    ).forEach { (code, label) ->
                                        FilterChip(
                                            selected = pendingRole == code,
                                            onClick = { pendingRole = code },
                                            label = { Text(label) }
                                        )
                                    }
                                }
                                Button(
                                    onClick = {
                                        onCompleteFirebaseRegistration(
                                            "smartclass-workspace",
                                            pendingDisplayName.ifBlank { null },
                                            pendingRole
                                        )
                                    },
                                    enabled = !uiState.isLoading,
                                    shape = CircleShape,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                ) {
                                    Text("Continue")
                                }
                            }
                        }
                    }

                    if (uiState.error != null) {
                        Surface(
                            color = MaterialTheme.colorScheme.errorContainer,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                uiState.error,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }
                    if (uiState.infoMessage != null) {
                        Surface(
                            color = MaterialTheme.colorScheme.primaryContainer,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                uiState.infoMessage,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }

                    Button(
                        onClick = {
                            when (loginMethod) {
                                LoginMethod.EMAIL -> onLogin(email, password, mfaCode.ifBlank { null }, selectedLoginRole)
                                LoginMethod.PHONE -> {
                                    if (uiState.phoneVerificationId == null) {
                                        if (activity != null) onSendPhoneOtp(activity, phoneNumber)
                                    } else {
                                        val phoneRole = selectedLoginRole?.takeIf { it in listOf("STUDENT", "TEACHER", "GUARDIAN") } ?: pendingRole
                                        onVerifyPhoneOtp(
                                            otpCode,
                                            "smartclass-workspace",
                                            pendingDisplayName.ifBlank { null },
                                            phoneRole,
                                            mfaCode.ifBlank { null },
                                            selectedLoginRole
                                        )
                                    }
                                }
                            }
                        },
                        enabled = !uiState.isLoading && selectedLoginRole != null && (
                            loginMethod == LoginMethod.PHONE || emailFormatError == null
                        ),
                        shape = CircleShape,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                    ) {
                        if (uiState.isLoading) {
                            Text("Please wait...", fontWeight = FontWeight.Medium)
                        } else {
                            Text(
                                when {
                                    uiState.mfaRequired -> "Verify & ${s.signIn}"
                                    loginMethod == LoginMethod.PHONE && uiState.phoneVerificationId == null -> "Send verification code"
                                    loginMethod == LoginMethod.PHONE -> "Verify & ${s.signIn}"
                                    else -> s.signIn
                                },
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        HorizontalDivider(Modifier.weight(1f), color = MaterialTheme.colorScheme.outlineVariant)
                        Text("or", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        HorizontalDivider(Modifier.weight(1f), color = MaterialTheme.colorScheme.outlineVariant)
                    }

                    OutlinedButton(
                        onClick = {
                            val intent = onGetGoogleSignInIntent()
                            if (intent != null) {
                                googleLauncher.launch(intent)
                            }
                        },
                        enabled = !uiState.isLoading && selectedLoginRole != null,
                        shape = CircleShape,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        GoogleGIcon(modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(10.dp))
                        Text(s.continueWithGoogle, color = MaterialTheme.colorScheme.onSurface)
                    }

                    // TEMP TEST PREVIEW — debug-only quick role preview without login
                    if (com.smartclass.lms.BuildConfig.DEBUG) {
                        TextButton(
                            onClick = { selectedLoginRole?.let(onContinueWithoutLogin) },
                            enabled = !uiState.isLoading && selectedLoginRole != null,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                "Continue without login (Test)",
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    if (uiState.biometricEnabled && uiState.activeSession != null && activity != null && BiometricHelper.isAvailable(activity)) {
                        OutlinedButton(
                            onClick = {
                                BiometricHelper.authenticate(
                                    activity = activity,
                                    onSuccess = onBiometricSuccess,
                                    onError = {}
                                )
                            },
                            shape = CircleShape,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Fingerprint, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("Unlock with biometrics")
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                s.noAccountPrompt,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            TextButton(onClick = onNavigateRegister) {
                Text(s.createAccount, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RegisterScreen(
    uiState: AuthUiState,
    onSendRegistrationOtp: (email: String) -> Unit = {},
    onResetEmailOtp: () -> Unit = {},
    onRegister: (
        email: String,
        password: String,
        displayName: String,
        institutionSlug: String,
        role: String,
        emailOtp: String,
        institutionName: String?
    ) -> Unit,
    onToggleTheme: () -> Unit = {},
    onBack: () -> Unit
) {
    var selectedRole by remember { mutableStateOf<String?>(null) }
    var displayName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var emailOtp by remember { mutableStateOf("") }
    var institutionName by remember { mutableStateOf("") }
    var institutionSlug by remember { mutableStateOf("") }
    var showSchoolCodeField by remember { mutableStateOf(false) }
    val s = LocalAppStrings.current
    val regRoleLabels = mapOf(
        "STUDENT" to s.roleStudent,
        "TEACHER" to s.roleTeacher,
        "GUARDIAN" to s.roleParent,
        "ADMIN" to s.roleAdmin
    )

    val emailFormatError = remember(email) { if (email.isNotBlank()) validateEmailError(email) else null }
    val passwordError = remember(password) {
        if (password.isNotEmpty() && password.length < 10) "Password must be at least 10 characters" else null
    }
    val otpSentForCurrentEmail = uiState.emailOtpPurpose == "REGISTER" &&
        uiState.emailOtpSentTo == email.trim().lowercase() &&
        email.isNotBlank()
    val selectedRoleOption = REGISTER_ROLE_OPTIONS.firstOrNull { it.code == selectedRole }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.surface,
                    titleContentColor = MaterialTheme.colorScheme.onSurface
                ),
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                title = { Text(s.createAccount) },
                actions = {
                    IconButton(onClick = onToggleTheme) {
                        Icon(Icons.Default.Contrast, contentDescription = "Toggle theme")
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            Text(
                "Create your SmartClass account to join classes or create your own classroom.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.fillMaxWidth().widthIn(max = 520.dp)
            )

            ScholarisCard(
                elevation = 2.dp,
                modifier = Modifier.fillMaxWidth().widthIn(max = 520.dp)
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            s.selectYourRole,
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            REGISTER_ROLE_OPTIONS.take(2).forEach { opt ->
                                val code = opt.code ?: "STUDENT"
                                FilterChip(
                                    selected = selectedRole == code,
                                    onClick = { selectedRole = code },
                                    label = { Text(regRoleLabels[code] ?: opt.label, maxLines = 1) }
                                )
                            }
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            REGISTER_ROLE_OPTIONS.drop(2).forEach { opt ->
                                val code = opt.code ?: "STUDENT"
                                FilterChip(
                                    selected = selectedRole == code,
                                    onClick = { selectedRole = code },
                                    label = { Text(regRoleLabels[code] ?: opt.label, maxLines = 1) }
                                )
                            }
                        }
                        if (selectedRoleOption != null) {
                            Surface(
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    selectedRoleOption.description,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { displayName = it },
                        label = { Text(s.fullName) },
                        leadingIcon = { Icon(Icons.Default.Person, contentDescription = null) },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text(s.emailAddress) },
                        placeholder = { Text("name@gmail.com") },
                        leadingIcon = { Icon(Icons.Default.Email, contentDescription = null) },
                        isError = emailFormatError != null,
                        supportingText = emailFormatError?.let { msg -> { Text(msg) } },
                        enabled = !otpSentForCurrentEmail,
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password (10+ characters)") },
                        leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null) },
                        isError = passwordError != null,
                        supportingText = passwordError?.let { msg -> { Text(msg) } },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (otpSentForCurrentEmail) {
                        OutlinedTextField(
                            value = emailOtp,
                            onValueChange = { v -> if (v.length <= 6) emailOtp = v.filter { it.isDigit() } },
                            label = { Text("6-digit Email OTP") },
                            placeholder = { Text("Enter 6-digit code from inbox") },
                            leadingIcon = { Icon(Icons.Default.Pin, contentDescription = null) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            TextButton(onClick = { onSendRegistrationOtp(email) }) {
                                Text("Resend OTP")
                            }
                            TextButton(onClick = {
                                emailOtp = ""
                                onResetEmailOtp()
                            }) {
                                Text("Change email")
                            }
                        }
                    }

                    if (selectedRole == "ADMIN") {
                        OutlinedTextField(
                            value = institutionName,
                            onValueChange = { institutionName = it },
                            label = { Text("School / College name") },
                            placeholder = { Text("e.g. Springfield High School") },
                            leadingIcon = { Icon(Icons.Default.AccountBalance, contentDescription = null) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = institutionSlug,
                            onValueChange = { institutionSlug = it },
                            label = { Text("Institution code (optional)") },
                            placeholder = { Text("e.g. springfield-high") },
                            leadingIcon = { Icon(Icons.Default.Tag, contentDescription = null) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        TextButton(
                            onClick = { showSchoolCodeField = !showSchoolCodeField },
                            contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                        ) {
                            Text(
                                if (showSchoolCodeField) "Hide optional institution code"
                                else "Have an institution code? (Optional)"
                            )
                        }

                        if (showSchoolCodeField) {
                            OutlinedTextField(
                                value = institutionSlug,
                                onValueChange = { institutionSlug = it },
                                label = { Text("Institution code (optional)") },
                                leadingIcon = { Icon(Icons.Default.AccountBalance, contentDescription = null) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }

                    if (uiState.infoMessage != null) {
                        Surface(
                            color = MaterialTheme.colorScheme.primaryContainer,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                uiState.infoMessage,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }

                    if (uiState.error != null) {
                        Surface(
                            color = MaterialTheme.colorScheme.errorContainer,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                uiState.error,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }

                    Button(
                        onClick = {
                            if (!otpSentForCurrentEmail) {
                                onSendRegistrationOtp(email)
                            } else {
                                val chosenRole = selectedRole ?: return@Button
                                onRegister(
                                    email,
                                    password,
                                    displayName,
                                    institutionSlug.ifBlank { "smartclass-workspace" },
                                    chosenRole,
                                    emailOtp,
                                    institutionName.trim().takeIf { chosenRole == "ADMIN" && it.isNotEmpty() }
                                )
                            }
                        },
                        enabled = !uiState.isLoading &&
                            selectedRole != null &&
                            displayName.trim().length >= 2 &&
                            emailFormatError == null &&
                            email.isNotBlank() &&
                            password.length >= 10 &&
                            (selectedRole != "ADMIN" || institutionName.trim().length >= 2) &&
                            (!otpSentForCurrentEmail || emailOtp.length == 6),
                        shape = CircleShape,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                    ) {
                        if (uiState.isLoading) {
                            Text("Please wait...", fontWeight = FontWeight.Medium)
                        } else {
                            Text(
                                if (!otpSentForCurrentEmail) s.sendEmailOtp
                                else "Verify OTP & ${s.createAccount}",
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }
            }

            TextButton(onClick = onBack, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                Text("Already have an account? Sign in")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ForgotPasswordScreen(
    uiState: AuthUiState,
    onRequestReset: (String) -> Unit,
    onConfirmReset: (String, String) -> Unit,
    onToggleTheme: () -> Unit = {},
    onBack: () -> Unit
) {
    var email by remember { mutableStateOf("") }
    var token by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                title = { Text("Reset password") },
                actions = {
                    IconButton(onClick = onToggleTheme) {
                        Icon(Icons.Default.Contrast, contentDescription = "Toggle theme")
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            ScholarisCard(
                elevation = 2.dp,
                modifier = Modifier.fillMaxWidth().widthIn(max = 520.dp)
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        "Enter the email linked to your account and we'll send reset instructions.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    val forgotEmailErr = remember(email) { if (email.isNotBlank()) validateEmailError(email) else null }
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("Email address") },
                        leadingIcon = { Icon(Icons.Default.Email, contentDescription = null) },
                        isError = forgotEmailErr != null,
                        supportingText = forgotEmailErr?.let { msg -> { Text(msg) } },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = { onRequestReset(email) },
                        enabled = !uiState.isLoading,
                        shape = CircleShape,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Text("Send reset link")
                    }

                    if (!uiState.firebaseEnabled) {
                        HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                        OutlinedTextField(
                            value = token,
                            onValueChange = { token = it },
                            label = { Text("Verification code") },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = newPassword,
                            onValueChange = { newPassword = it },
                            label = { Text("New password (10+ characters)") },
                            visualTransformation = PasswordVisualTransformation(),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = { onConfirmReset(token, newPassword) },
                            enabled = !uiState.isLoading,
                            shape = CircleShape,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                        ) {
                            Text("Update password")
                        }
                    }

                    if (uiState.infoMessage != null) {
                        Text(uiState.infoMessage, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall)
                    }
                    if (uiState.error != null) {
                        Text(uiState.error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
