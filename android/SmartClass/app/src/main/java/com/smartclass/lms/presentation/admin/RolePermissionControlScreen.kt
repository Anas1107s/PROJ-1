package com.smartclass.lms.presentation.admin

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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.presentation.common.*

private val KEY_CAPABILITY_LABELS: Map<String, Map<String, String>> = mapOf(
    "TEACHER" to mapOf(
        "classrooms.members.add" to "Add students to classrooms",
        "classrooms.members.remove" to "Remove students from classrooms",
        "classrooms.create" to "Create classrooms",
        "messages.delete" to "Delete classroom messages",
        "assignments.create" to "Create assignments",
        "assignments.edit" to "Edit assignments",
        "assignments.evaluate" to "Evaluate submissions",
        "grades.publish" to "Publish marks & release exam results",
        "attendance.mark" to "Manage attendance sessions",
        "messages.parents" to "Message linked parents"
    ),
    "CO_TEACHER" to mapOf(
        "classrooms.members.add" to "Add students to classrooms",
        "classrooms.members.remove" to "Remove students from classrooms",
        "messages.delete" to "Delete classroom messages",
        "assignments.create" to "Create assignments",
        "assignments.edit" to "Edit assignments",
        "assignments.evaluate" to "Evaluate submissions",
        "grades.publish" to "Publish marks & grades",
        "attendance.mark" to "Manage attendance",
        "messages.parents" to "Message parents"
    ),
    "STUDENT" to mapOf(
        "messages.teachers" to "Message teachers",
        "messages.classmates" to "Message classmates",
        "messages.edit.own" to "Edit own messages",
        "messages.delete.own" to "Delete own messages",
        "messages.comment" to "Participate in discussions",
        "assignments.resubmit" to "Resubmit assignments",
        "materials.download" to "Download study materials",
        "classrooms.create" to "Create classrooms",
        "classrooms.join" to "Join classrooms by code"
    ),
    "GUARDIAN" to mapOf(
        "parent.attendance.view" to "View child attendance",
        "parent.marks.view" to "View marks & exam scores",
        "parent.assignments.view" to "View child assignments",
        "parent.feedback.view" to "View teacher feedback",
        "parent.messages.teachers" to "Message teachers",
        "parent.reports.download" to "Download progress reports"
    )
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RolePermissionControlScreen(
    viewModel: AdminViewModel,
    onBack: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.loadAll() }
    val matrix by viewModel.rbacMatrix.collectAsState()
    val catalog by viewModel.rbacCatalog.collectAsState()
    val feedbackMsg by viewModel.feedback.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(feedbackMsg) {
        feedbackMsg?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.feedback.value = null
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 1.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                        Column {
                            Text(
                                "Role & Permission Control Centre",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                "Live policy control without code changes",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    IconButton(onClick = { viewModel.loadAll() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh permissions")
                    }
                }
            }
        }
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            RolePermissionControlContent(
                matrix = matrix,
                catalog = catalog,
                onTogglePermission = { role, code, granted -> viewModel.togglePermission(role, code, granted) },
                onBatchUpdatePermissions = { role, updates -> viewModel.updatePermissionsBatch(role, updates) },
                onResetRole = { role -> viewModel.resetRolePermissions(role) }
            )
        }
    }
}

@Composable
fun RolePermissionControlContent(
    matrix: RbacRoleMatrixResponseDto,
    catalog: RbacCatalogResponseDto,
    onTogglePermission: (String, String, Boolean) -> Unit,
    onBatchUpdatePermissions: (String, List<RbacPermissionToggleRequest>) -> Unit,
    onResetRole: (String) -> Unit
) {
    var selectedRole by remember { mutableStateOf("TEACHER") }
    var search by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf("KEY") }
    var modifiedOnly by remember { mutableStateOf(false) }
    var confirmResetRole by remember { mutableStateOf<String?>(null) }

    val roleItem = matrix.roles.find { it.code == selectedRole }
    val effectiveSet = roleItem?.effectivePermissions?.toSet().orEmpty()
    val defaultSet = roleItem?.defaultPermissions?.toSet().orEmpty()
    val keyMap = KEY_CAPABILITY_LABELS[selectedRole].orEmpty()

    val customizableCatalog = remember(catalog.permissions) {
        catalog.permissions.filter { p ->
            !p.code.startsWith("platform.") && p.code != "institutions.create"
        }
    }

    val filteredPermissions = remember(
        customizableCatalog,
        selectedRole,
        selectedCategory,
        search,
        modifiedOnly,
        effectiveSet,
        defaultSet
    ) {
        val q = search.trim().lowercase()
        customizableCatalog
            .filter { perm ->
                when (selectedCategory) {
                    "KEY" -> keyMap.containsKey(perm.code)
                    "ALL" -> true
                    else -> perm.category == selectedCategory
                }
            }
            .filter { perm ->
                if (!modifiedOnly) true
                else effectiveSet.contains(perm.code) != defaultSet.contains(perm.code)
            }
            .filter { perm ->
                if (q.isBlank()) true
                else {
                    val label = keyMap[perm.code].orEmpty().lowercase()
                    perm.code.lowercase().contains(q) ||
                        perm.description.lowercase().contains(q) ||
                        label.contains(q)
                }
            }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            ScholarisCard(
                modifier = Modifier.fillMaxWidth(),
                containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f)
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        "Application Control Centre",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        "Enable or disable individual capabilities for Teachers, Students, and Parents. Changes enforce immediately across backend guards and client UI without code changes.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        item {
            Row(
                Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(
                    "TEACHER" to "Teachers",
                    "STUDENT" to "Students",
                    "GUARDIAN" to "Parents",
                    "CO_TEACHER" to "Co-Teachers"
                ).forEach { (code, label) ->
                    val rInfo = matrix.roles.find { it.code == code }
                    val countLabel = if (rInfo != null) "$label (${rInfo.effectivePermissions.size})" else label
                    FilterChip(
                        selected = selectedRole == code,
                        onClick = { selectedRole = code },
                        label = { Text(countLabel) }
                    )
                }
            }
        }

        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                roleItem?.displayName ?: selectedRole,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                "${effectiveSet.size} active · ${roleItem?.overridesCount ?: 0} institution override(s)",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        OutlinedButton(
                            onClick = { confirmResetRole = selectedRole },
                            shape = CircleShape
                        ) {
                            Text("Reset Defaults")
                        }
                    }
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilledTonalButton(
                            onClick = {
                                val updates = filteredPermissions
                                    .filter { !effectiveSet.contains(it.code) }
                                    .map { RbacPermissionToggleRequest(it.code, true) }
                                if (updates.isNotEmpty()) onBatchUpdatePermissions(selectedRole, updates)
                            },
                            shape = CircleShape
                        ) { Text("Enable Visible") }
                        OutlinedButton(
                            onClick = {
                                val updates = filteredPermissions
                                    .filter { effectiveSet.contains(it.code) }
                                    .map { RbacPermissionToggleRequest(it.code, false) }
                                if (updates.isNotEmpty()) onBatchUpdatePermissions(selectedRole, updates)
                            },
                            shape = CircleShape
                        ) { Text("Disable Visible") }
                        FilterChip(
                            selected = modifiedOnly,
                            onClick = { modifiedOnly = !modifiedOnly },
                            label = { Text("Modified Only") }
                        )
                    }
                }
            }
        }

        item {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Search permissions (e.g. publish, resubmit, message, grades)...") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            Row(
                Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = selectedCategory == "KEY",
                    onClick = { selectedCategory = "KEY" },
                    label = { Text("Key Controls (${keyMap.size})") }
                )
                FilterChip(
                    selected = selectedCategory == "ALL",
                    onClick = { selectedCategory = "ALL" },
                    label = { Text("All (${customizableCatalog.size})") }
                )
                catalog.categories.forEach { cat ->
                    FilterChip(
                        selected = selectedCategory == cat,
                        onClick = { selectedCategory = cat },
                        label = { Text(cat.replace('_', ' ').lowercase().replaceFirstChar { it.uppercase() }) }
                    )
                }
            }
        }

        if (filteredPermissions.isEmpty()) {
            item {
                EmptyStateView(
                    "No matching permissions",
                    "Adjust your search query, category pill, or Modified Only filter."
                )
            }
        } else {
            items(filteredPermissions, key = { "${selectedRole}:${it.code}" }) { perm ->
                val enabled = effectiveSet.contains(perm.code)
                val isOverridden = enabled != defaultSet.contains(perm.code)
                val friendlyTitle = keyMap[perm.code] ?: perm.description

                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(friendlyTitle, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                            if (keyMap.containsKey(perm.code)) {
                                Text(perm.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Row(
                                Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                StatusChip(perm.code, mono = true)
                                StatusChip(perm.scopeLevel)
                                if (perm.isSensitive) StatusChip("SENSITIVE", isWarning = true)
                                if (isOverridden) StatusChip("OVERRIDDEN", isPositive = enabled, isError = !enabled)
                            }
                        }
                        Switch(
                            checked = enabled,
                            onCheckedChange = { checked ->
                                onTogglePermission(selectedRole, perm.code, checked)
                            }
                        )
                    }
                }
            }
        }
    }

    confirmResetRole?.let { targetRole ->
        AlertDialog(
            onDismissRequest = { confirmResetRole = null },
            title = { Text("Reset $targetRole Permissions?") },
            text = { Text("All institution-level customizations for $targetRole will revert to platform defaults.") },
            confirmButton = {
                Button(
                    onClick = {
                        confirmResetRole = null
                        onResetRole(targetRole)
                    },
                    shape = CircleShape
                ) { Text("Reset") }
            },
            dismissButton = {
                TextButton(onClick = { confirmResetRole = null }) { Text("Cancel") }
            }
        )
    }
}
