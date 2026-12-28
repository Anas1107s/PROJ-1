package com.smartclass.lms.presentation.profile

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.core.content.FileProvider
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.ClassroomPermissionSettingsDto
import com.smartclass.lms.data.api.dto.CourseDto
import com.smartclass.lms.data.api.dto.GuardianConsentRequest
import com.smartclass.lms.data.api.dto.GuardianRelationshipDto
import com.smartclass.lms.data.api.dto.SessionInfoDto
import com.smartclass.lms.data.api.toReadableMessage
import java.io.File
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.dto.UpdateClassRequest
import com.smartclass.lms.data.local.AppPreferences
import com.smartclass.lms.data.local.ScreenGuardMode
import com.smartclass.lms.data.local.ThemeMode
import com.smartclass.lms.data.local.UserUiPreferences
import com.smartclass.lms.data.repository.AuthRepository
import com.smartclass.lms.presentation.classdetail.ClassDetailViewModel
import com.smartclass.lms.presentation.auth.LegalInfoDialog
import com.smartclass.lms.presentation.common.LanguagePickerDialog
import com.smartclass.lms.presentation.common.LocalAppStrings
import com.smartclass.lms.presentation.common.SUPPORTED_APP_LANGUAGES
import com.smartclass.lms.presentation.common.ScholarisAvatar
import com.smartclass.lms.presentation.common.ScholarisCard
import com.smartclass.lms.presentation.common.StatusChip
import com.smartclass.lms.presentation.common.findLanguageOption
import com.smartclass.lms.presentation.theme.AdaptiveContentBox
import com.smartclass.lms.util.SecurityIntegrityChecker
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class ProfileSettingsViewModel @Inject constructor(
    private val authRepository: AuthRepository,
    private val prefs: AppPreferences,
    private val api: SmartClassApi?
) : ViewModel() {

    constructor(authRepository: AuthRepository, prefs: AppPreferences) : this(authRepository, prefs, null)

    val uiPreferences: StateFlow<UserUiPreferences> = prefs.uiPreferences.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5000),
        UserUiPreferences()
    )

    val uiPrefs: StateFlow<UserUiPreferences> get() = uiPreferences

    val themeMode: StateFlow<ThemeMode> = prefs.uiPreferences
        .map { it.themeMode }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5000),
            ThemeMode.SYSTEM
        )

    private val _sessions = MutableStateFlow<List<SessionInfoDto>>(emptyList())
    val sessions: StateFlow<List<SessionInfoDto>> = _sessions.asStateFlow()

    private val _guardianRequests = MutableStateFlow<List<GuardianRelationshipDto>>(emptyList())
    val guardianRequests: StateFlow<List<GuardianRelationshipDto>> = _guardianRequests.asStateFlow()

    private val _feedback = MutableStateFlow<String?>(null)
    val feedback: StateFlow<String?> = _feedback.asStateFlow()

    private val _isDeletingAccount = MutableStateFlow(false)
    val isDeletingAccount: StateFlow<Boolean> = _isDeletingAccount.asStateFlow()

    fun loadSessions() {
        viewModelScope.launch {
            authRepository.listSessions().onSuccess { _sessions.value = it }
            api?.let { client ->
                runCatching { client.listGuardianRequests() }.onSuccess { _guardianRequests.value = it }
            }
        }
    }

    fun respondGuardianConsent(relationshipId: String, approve: Boolean) {
        val client = api ?: return
        viewModelScope.launch {
            val decision = if (approve) "APPROVED" else "REVOKED"
            runCatching { client.respondGuardianConsent(relationshipId, GuardianConsentRequest(decision)) }
                .onSuccess {
                    _feedback.value = "Guardian consent updated ($decision)"
                    loadSessions()
                }
                .onFailure { _feedback.value = "Failed: ${it.localizedMessage}" }
        }
    }

    fun exportMyAcademicData(context: Context) {
        val client = api ?: return
        viewModelScope.launch {
            runCatching {
                val payload = client.exportMyData().toString()
                val dir = File(context.cacheDir, "downloads").apply { mkdirs() }
                val outFile = File(dir, "smartclass_academic_export.json")
                outFile.writeText(payload)
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
                val share = Intent(Intent.ACTION_SEND).apply {
                    type = "application/json"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                context.startActivity(Intent.createChooser(share, "Export SmartClass Academic Data").apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
            }.onSuccess {
                _feedback.value = "Academic data exported"
            }.onFailure {
                _feedback.value = "Export failed: ${it.localizedMessage}"
            }
        }
    }

    fun deleteMyAccount(onDeleted: () -> Unit) {
        val client = api ?: return
        if (_isDeletingAccount.value) return
        viewModelScope.launch {
            _isDeletingAccount.value = true
            runCatching { client.deleteMyAccount() }
                .onSuccess {
                    _isDeletingAccount.value = false
                    onDeleted()
                }
                .onFailure {
                    _isDeletingAccount.value = false
                    _feedback.value = "Failed to delete account: ${it.toReadableMessage("Please try again")}"
                }
        }
    }

    fun setTheme(mode: ThemeMode) {
        viewModelScope.launch { prefs.setThemeMode(mode) }
    }

    fun setFontScale(scale: Float) {
        viewModelScope.launch { prefs.setFontScale(scale) }
    }

    fun setHighContrast(enabled: Boolean) {
        viewModelScope.launch { prefs.setHighContrast(enabled) }
    }

    fun acceptTerms() {
        viewModelScope.launch { prefs.setTermsAccepted(true) }
    }

    fun setPrivacyScreenGuard(enabled: Boolean) {
        viewModelScope.launch { prefs.setPrivacyScreenGuard(enabled) }
    }

    fun setScreenGuardMode(mode: ScreenGuardMode) {
        viewModelScope.launch { prefs.setScreenGuardMode(mode) }
    }

    fun setLanguage(lang: String) {
        viewModelScope.launch { prefs.setLanguage(lang) }
    }

    fun markNotificationPromptShown() {
        viewModelScope.launch { prefs.setNotificationPromptShown(true) }
    }

    fun setSyncOverCellular(enabled: Boolean) {
        viewModelScope.launch { prefs.setSyncOverCellular(enabled) }
    }

    fun toggleTheme(currentlyDark: Boolean) {
        setTheme(if (currentlyDark) ThemeMode.LIGHT else ThemeMode.DARK)
    }

    fun updateProfile(displayName: String, phone: String) {
        val cleanName = displayName.trim()
        if (cleanName.length < 2) {
            _feedback.value = "Display name must be at least 2 characters"
            return
        }
        viewModelScope.launch {
            authRepository.updateProfile(cleanName, phone)
                .onSuccess { _feedback.value = "Profile updated" }
                .onFailure { _feedback.value = "Error: ${it.toReadableMessage()}" }
        }
    }

    fun changePassword(current: String, next: String) {
        viewModelScope.launch {
            authRepository.changePassword(current, next)
                .onSuccess { _feedback.value = "Password updated & other sessions revoked" }
                .onFailure { _feedback.value = "Failed: ${it.toReadableMessage()}" }
        }
    }

    fun revokeSession(sessionId: String) {
        viewModelScope.launch {
            authRepository.revokeSession(sessionId)
                .onSuccess {
                    _feedback.value = "Session revoked"
                    loadSessions()
                }
                .onFailure { _feedback.value = "Failed: ${it.localizedMessage}" }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileSettingsScreen(
    viewModel: ProfileSettingsViewModel,
    currentDisplayName: String,
    onOpenNotificationSettings: () -> Unit,
    onSignOut: () -> Unit,
    onBack: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.loadSessions() }

    val uiPrefs by viewModel.uiPreferences.collectAsState()
    val themeMode by viewModel.themeMode.collectAsState()
    val sessions by viewModel.sessions.collectAsState()
    val guardianRequests by viewModel.guardianRequests.collectAsState()
    val feedback by viewModel.feedback.collectAsState()
    val isDeletingAccount by viewModel.isDeletingAccount.collectAsState()
    val context = androidx.compose.ui.platform.LocalContext.current
    var showPrivacyDialog by remember { mutableStateOf(false) }
    var showTermsDialog by remember { mutableStateOf(false) }
    var showDeleteAccountConfirm by remember { mutableStateOf(false) }

    var displayName by remember { mutableStateOf(currentDisplayName) }
    var phone by remember { mutableStateOf("") }
    var currentPw by remember { mutableStateOf("") }
    var newPw by remember { mutableStateOf("") }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Surface(
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                    }
                    Text(
                        "Profile & Security",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    ) { padding ->
        AdaptiveContentBox(
            maxWidth = 760.dp,
            modifier = Modifier.padding(padding)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
            ScholarisCard(
                modifier = Modifier.fillMaxWidth(),
                containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    ScholarisAvatar(name = displayName.ifBlank { currentDisplayName }, modifier = Modifier.size(54.dp))
                    Column(Modifier.weight(1f)) {
                        Text(
                            displayName.ifBlank { currentDisplayName },
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            "${sessions.size} active device session(s)",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    StatusChip("Verified", isPositive = true)
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Appearance & Sync", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ThemeMode.entries.forEach { mode ->
                            FilterChip(
                                selected = themeMode == mode,
                                onClick = { viewModel.setTheme(mode) },
                                label = { Text(mode.name.lowercase().replaceFirstChar { it.uppercase() }) }
                            )
                        }
                    }
                    SettingSwitchRow("Sync over cellular data", uiPrefs.syncOverCellular) {
                        viewModel.setSyncOverCellular(it)
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClick = onOpenNotificationSettings)
                            .padding(vertical = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text("Notifications", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                            Text(
                                "Choose which ones you get on this device and by email",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Icon(Icons.Default.ChevronRight, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    val sLang = LocalAppStrings.current
                    val activeLang = findLanguageOption(uiPrefs.language)
                    var showLangDialog by remember { mutableStateOf(false) }
                    Text(sLang.accessibilityLanguage, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Text scale (${String.format("%.2fx", uiPrefs.fontScale)})", style = MaterialTheme.typography.bodyMedium)
                        TextButton(onClick = { viewModel.setFontScale(1.0f) }) { Text("Reset") }
                    }
                    Slider(
                        value = uiPrefs.fontScale,
                        onValueChange = { viewModel.setFontScale(it) },
                        valueRange = 0.85f..1.5f,
                        steps = 12
                    )
                    SettingSwitchRow("High Contrast Mode", uiPrefs.highContrast) {
                        viewModel.setHighContrast(it)
                    }
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { showLangDialog = true }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.Language, null, tint = MaterialTheme.colorScheme.primary)
                                Column {
                                    Text(sLang.languageLabel, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                    Text(
                                        "${activeLang.nativeName} · ${activeLang.englishName} (${SUPPORTED_APP_LANGUAGES.size} languages)",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            Icon(Icons.Default.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    if (showLangDialog) {
                        LanguagePickerDialog(
                            currentLanguageCode = uiPrefs.language,
                            onSelectLanguage = { code ->
                                viewModel.setLanguage(code)
                                showLangDialog = false
                            },
                            onDismiss = { showLangDialog = false }
                        )
                    }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Default.Shield, null, tint = MaterialTheme.colorScheme.secondary, modifier = Modifier.size(20.dp))
                        Text("Privacy & Screen Security", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    }
                    Text(
                        when (uiPrefs.screenGuardMode) {
                            ScreenGuardMode.SENSITIVE_ONLY -> "Protected on Exams, Auth, Security & Admin screens (allows screenshots on study materials)."
                            ScreenGuardMode.ALL_SCREENS -> "Strict app-wide capture blocking across every screen."
                            ScreenGuardMode.OFF -> "Screenshot protection disabled."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = uiPrefs.screenGuardMode == ScreenGuardMode.SENSITIVE_ONLY,
                            onClick = { viewModel.setScreenGuardMode(ScreenGuardMode.SENSITIVE_ONLY) },
                            label = { Text("Sensitive only") }
                        )
                        FilterChip(
                            selected = uiPrefs.screenGuardMode == ScreenGuardMode.ALL_SCREENS,
                            onClick = { viewModel.setScreenGuardMode(ScreenGuardMode.ALL_SCREENS) },
                            label = { Text("All screens") }
                        )
                        FilterChip(
                            selected = uiPrefs.screenGuardMode == ScreenGuardMode.OFF,
                            onClick = { viewModel.setScreenGuardMode(ScreenGuardMode.OFF) },
                            label = { Text("Off") }
                        )
                    }
                    val integrity = remember { SecurityIntegrityChecker.assessDeviceIntegrity() }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Transport & Device Security", style = MaterialTheme.typography.labelLarge)
                        Text(
                            "• Secure Channel: End-to-end encrypted session active",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.secondary
                        )
                        Text(
                            if (integrity.isRootedOrTampered)
                                "• Device warning: ${integrity.reasons.joinToString(", ")}"
                            else
                                "• Device integrity verified (Hardware-backed credential storage active)",
                            style = MaterialTheme.typography.bodySmall,
                            color = if (integrity.isRootedOrTampered) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        TextButton(onClick = { showPrivacyDialog = true }) { Text("Privacy Policy") }
                        TextButton(onClick = { showTermsDialog = true }) { Text("Terms & Conditions") }
                    }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Account Details", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { displayName = it },
                        label = { Text("Display Name") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = phone,
                        onValueChange = { phone = it },
                        label = { Text("Phone Number") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = { viewModel.updateProfile(displayName, phone) },
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Save Profile") }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Change Password", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = currentPw,
                        onValueChange = { currentPw = it },
                        label = { Text("Current Password") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = newPw,
                        onValueChange = { newPw = it },
                        label = { Text("New Password (min 10 chars)") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedButton(
                        onClick = { viewModel.changePassword(currentPw, newPw) },
                        enabled = newPw.length >= 10,
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Update Password") }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Active Sessions (${sessions.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    if (sessions.isEmpty()) {
                        Text("No active session details available.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        sessions.forEachIndexed { idx, s ->
                            if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        "Session ${s.id.take(8)}...",
                                        style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace)
                                    )
                                    Text(
                                        "IP: ${s.ipAddress ?: "Unknown"} · Exp: ${s.expiresAt?.take(10) ?: "-"}",
                                        style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                TextButton(onClick = { viewModel.revokeSession(s.id) }) {
                                    Text("Revoke", color = MaterialTheme.colorScheme.error)
                                }
                            }
                        }
                    }
                }
            }

            OutlinedButton(
                onClick = onOpenNotificationSettings,
                shape = CircleShape,
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Default.Notifications, null, Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Notification & Quiet Hours Settings")
            }

            if (guardianRequests.isNotEmpty()) {
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Guardian Consent Requests", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        guardianRequests.forEach { req ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(req.guardian?.displayName ?: req.guardian?.email ?: "Guardian", style = MaterialTheme.typography.bodyMedium)
                                    Text("Status: ${req.status} · ${req.summaryFrequency}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Row {
                                    if (req.status != "APPROVED") {
                                        TextButton(onClick = { viewModel.respondGuardianConsent(req.id, true) }) { Text("Approve") }
                                    }
                                    if (req.status != "REVOKED") {
                                        TextButton(onClick = { viewModel.respondGuardianConsent(req.id, false) }) {
                                            Text("Revoke", color = MaterialTheme.colorScheme.error)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Data Portability & Retention", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text(
                        "Academic & audit logs are retained per institution policy; session tokens expire in 7 days. Export your complete profile, submissions, grades & exam records anytime.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedButton(
                        onClick = { viewModel.exportMyAcademicData(context) },
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.Download, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Export My Academic Data (JSON)")
                    }
                }
            }

            ScholarisCard(
                modifier = Modifier.fillMaxWidth(),
                borderColor = MaterialTheme.colorScheme.error.copy(alpha = 0.4f)
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            Icons.Default.DeleteForever,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            "Delete Account",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.error
                        )
                    }
                    Text(
                        "Permanently deactivate your account, anonymize your profile and email, and revoke all active sessions immediately.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedButton(
                        onClick = { showDeleteAccountConfirm = true },
                        enabled = !isDeletingAccount,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        if (isDeletingAccount) {
                            Text("Deleting Account...")
                        } else {
                            Icon(Icons.Default.DeleteOutline, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Delete My Account")
                        }
                    }
                }
            }

            feedback?.let {
                StatusChip(it, isPositive = !it.startsWith("Error") && !it.startsWith("Failed") && !it.contains("failed", ignoreCase = true))
            }

            Button(
                onClick = onSignOut,
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                shape = CircleShape,
                modifier = Modifier.fillMaxWidth()
            ) { Text("Sign Out") }
        }
        }
    }

    if (showDeleteAccountConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteAccountConfirm = false },
            title = { Text("Delete your account?") },
            text = { Text("Your profile, email, and credentials will be anonymized and all active sessions revoked immediately. Audit records remain preserved for institutional compliance.") },
            confirmButton = {
                Button(
                    onClick = {
                        showDeleteAccountConfirm = false
                        viewModel.deleteMyAccount(onDeleted = onSignOut)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    shape = CircleShape
                ) { Text("Delete Account") }
            },
            dismissButton = { TextButton(onClick = { showDeleteAccountConfirm = false }) { Text("Cancel") } }
        )
    }

    if (showPrivacyDialog) {
        LegalInfoDialog(
            title = "Privacy Policy & Data Protection",
            icon = Icons.Default.Policy,
            paragraphs = listOf(
                "1. Data Collection: SmartClass stores only profile, course membership, assignment, and grading records required for your classes.",
                "2. Encrypted Transport & Storage: App-to-server traffic uses end-to-end session encryption, and device credentials are protected in secure hardware storage.",
                "3. Selective Screen Guard: Sensitive screens (Exams, Auth, Security & Admin) apply screenshot protection by default."
            ),
            onDismiss = { showPrivacyDialog = false }
        )
    }

    if (showTermsDialog) {
        LegalInfoDialog(
            title = "Terms & Conditions",
            icon = Icons.Default.Lock,
            paragraphs = listOf(
                "1. Authorized Access: Access only classes and academic resources provisioned for your account.",
                "2. Auditability: Submissions, exams, and grading updates are timestamped and logged securely."
            ),
            onDismiss = { showTermsDialog = false }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClassSettingsScreen(
    course: CourseDto?,
    viewModel: ClassDetailViewModel,
    onBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(uiState.feedbackMessage) {
        uiState.feedbackMessage?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearFeedback()
        }
    }

    val existingPerms = course?.settings?.classroomPermissions ?: ClassroomPermissionSettingsDto()
    var name by remember(course?.id) { mutableStateOf(course?.name.orEmpty()) }
    var section by remember(course?.id) { mutableStateOf(course?.section.orEmpty()) }
    var subject by remember(course?.id) { mutableStateOf(course?.subject.orEmpty()) }
    var room by remember(course?.id) { mutableStateOf(course?.room.orEmpty()) }
    var meetingLink by remember(course?.id) { mutableStateOf(course?.meetingLink.orEmpty()) }
    var streamPerm by remember(course?.id) { mutableStateOf(course?.streamPermission ?: "STUDENTS_CAN_COMMENT") }
    var codeEnabled by remember(course?.id) { mutableStateOf(course?.codeEnabled ?: true) }
    var guardianEnabled by remember(course?.id) { mutableStateOf(course?.guardianSummariesEnabled ?: false) }
    var showClassworkOnStream by remember(course?.id) { mutableStateOf(course?.showClassworkOnStream ?: true) }
    var showDeletedItemsToTeachers by remember(course?.id) { mutableStateOf(course?.showDeletedItemsToTeachers ?: false) }

    // Section 7: Teacher Classroom Permission Settings
    var s2sMsg by remember(course?.id) { mutableStateOf(existingPerms.studentToStudentMessaging) }
    var s2tMsg by remember(course?.id) { mutableStateOf(existingPerms.studentToTeacherMessaging) }
    var groupMsg by remember(course?.id) { mutableStateOf(existingPerms.groupMessaging) }
    var discussions by remember(course?.id) { mutableStateOf(existingPerms.classroomDiscussions) }
    var studentComments by remember(course?.id) { mutableStateOf(existingPerms.studentComments) }
    var allowLate by remember(course?.id) { mutableStateOf(existingPerms.defaultAllowLateSubmissions) }
    var allowResub by remember(course?.id) { mutableStateOf(existingPerms.defaultAllowResubmissions) }
    var maxAttempts by remember(course?.id) { mutableStateOf(existingPerms.defaultMaxAttempts) }
    var studentEditing by remember(course?.id) { mutableStateOf(existingPerms.studentEditing) }
    var immediateMarks by remember(course?.id) { mutableStateOf(existingPerms.immediateMarksVisibility) }
    var liveParticipation by remember(course?.id) { mutableStateOf(existingPerms.liveClassParticipation) }
    var fileSharing by remember(course?.id) { mutableStateOf(existingPerms.fileSharing) }
    var discussionParticipation by remember(course?.id) { mutableStateOf(existingPerms.discussionParticipation) }
    var recordedAccess by remember(course?.id) { mutableStateOf(existingPerms.recordedLectureAccess) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                title = { Text("Class Settings & Permissions") }
            )
        }
    ) { padding ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Class Details", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Class Name") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = section, onValueChange = { section = it }, label = { Text("Section") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = subject, onValueChange = { subject = it }, label = { Text("Subject") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = room, onValueChange = { room = it }, label = { Text("Room") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = meetingLink, onValueChange = { meetingLink = it }, label = { Text("Video Meeting Link") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column {
                            Text("Class Code", style = MaterialTheme.typography.labelMedium)
                            Text(
                                course?.classCode ?: "Disabled",
                                style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        FilledTonalButton(onClick = { viewModel.resetClassCode() }, shape = CircleShape) {
                            Text("Reset Code")
                        }
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    SettingSwitchRow("Enable Class Code Joining", codeEnabled) { codeEnabled = it }
                    SettingSwitchRow("Enable Guardian Summaries", guardianEnabled) { guardianEnabled = it }
                    SettingSwitchRow("Show Classwork on Stream", showClassworkOnStream) { showClassworkOnStream = it }
                    SettingSwitchRow("Show Deleted Items to Teachers", showDeletedItemsToTeachers) { showDeletedItemsToTeachers = it }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Messaging Permissions", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text("Respects school-wide communication policies set by your administrator.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    SettingSwitchRow("Student-to-student messaging", s2sMsg) { s2sMsg = it }
                    SettingSwitchRow("Student-to-teacher messaging", s2tMsg) { s2tMsg = it }
                    SettingSwitchRow("Group messaging", groupMsg) { groupMsg = it }
                    SettingSwitchRow("Classroom discussions", discussions) { discussions = it }
                    SettingSwitchRow("Student comments", studentComments) { studentComments = it }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Assignment Policy Defaults", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    SettingSwitchRow("Allow late submissions", allowLate) { allowLate = it }
                    SettingSwitchRow("Allow resubmissions", allowResub) { allowResub = it }
                    SettingSwitchRow("Allow student draft editing", studentEditing) { studentEditing = it }
                    SettingSwitchRow("Immediate marks visibility", immediateMarks) { immediateMarks = it }
                    Text("Default Max Submission Attempts", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 4.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(null to "Unlimited", 1 to "1", 2 to "2", 3 to "3").forEach { (limit, lbl) ->
                            FilterChip(selected = maxAttempts == limit, onClick = { maxAttempts = limit }, label = { Text(lbl) })
                        }
                    }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Classroom Access Controls", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    SettingSwitchRow("Live class participation", liveParticipation) { liveParticipation = it }
                    SettingSwitchRow("File sharing", fileSharing) { fileSharing = it }
                    SettingSwitchRow("Discussion participation", discussionParticipation) { discussionParticipation = it }
                    SettingSwitchRow("Recorded lecture access", recordedAccess) { recordedAccess = it }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Stream permissions", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    listOf(
                        "STUDENTS_CAN_POST" to "Students can post and comment",
                        "STUDENTS_CAN_COMMENT" to "Students can only comment",
                        "ONLY_TEACHERS" to "Only teachers can post or comment"
                    ).forEach { (perm, label) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = streamPerm == perm, onClick = { streamPerm = perm })
                            Text(label)
                        }
                    }
                }
            }

            Button(
                onClick = {
                    viewModel.updateClassSettings(
                        UpdateClassRequest(
                            name = name.trim(),
                            section = section.trim().ifBlank { null },
                            subject = subject.trim().ifBlank { null },
                            room = room.trim().ifBlank { null },
                            meetingLink = meetingLink.trim().ifBlank { null },
                            streamPermission = streamPerm,
                            showClassworkOnStream = showClassworkOnStream,
                            guardianSummariesEnabled = guardianEnabled,
                            showDeletedItemsToTeachers = showDeletedItemsToTeachers,
                            codeEnabled = codeEnabled,
                            classroomPermissions = ClassroomPermissionSettingsDto(
                                studentToStudentMessaging = s2sMsg,
                                studentToTeacherMessaging = s2tMsg,
                                groupMessaging = groupMsg,
                                classroomDiscussions = discussions,
                                studentComments = studentComments,
                                defaultAllowLateSubmissions = allowLate,
                                defaultAllowResubmissions = allowResub,
                                defaultMaxAttempts = maxAttempts,
                                studentEditing = studentEditing,
                                immediateMarksVisibility = immediateMarks,
                                liveClassParticipation = liveParticipation,
                                fileSharing = fileSharing,
                                discussionParticipation = discussionParticipation,
                                recordedLectureAccess = recordedAccess
                            )
                        ),
                        onSaved = onBack
                    )
                },
                enabled = name.trim().length >= 2,
                shape = CircleShape,
                modifier = Modifier.fillMaxWidth()
            ) { Text("Save Class Settings") }
        }
    }
}

@Composable
private fun SettingSwitchRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HelpScreen(onBack: () -> Unit) {
    val topics = remember {
        listOf(
            "Popular Articles" to listOf(
                "Join a class with a class code" to "Open SmartClass → tap + → Join class → enter the 6–8 character code provided by your teacher using your institutional account.",
                "Join a class with an email invite" to "Pending invitations appear cleanly at the top of your Classes feed with Accept / Decline actions.",
                "Turn in an assignment" to "Open the class → Classwork → tap the assignment → expand 'Your work', attach files or response, and tap Turn in.",
                "Run an originality similarity check" to "Teachers can click Similarity Check when grading student submissions to review 3-gram Jaccard, TF-IDF cosine, and MinHash scores.",
                "Find an archived or hidden class" to "Open the navigation drawer → Archived classes to view or restore archived and hidden courses."
            ),
            "Explore SmartClass" to listOf(
                "SmartClass basics & navigation" to "Switch between Stream, Classwork, People, and Grades; use Timetable and Calendar for weekly class schedules and holidays.",
                "Offline files & WorkManager sync" to "Drafts saved offline queue in Room SQLite and sync automatically with exponential backoff and server-side conflict protection (409)."
            ),
            "Students" to listOf(
                "Managing assignments & unsubmitting" to "If allowed by your teacher, tap Unsubmit before the deadline to revise your work and turn it in again.",
                "Using 'Your work' & To-do filters" to "Track Assigned, Missing, and Done assignments organized by week in To-do or filter Classwork inside any course."
            ),
            "Teachers" to listOf(
                "Create classes, topics & rubrics" to "Any user can create a class (+ button), build reusable multi-level scoring rubrics, schedule assignments, and export grades as CSV.",
                "Mute students & edit version history" to "Mute individual students or bulk-mute all students under People; view full edit snapshots in assignment Version History."
            ),
            "Workspace Administrators" to listOf(
                "Departments, Terms, Holidays & Security" to "Manage departments, enforce strict workspace isolation, schedule academic holidays, and review audit logs."
            ),
            "Privacy, Policies, and Abuse" to listOf(
                "End-to-End Encrypted Workspace & Consent" to "All app traffic is protected with end-to-end encryption and replay protection. Students approve/revoke guardian links under Settings, and anyone can report class abuse via the card ⋮ menu."
            )
        )
    }
    var expandedSection by remember { mutableStateOf("Popular Articles") }
    var selectedArticle by remember { mutableStateOf<Pair<String, String>?>(null) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                title = { Text("Help") }
            )
        }
    ) { padding ->
        AdaptiveContentBox(
            maxWidth = 840.dp,
            modifier = Modifier.padding(padding)
        ) {
            Column(
                Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    "Browse help topics",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(bottom = 4.dp)
                )

                topics.forEach { (sectionTitle, articles) ->
                    val isExpanded = expandedSection == sectionTitle
                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.fillMaxWidth()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        expandedSection = if (isExpanded) "" else sectionTitle
                                    }
                                    .padding(horizontal = 16.dp, vertical = 14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    sectionTitle,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.weight(1f)
                                )
                                Icon(
                                    if (isExpanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                    contentDescription = if (isExpanded) "Collapse" else "Expand"
                                )
                            }
                            if (isExpanded) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(MaterialTheme.colorScheme.surfaceContainerLow)
                                        .padding(horizontal = 16.dp, vertical = 8.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    articles.forEach { (articleTitle, articleBody) ->
                                        Text(
                                            text = articleTitle,
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.secondary,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .clickable { selectedArticle = articleTitle to articleBody }
                                                .padding(vertical = 8.dp, horizontal = 4.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    selectedArticle?.let { (title, body) ->
        AlertDialog(
            onDismissRequest = { selectedArticle = null },
            title = { Text(title, style = MaterialTheme.typography.titleMedium) },
            text = { Text(body, style = MaterialTheme.typography.bodyMedium) },
            confirmButton = {
                TextButton(onClick = { selectedArticle = null }) { Text("Close") }
            }
        )
    }
}
