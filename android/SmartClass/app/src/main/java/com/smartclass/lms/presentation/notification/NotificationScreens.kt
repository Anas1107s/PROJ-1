package com.smartclass.lms.presentation.notification

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.NotificationDto
import com.smartclass.lms.data.api.dto.NotificationSettingDto
import com.smartclass.lms.data.api.dto.UpdateNotificationSettingRequest
import com.smartclass.lms.data.api.normalizeTime24h
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.repository.LmsRepository
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

data class NotificationUiState(
    val isLoading: Boolean = true,
    val items: List<NotificationDto> = emptyList(),
    val settings: List<NotificationSettingDto> = emptyList(),
    val feedback: String? = null
)

@HiltViewModel
class NotificationViewModel @Inject constructor(
    private val api: SmartClassApi,
    private val lmsRepository: LmsRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(NotificationUiState())
    val uiState: StateFlow<NotificationUiState> = _uiState.asStateFlow()

    fun load() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            val resp = lmsRepository.refreshNotifications().getOrNull()
            val settings = runCatching { api.getNotificationSettings() }.getOrDefault(emptyList())
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                items = resp?.items.orEmpty(),
                settings = settings
            )
        }
    }

    fun markRead(id: String) {
        viewModelScope.launch {
            lmsRepository.markNotificationRead(id)
            _uiState.value = _uiState.value.copy(
                items = _uiState.value.items.map { if (it.id == id) it.copy(isRead = true) else it }
            )
        }
    }

    fun markAllRead() {
        viewModelScope.launch {
            runCatching { api.markAllNotificationsRead() }
            load()
        }
    }

    fun saveGlobalSetting(push: Boolean, email: Boolean, digest: Boolean, quietStart: String, quietEnd: String) {
        val qs = if (quietStart.isBlank()) null else normalizeTime24h(quietStart)
        val qe = if (quietEnd.isBlank()) null else normalizeTime24h(quietEnd)
        if ((quietStart.isNotBlank() && qs == null) || (quietEnd.isNotBlank() && qe == null)) {
            _uiState.value = _uiState.value.copy(feedback = "Use 24-hour HH:mm format for quiet hours (e.g. 22:00)")
            return
        }
        viewModelScope.launch {
            runCatching {
                api.updateNotificationSetting(
                    UpdateNotificationSettingRequest(
                        pushEnabled = push,
                        emailEnabled = email,
                        dailyDigest = digest,
                        quietStart = qs,
                        quietEnd = qe
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedback = "Notification preferences saved")
                load()
            }.onFailure {
                _uiState.value = _uiState.value.copy(feedback = it.toReadableMessage("Failed to save preferences"))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationCenterScreen(
    uiState: NotificationUiState,
    viewModel: NotificationViewModel,
    onBack: () -> Unit,
    onOpenSettings: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.load() }
    var filterMode by remember { mutableStateOf("ALL") }

    val unreadCount = remember(uiState.items) { uiState.items.count { !it.isRead } }
    val filteredItems = remember(uiState.items, filterMode) {
        when (filterMode) {
            "UNREAD" -> uiState.items.filter { !it.isRead }
            "HIGH" -> uiState.items.filter { it.priority == "HIGH" || it.priority == "URGENT" }
            else -> uiState.items
        }
    }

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
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                        }
                        Column {
                            Text(
                                if (unreadCount > 0) "$unreadCount unread" else "All caught up",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                "Notifications",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                    Row {
                        IconButton(onClick = { viewModel.markAllRead() }) {
                            Icon(Icons.Default.DoneAll, "Mark all read")
                        }
                        IconButton(onClick = onOpenSettings) {
                            Icon(Icons.Default.Settings, "Notification Settings")
                        }
                    }
                }
            }
        }
    ) { padding ->
        if (uiState.isLoading && uiState.items.isEmpty()) {
            Box(Modifier.padding(padding)) { LoadingView("Loading alerts...") }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            Row(
                modifier = Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = filterMode == "ALL",
                    onClick = { filterMode = "ALL" },
                    label = { Text("All (${uiState.items.size})") }
                )
                FilterChip(
                    selected = filterMode == "UNREAD",
                    onClick = { filterMode = "UNREAD" },
                    label = { Text("Unread ($unreadCount)") }
                )
                FilterChip(
                    selected = filterMode == "HIGH",
                    onClick = { filterMode = "HIGH" },
                    label = { Text("Important") }
                )
            }

            if (filteredItems.isEmpty()) {
                EmptyStateView(
                    "All caught up!",
                    "You have no notifications matching this filter."
                )
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(filteredItems, key = { it.id }) { n ->
                        val bg = if (!n.isRead) {
                            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.42f)
                        } else {
                            LocalScholarisColors.current.cardSurface
                        }
                        ScholarisCard(
                            modifier = Modifier.fillMaxWidth(),
                            containerColor = bg,
                            onClick = { if (!n.isRead) viewModel.markRead(n.id) }
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(14.dp),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(CircleShape)
                                        .background(
                                            if (n.priority == "HIGH") MaterialTheme.colorScheme.errorContainer
                                            else MaterialTheme.colorScheme.primaryContainer
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = if (n.priority == "HIGH") Icons.Default.PriorityHigh else Icons.Default.Notifications,
                                        contentDescription = null,
                                        tint = if (n.priority == "HIGH") MaterialTheme.colorScheme.onErrorContainer
                                        else MaterialTheme.colorScheme.onPrimaryContainer,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(
                                        Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            n.title,
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = if (n.isRead) FontWeight.Medium else FontWeight.Bold,
                                            modifier = Modifier.weight(1f)
                                        )
                                        if (!n.isRead) {
                                            Box(
                                                modifier = Modifier
                                                    .size(8.dp)
                                                    .clip(CircleShape)
                                                    .background(MaterialTheme.colorScheme.primary)
                                            )
                                        }
                                    }
                                    Text(
                                        n.body,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        StatusChip(n.category, isWarning = n.priority == "HIGH")
                                        Text(
                                            formatFriendlyDateTime(n.createdAt, fallback = ""),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.align(Alignment.CenterVertically)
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
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationSettingsScreen(
    uiState: NotificationUiState,
    viewModel: NotificationViewModel,
    onBack: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.load() }
    val global = uiState.settings.firstOrNull { it.courseId == null } ?: uiState.settings.firstOrNull()

    var pushEnabled by remember(global) { mutableStateOf(global?.pushEnabled ?: true) }
    var emailEnabled by remember(global) { mutableStateOf(global?.emailEnabled ?: true) }
    var dailyDigest by remember(global) { mutableStateOf(global?.dailyDigest ?: false) }
    var quietStart by remember(global) { mutableStateOf(global?.quietStart ?: "22:00") }
    var quietEnd by remember(global) { mutableStateOf(global?.quietEnd ?: "07:00") }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                title = { Text("Notification Preferences") }
            )
        }
    ) { padding ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Push Notifications", style = MaterialTheme.typography.bodyLarge)
                        Switch(checked = pushEnabled, onCheckedChange = { pushEnabled = it })
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Email Notifications", style = MaterialTheme.typography.bodyLarge)
                        Switch(checked = emailEnabled, onCheckedChange = { emailEnabled = it })
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Daily Digest Mode", style = MaterialTheme.typography.bodyLarge)
                        Switch(checked = dailyDigest, onCheckedChange = { dailyDigest = it })
                    }
                }
            }

            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Quiet Hours", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = quietStart,
                        onValueChange = { quietStart = it },
                        label = { Text("Quiet Hours Start (HH:MM)") },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = quietEnd,
                        onValueChange = { quietEnd = it },
                        label = { Text("Quiet Hours End (HH:MM)") },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }

            Button(
                onClick = { viewModel.saveGlobalSetting(pushEnabled, emailEnabled, dailyDigest, quietStart, quietEnd) },
                shape = CircleShape,
                modifier = Modifier.fillMaxWidth()
            ) { Text("Save Preferences") }

            uiState.feedback?.let { msg ->
                val isErr = msg.contains("failed", ignoreCase = true) || msg.contains("Use 24-hour", ignoreCase = true)
                StatusChip(msg, isPositive = !isErr, isWarning = isErr)
            }
        }
    }
}
