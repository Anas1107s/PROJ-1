package com.smartclass.lms.presentation.superadmin

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.local.StoredAccountSession
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import com.smartclass.lms.presentation.theme.SmartClassNavigationType
import com.smartclass.lms.presentation.theme.rememberSmartClassWindowInfo
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SuperAdminDashboardScreen(
    session: StoredAccountSession,
    viewModel: SuperAdminViewModel,
    onToggleTheme: () -> Unit,
    onSignOut: () -> Unit
) {
    LaunchedEffect(Unit) { viewModel.loadAll() }
    val state by viewModel.uiState.collectAsState()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    val windowInfo = rememberSmartClassWindowInfo()

    var showCreateInstDialog by remember { mutableStateOf(false) }
    var showCreateSuperAdminDialog by remember { mutableStateOf(false) }

    LaunchedEffect(state.feedback) {
        state.feedback?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearFeedback()
        }
    }

    val drawerContent: @Composable (closeDrawer: () -> Unit) -> Unit = { closeDrawer ->
        Column(
            modifier = Modifier
                .fillMaxHeight()
                .verticalScroll(rememberScrollState())
                .padding(vertical = 16.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.size(42.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Default.Security,
                            contentDescription = "Platform Governance",
                            tint = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                }
                Column(Modifier.weight(1f)) {
                    Text(
                        "Platform Control",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        session.email,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Box(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
                StatusChip("SUPER ADMIN", isPositive = true)
            }
            HorizontalDivider(Modifier.padding(vertical = 12.dp))

            val navItems = listOf(
                Triple(SuperAdminSection.DASHBOARD, Icons.Default.Dashboard, "Overview"),
                Triple(SuperAdminSection.INSTITUTIONS, Icons.Default.Apartment, "Institutions"),
                Triple(SuperAdminSection.USERS, Icons.Default.ManageAccounts, "Users & Security"),
                Triple(SuperAdminSection.AUDIT_LOGS, Icons.Default.ReceiptLong, "Audit Logs"),
                Triple(SuperAdminSection.SETTINGS, Icons.Default.Tune, "Platform Settings")
            )
            navItems.forEach { (section, icon, label) ->
                NavigationDrawerItem(
                    label = { Text(label) },
                    selected = state.selectedSection == section,
                    onClick = {
                        viewModel.selectSection(section)
                        closeDrawer()
                    },
                    icon = { Icon(icon, contentDescription = label) },
                    badge = {
                        if (section == SuperAdminSection.INSTITUTIONS && state.dashboard.pendingInstitutions > 0) {
                            Badge { Text("${state.dashboard.pendingInstitutions}") }
                        }
                    },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
            }

            HorizontalDivider(Modifier.padding(vertical = 12.dp))
            NavigationDrawerItem(
                label = { Text("Switch Light / Dark theme") },
                selected = false,
                onClick = { closeDrawer(); onToggleTheme() },
                icon = { Icon(Icons.Default.Contrast, contentDescription = "Theme") },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("Sign out") },
                selected = false,
                onClick = { closeDrawer(); onSignOut() },
                icon = { Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Sign out") },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
        }
    }

    val mainScaffold: @Composable () -> Unit = {
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 1.dp) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                            if (state.selectedInstitutionDetail != null) {
                                IconButton(onClick = { viewModel.closeInstitutionDetail() }) {
                                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                                }
                            } else if (windowInfo.navigationType != SmartClassNavigationType.PERMANENT_DRAWER) {
                                IconButton(onClick = { scope.launch { drawerState.open() } }) {
                                    Icon(Icons.Default.Menu, contentDescription = "Menu")
                                }
                            }
                            Column {
                                Text(
                                    text = state.selectedInstitutionDetail?.institution?.name
                                        ?: state.selectedSection.label,
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = state.settings.platformName,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = { viewModel.loadAll() }) {
                                Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                            }
                            if (state.selectedSection == SuperAdminSection.INSTITUTIONS && state.selectedInstitutionDetail == null) {
                                FilledTonalButton(
                                    onClick = { showCreateInstDialog = true },
                                    shape = CircleShape
                                ) {
                                    Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Register")
                                }
                            } else if (state.selectedSection == SuperAdminSection.USERS) {
                                FilledTonalButton(
                                    onClick = { showCreateSuperAdminDialog = true },
                                    shape = CircleShape
                                ) {
                                    Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Super Admin")
                                }
                            }
                        }
                    }
                }
            }
        ) { padding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
            ) {
                when {
                    state.error != null && state.institutions.isEmpty() -> {
                        ErrorStateView(state.error!!, onRetry = { viewModel.loadAll() })
                    }
                    state.selectedInstitutionDetail != null -> {
                        InstitutionDetailSection(
                            detail = state.selectedInstitutionDetail!!,
                            onUpdate = { name, domain, email, plan, subStatus ->
                                viewModel.updateInstitution(
                                    state.selectedInstitutionDetail!!.institution.id,
                                    name,
                                    domain,
                                    email,
                                    plan,
                                    subStatus
                                )
                            },
                            onAction = { action, reason ->
                                viewModel.performInstitutionAction(
                                    state.selectedInstitutionDetail!!.institution.id,
                                    action,
                                    reason
                                )
                            },
                            onAddAdmin = { email, name, pass ->
                                viewModel.provisionInstitutionAdmin(
                                    state.selectedInstitutionDetail!!.institution.id,
                                    email,
                                    name,
                                    pass
                                )
                            },
                            onRevokeAdmin = { uid ->
                                viewModel.revokeInstitutionAdmin(
                                    state.selectedInstitutionDetail!!.institution.id,
                                    uid
                                )
                            }
                        )
                    }
                    state.selectedSection == SuperAdminSection.DASHBOARD -> {
                        OverviewDashboardSection(
                            dashboard = state.dashboard,
                            gridColumns = windowInfo.gridColumns,
                            onNavigateInstitutions = { viewModel.selectSection(SuperAdminSection.INSTITUTIONS) },
                            onNavigateAudits = { viewModel.selectSection(SuperAdminSection.AUDIT_LOGS) }
                        )
                    }
                    state.selectedSection == SuperAdminSection.INSTITUTIONS -> {
                        InstitutionsManagementSection(
                            institutions = state.institutions,
                            search = state.institutionSearch,
                            statusFilter = state.institutionStatusFilter,
                            onFiltersChanged = { s, f -> viewModel.setInstitutionFilters(s, f) },
                            onOpenDetail = { id -> viewModel.openInstitutionDetail(id) },
                            onAction = { id, action, reason -> viewModel.performInstitutionAction(id, action, reason) }
                        )
                    }
                    state.selectedSection == SuperAdminSection.USERS -> {
                        PlatformUsersSection(
                            users = state.users,
                            securityIssues = state.securityIssues,
                            search = state.userSearch,
                            roleFilter = state.userRoleFilter,
                            showSecurityView = state.showSecurityView,
                            onFiltersChanged = { s, r, sec -> viewModel.setUserFilters(s, r, sec) },
                            onToggleActive = { uid, active -> viewModel.toggleUserActive(uid, active) }
                        )
                    }
                    state.selectedSection == SuperAdminSection.AUDIT_LOGS -> {
                        PlatformAuditLogsSection(
                            logs = state.auditLogs,
                            search = state.auditSearch,
                            eventFilter = state.auditEventFilter,
                            onFiltersChanged = { s, e -> viewModel.setAuditFilters(s, e) }
                        )
                    }
                    state.selectedSection == SuperAdminSection.SETTINGS -> {
                        PlatformSettingsSection(
                            settings = state.settings,
                            onSave = { req -> viewModel.updateSettings(req) }
                        )
                    }
                }
            }
        }
    }

    if (windowInfo.navigationType == SmartClassNavigationType.PERMANENT_DRAWER) {
        PermanentNavigationDrawer(
            drawerContent = {
                PermanentDrawerSheet(
                    modifier = Modifier.width(276.dp),
                    drawerContainerColor = MaterialTheme.colorScheme.surface
                ) {
                    drawerContent {}
                }
            },
            content = mainScaffold
        )
    } else {
        ModalNavigationDrawer(
            drawerState = drawerState,
            drawerContent = {
                ModalDrawerSheet(
                    modifier = Modifier.width(292.dp),
                    drawerContainerColor = MaterialTheme.colorScheme.surface
                ) {
                    drawerContent { scope.launch { drawerState.close() } }
                }
            },
            content = mainScaffold
        )
    }

    if (showCreateInstDialog) {
        CreateInstitutionDialog(
            onDismiss = { showCreateInstDialog = false },
            onCreate = { name, slug, domain, contactEmail, plan, adminName, adminEmail, adminPass ->
                showCreateInstDialog = false
                viewModel.createInstitution(name, slug, domain, contactEmail, plan, adminName, adminEmail, adminPass)
            }
        )
    }

    if (showCreateSuperAdminDialog) {
        CreateSuperAdminDialog(
            onDismiss = { showCreateSuperAdminDialog = false },
            onCreate = { name, email, pass ->
                showCreateSuperAdminDialog = false
                viewModel.createSuperAdmin(name, email, pass)
            }
        )
    }
}

private data class MetricCardData(
    val label: String,
    val value: String,
    val subtitle: String,
    val icon: ImageVector,
    val accent: Color
)

@Composable
private fun OverviewDashboardSection(
    dashboard: SuperAdminDashboardDto,
    gridColumns: Int,
    onNavigateInstitutions: () -> Unit,
    onNavigateAudits: () -> Unit
) {
    val ext = LocalScholarisColors.current
    val cards = listOf(
        MetricCardData("Registered Institutions", "${dashboard.totalInstitutions}", "${dashboard.pendingInstitutions} pending approval", Icons.Default.Apartment, MaterialTheme.colorScheme.primary),
        MetricCardData("Active Institutions", "${dashboard.activeInstitutions}", "${dashboard.deactivatedInstitutions} deactivated", Icons.Default.Verified, ext.success),
        MetricCardData("Suspended Institutions", "${dashboard.suspendedInstitutions}", "${dashboard.rejectedInstitutions} rejected", Icons.Default.PauseCircle, MaterialTheme.colorScheme.error),
        MetricCardData("Total Users", "${dashboard.totalUsers}", "${dashboard.totalAdmins} admins · ${dashboard.totalSuperAdmins} super", Icons.Default.People, ext.googleBlue),
        MetricCardData("Total Teachers", "${dashboard.totalTeachers}", "Instructors & co-teachers", Icons.Default.School, ext.bannerPurple),
        MetricCardData("Total Students", "${dashboard.totalStudents}", "Enrolled learner accounts", Icons.Default.Person, ext.bannerTeal),
        MetricCardData("Total Parents", "${dashboard.totalParents}", "Guardian portal accounts", Icons.Default.FamilyRestroom, ext.warning),
        MetricCardData("Total Classrooms", "${dashboard.totalClassrooms}", "${dashboard.activeClassrooms} currently active", Icons.Default.Class, MaterialTheme.colorScheme.secondary)
    )

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Platform Overview", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                TextButton(onClick = onNavigateInstitutions) { Text("Manage Schools") }
            }
        }

        val chunkSize = if (gridColumns >= 3) 4 else 2
        items(cards.chunked(chunkSize)) { rowCards ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                rowCards.forEach { card ->
                    ScholarisCard(modifier = Modifier.weight(1f), elevation = 1.dp) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(card.label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                Icon(card.icon, null, tint = card.accent, modifier = Modifier.size(20.dp))
                            }
                            Text(card.value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                            Text(card.subtitle, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }

        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Platform Usage Statistics", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        UsageStatChip("Sessions (24h)", "${dashboard.platformUsage.activeSessions24h}", Modifier.weight(1f))
                        UsageStatChip("Active Users (7d)", "${dashboard.platformUsage.activeUsersLast7d}", Modifier.weight(1f))
                        UsageStatChip("Stored Files", "${dashboard.platformUsage.totalStorageFiles}", Modifier.weight(1f))
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        UsageStatChip("New Schools (30d)", "${dashboard.platformUsage.newInstitutionsLast30d}", Modifier.weight(1f))
                        UsageStatChip("Audit Events (24h)", "${dashboard.platformUsage.auditEventsLast24h}", Modifier.weight(1f))
                        Spacer(Modifier.weight(1f))
                    }
                }
            }
        }

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Recent Platform Activities", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                TextButton(onClick = onNavigateAudits) { Text("View all logs") }
            }
        }

        if (dashboard.recentActivities.isEmpty()) {
            item { EmptyStateView("No recent activity", "Platform audit events will appear here in real time.") }
        } else {
            items(dashboard.recentActivities.take(10), key = { it.id }) { act ->
                ActivityRowCard(act)
            }
        }
    }
}

private val ScholarisExtendedColorsAliasFix = Unit
private val ColorSchemeFallbackBannerPurple = Color(0xFF7627BB)

private val com.smartclass.lms.presentation.theme.ScholarisExtendedColors.bannerPurple: Color
    get() = ColorSchemeFallbackBannerPurple

@Composable
private fun UsageStatChip(label: String, value: String, modifier: Modifier = Modifier) {
    Column(modifier.padding(end = 8.dp)) {
        Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun InstitutionsManagementSection(
    institutions: List<PlatformInstitutionDto>,
    search: String,
    statusFilter: String,
    onFiltersChanged: (String, String) -> Unit,
    onOpenDetail: (String) -> Unit,
    onAction: (String, String, String?) -> Unit
) {
    var rejectTarget by remember { mutableStateOf<PlatformInstitutionDto?>(null) }
    var suspendTarget by remember { mutableStateOf<PlatformInstitutionDto?>(null) }

    Column(Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedTextField(
                value = search,
                onValueChange = { onFiltersChanged(it, statusFilter) },
                placeholder = { Text("Search schools by name, slug, domain, or email...") },
                leadingIcon = { Icon(Icons.Default.Search, null) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            )
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf("ALL", "ACTIVE", "PENDING", "SUSPENDED", "DEACTIVATED", "REJECTED").forEach { st ->
                    FilterChip(
                        selected = statusFilter == st,
                        onClick = { onFiltersChanged(search, st) },
                        label = { Text(st) }
                    )
                }
            }
        }

        if (institutions.isEmpty()) {
            EmptyStateView("No institutions matched", "Adjust your filters or register a new institution.")
        } else {
            LazyColumn(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(institutions, key = { it.id }) { inst ->
                    ScholarisCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenDetail(inst.id) },
                        elevation = 1.dp
                    ) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(inst.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        "${inst.slug} · ${inst.domain ?: "No custom domain"} · Plan: ${inst.subscriptionPlan}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                StatusChip(
                                    text = inst.status,
                                    isPositive = inst.status == "ACTIVE",
                                    isWarning = inst.status == "PENDING",
                                    isError = inst.status == "SUSPENDED" || inst.status == "REJECTED" || inst.status == "DEACTIVATED"
                                )
                            }

                            Text(
                                "Users: ${inst.stats.userCount} (Admins ${inst.stats.adminCount}, Teachers ${inst.stats.teacherCount}, Students ${inst.stats.studentCount}) · Classes: ${inst.stats.classroomCount}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                FilledTonalButton(onClick = { onOpenDetail(inst.id) }, shape = CircleShape) {
                                    Text("Details")
                                }
                                if (inst.status == "PENDING") {
                                    Button(onClick = { onAction(inst.id, "APPROVE", null) }, shape = CircleShape) {
                                        Text("Approve")
                                    }
                                    OutlinedButton(onClick = { rejectTarget = inst }, shape = CircleShape) {
                                        Text("Reject")
                                    }
                                } else if (inst.status == "ACTIVE") {
                                    OutlinedButton(onClick = { suspendTarget = inst }, shape = CircleShape) {
                                        Text("Suspend")
                                    }
                                    OutlinedButton(onClick = { onAction(inst.id, "DEACTIVATE", "Deactivated by Super Admin") }, shape = CircleShape) {
                                        Text("Deactivate")
                                    }
                                } else {
                                    Button(onClick = { onAction(inst.id, "ACTIVATE", null) }, shape = CircleShape) {
                                        Text("Activate")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    rejectTarget?.let { target ->
        ReasonInputDialog(
            title = "Reject ${target.name}",
            confirmLabel = "Reject",
            onDismiss = { rejectTarget = null },
            onConfirm = { reason ->
                rejectTarget = null
                onAction(target.id, "REJECT", reason)
            }
        )
    }

    suspendTarget?.let { target ->
        ReasonInputDialog(
            title = "Suspend ${target.name}",
            confirmLabel = "Suspend",
            onDismiss = { suspendTarget = null },
            onConfirm = { reason ->
                suspendTarget = null
                onAction(target.id, "SUSPEND", reason)
            }
        )
    }
}

@Composable
private fun InstitutionDetailSection(
    detail: PlatformInstitutionDetailDto,
    onUpdate: (String, String, String, String, String) -> Unit,
    onAction: (String, String?) -> Unit,
    onAddAdmin: (String, String, String) -> Unit,
    onRevokeAdmin: (String) -> Unit
) {
    val inst = detail.institution
    var showEditDialog by remember { mutableStateOf(false) }
    var showAddAdminDialog by remember { mutableStateOf(false) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(inst.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            Text("Slug: ${inst.slug} · Domain: ${inst.domain ?: "-"}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("Contact: ${inst.contactEmail ?: "-"} · Plan: ${inst.subscriptionPlan} (${inst.subscriptionStatus})", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        StatusChip(
                            text = inst.status,
                            isPositive = inst.status == "ACTIVE",
                            isWarning = inst.status == "PENDING",
                            isError = inst.status != "ACTIVE" && inst.status != "PENDING"
                        )
                    }

                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilledTonalButton(onClick = { showEditDialog = true }, shape = CircleShape) {
                            Text("Edit Info / Plan")
                        }
                        if (inst.status == "PENDING") {
                            Button(onClick = { onAction("APPROVE", null) }, shape = CircleShape) { Text("Approve") }
                            OutlinedButton(onClick = { onAction("REJECT", "Rejected on review") }, shape = CircleShape) { Text("Reject") }
                        } else if (inst.status == "ACTIVE") {
                            OutlinedButton(onClick = { onAction("SUSPEND", "Administrative hold") }, shape = CircleShape) { Text("Suspend") }
                            OutlinedButton(onClick = { onAction("DEACTIVATE", "Deactivated") }, shape = CircleShape) { Text("Deactivate") }
                        } else {
                            Button(onClick = { onAction("ACTIVATE", null) }, shape = CircleShape) { Text("Activate") }
                        }
                    }
                }
            }
        }

        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Institution Footprint", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Row(Modifier.fillMaxWidth()) {
                        UsageStatChip("Users", "${detail.stats.totalUsers}", Modifier.weight(1f))
                        UsageStatChip("Teachers", "${detail.stats.teacherCount}", Modifier.weight(1f))
                        UsageStatChip("Students", "${detail.stats.studentCount}", Modifier.weight(1f))
                        UsageStatChip("Classrooms", "${detail.stats.totalClassrooms}", Modifier.weight(1f))
                    }
                }
            }
        }

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("School Administrators (${detail.administrators.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                FilledTonalButton(onClick = { showAddAdminDialog = true }, shape = CircleShape) {
                    Icon(Icons.Default.PersonAdd, null, Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Add Admin")
                }
            }
        }

        if (detail.administrators.isEmpty()) {
            item { EmptyStateView("No administrators assigned", "Provision or promote a School Administrator for this institution.") }
        } else {
            items(detail.administrators, key = { it.id }) { admin ->
                ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        Modifier.fillMaxWidth().padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        ScholarisAvatar(name = admin.displayName, modifier = Modifier.size(36.dp))
                        Column(Modifier.weight(1f)) {
                            Text(admin.displayName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                            Text(admin.email, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        OutlinedButton(onClick = { onRevokeAdmin(admin.id) }, shape = CircleShape) {
                            Text("Revoke Admin")
                        }
                    }
                }
            }
        }

        item {
            Text("Recent Institution Audit Events", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp))
        }
        items(detail.recentActivities, key = { it.id }) { act ->
            ActivityRowCard(act)
        }
    }

    if (showEditDialog) {
        var name by remember { mutableStateOf(inst.name) }
        var domain by remember { mutableStateOf(inst.domain.orEmpty()) }
        var email by remember { mutableStateOf(inst.contactEmail.orEmpty()) }
        var plan by remember { mutableStateOf(inst.subscriptionPlan) }
        var subStatus by remember { mutableStateOf(inst.subscriptionStatus) }

        AlertDialog(
            onDismissRequest = { showEditDialog = false },
            title = { Text("Edit Institution") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.verticalScroll(rememberScrollState())) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Institution Name") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = domain, onValueChange = { domain = it }, label = { Text("Domain") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Contact Email") }, shape = RoundedCornerShape(12.dp))
                    Text("Subscription Plan", style = MaterialTheme.typography.labelMedium)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("FREE", "STANDARD", "PRO", "ENTERPRISE").forEach { p ->
                            FilterChip(selected = plan == p, onClick = { plan = p }, label = { Text(p) })
                        }
                    }
                    Text("Subscription Status", style = MaterialTheme.typography.labelMedium)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("ACTIVE", "TRIAL", "PAST_DUE", "CANCELLED").forEach { s ->
                            FilterChip(selected = subStatus == s, onClick = { subStatus = s }, label = { Text(s) })
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    showEditDialog = false
                    onUpdate(name, domain, email, plan, subStatus)
                }, shape = CircleShape) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showEditDialog = false }) { Text("Cancel") } }
        )
    }

    if (showAddAdminDialog) {
        var email by remember { mutableStateOf("") }
        var name by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddAdminDialog = false },
            title = { Text("Assign Institution Administrator") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Admin Email") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Display Name (for new user)") }, shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password 10+ chars (if new account)") }, shape = RoundedCornerShape(12.dp))
                }
            },
            confirmButton = {
                Button(onClick = {
                    showAddAdminDialog = false
                    onAddAdmin(email, name, password)
                }, shape = CircleShape) { Text("Assign") }
            },
            dismissButton = { TextButton(onClick = { showAddAdminDialog = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun PlatformUsersSection(
    users: List<PlatformUserDto>,
    securityIssues: PlatformSecurityIssuesDto,
    search: String,
    roleFilter: String,
    showSecurityView: Boolean,
    onFiltersChanged: (String, String, Boolean) -> Unit,
    onToggleActive: (String, Boolean) -> Unit
) {
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (!showSecurityView) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { onFiltersChanged(it, roleFilter, false) },
                    placeholder = { Text("Search admins or users by name, email, or institution...") },
                    leadingIcon = { Icon(Icons.Default.Search, null) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = !showSecurityView && roleFilter == "ADMINS",
                    onClick = { onFiltersChanged(search, "ADMINS", false) },
                    label = { Text("School & Super Admins") }
                )
                FilterChip(
                    selected = !showSecurityView && roleFilter == "PLATFORM_SUPER_ADMIN",
                    onClick = { onFiltersChanged(search, "PLATFORM_SUPER_ADMIN", false) },
                    label = { Text("Super Admins Only") }
                )
                FilterChip(
                    selected = !showSecurityView && roleFilter == "ALL",
                    onClick = { onFiltersChanged(search, "ALL", false) },
                    label = { Text("All Accounts") }
                )
                FilterChip(
                    selected = showSecurityView,
                    onClick = { onFiltersChanged(search, roleFilter, true) },
                    label = { Text("Security Issues (${securityIssues.summary.recentSecurityAlertsCount})") }
                )
            }
        }

        if (showSecurityView) {
            LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                item {
                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth().padding(16.dp)) {
                            UsageStatChip("Security Alerts", "${securityIssues.summary.recentSecurityAlertsCount}", Modifier.weight(1f))
                            UsageStatChip("Suspended Users", "${securityIssues.summary.suspendedAccountsCount}", Modifier.weight(1f))
                            UsageStatChip("Admins No MFA", "${securityIssues.summary.adminsWithoutMfaCount}", Modifier.weight(1f))
                        }
                    }
                }
                item { Text("Recent Security Events & Blocked Escalations", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold) }
                if (securityIssues.alerts.isEmpty()) {
                    item { EmptyStateView("No security alerts", "Access denials, failed logins, and escalation blocks appear here.") }
                } else {
                    items(securityIssues.alerts, key = { it.id }) { alert ->
                        ActivityRowCard(alert)
                    }
                }
            }
        } else if (users.isEmpty()) {
            EmptyStateView("No platform accounts matched", "Try broadening your role filter or search query.")
        } else {
            LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(users, key = { it.id }) { u ->
                    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                        Row(
                            Modifier.fillMaxWidth().padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            ScholarisAvatar(name = u.displayName, modifier = Modifier.size(38.dp))
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Text(u.displayName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                Text("${u.email} · ${u.institutionName ?: "-"}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    StatusChip(u.roles.joinToString(), isPositive = u.roles.contains("PLATFORM_SUPER_ADMIN"))
                                    if (u.mfaEnabled) StatusChip("MFA ON", isPositive = true)
                                    if (!u.isActive) StatusChip("SUSPENDED", isError = true)
                                }
                            }
                            OutlinedButton(
                                onClick = { onToggleActive(u.id, u.isActive) },
                                shape = CircleShape
                            ) {
                                Text(if (u.isActive) "Suspend" else "Activate")
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PlatformAuditLogsSection(
    logs: List<PlatformActivityDto>,
    search: String,
    eventFilter: String,
    onFiltersChanged: (String, String) -> Unit
) {
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(
                value = search,
                onValueChange = { onFiltersChanged(it, eventFilter) },
                placeholder = { Text("Search actor email or event type...") },
                leadingIcon = { Icon(Icons.Default.Search, null) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            )
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    "ALL" to "All Events",
                    "SUPER_ADMIN_INSTITUTION_CREATED" to "Institution Created",
                    "SUPER_ADMIN_INSTITUTION_SUSPENDED" to "Suspended",
                    "SUPER_ADMIN_ADMIN_PROVISIONED" to "Admin Created",
                    "SUPER_ADMIN_SETTINGS_UPDATED" to "Settings Changed",
                    "RBAC_ACCESS_DENIED" to "Access Denied"
                ).forEach { (code, label) ->
                    FilterChip(
                        selected = eventFilter == code,
                        onClick = { onFiltersChanged(search, code) },
                        label = { Text(label) }
                    )
                }
            }
        }

        if (logs.isEmpty()) {
            EmptyStateView("No audit logs recorded", "Important platform events are logged automatically.")
        } else {
            LazyColumn(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(logs, key = { it.id }) { ev ->
                    ActivityRowCard(ev)
                }
            }
        }
    }
}

@Composable
private fun PlatformSettingsSection(
    settings: PlatformSettingsDto,
    onSave: (UpdatePlatformSettingsRequest) -> Unit
) {
    var platformName by remember(settings) { mutableStateOf(settings.platformName) }
    var supportEmail by remember(settings) { mutableStateOf(settings.supportEmail) }
    var maintenanceMode by remember(settings) { mutableStateOf(settings.maintenanceMode) }
    var allowSelfReg by remember(settings) { mutableStateOf(settings.allowUserSelfRegistration) }
    var requireEmailVerify by remember(settings) { mutableStateOf(settings.requireEmailVerification) }
    var enforceMfaAdmins by remember(settings) { mutableStateOf(settings.enforceMfaForAdmins) }
    var emailNotif by remember(settings) { mutableStateOf(settings.emailNotificationsEnabled) }
    var pushNotif by remember(settings) { mutableStateOf(settings.pushNotificationsEnabled) }
    var instRegMode by remember(settings) { mutableStateOf(settings.institutionRegistrationMode) }
    var defaultPlan by remember(settings) { mutableStateOf(settings.defaultSubscriptionPlan) }
    var paidSubs by remember(settings) { mutableStateOf(settings.paidSubscriptionsEnabled) }
    var banner by remember(settings) { mutableStateOf(settings.globalAnnouncementBanner.orEmpty()) }

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Platform Configuration", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(value = platformName, onValueChange = { platformName = it }, label = { Text("Platform Name") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = supportEmail, onValueChange = { supportEmail = it }, label = { Text("Support Email") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    OutlinedTextField(value = banner, onValueChange = { banner = it }, label = { Text("Global Announcement Banner") }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp))
                    SettingSwitchRow("Maintenance Mode", maintenanceMode) { maintenanceMode = it }
                }
            }
        }

        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Registration & Institution Policies", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    SettingSwitchRow("Allow User Self-Registration", allowSelfReg) { allowSelfReg = it }
                    SettingSwitchRow("Require Email Verification", requireEmailVerify) { requireEmailVerify = it }
                    Text("Institution Registration Policy", style = MaterialTheme.typography.labelMedium)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("OPEN", "APPROVAL_REQUIRED", "INVITE_ONLY").forEach { mode ->
                            FilterChip(selected = instRegMode == mode, onClick = { instRegMode = mode }, label = { Text(mode) })
                        }
                    }
                }
            }
        }

        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Security, Notifications & Subscriptions", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    SettingSwitchRow("Enforce MFA Policy for School Admins", enforceMfaAdmins) { enforceMfaAdmins = it }
                    SettingSwitchRow("Global Email Notifications", emailNotif) { emailNotif = it }
                    SettingSwitchRow("Global Push Notifications", pushNotif) { pushNotif = it }
                    SettingSwitchRow("Paid Subscriptions Enabled", paidSubs) { paidSubs = it }
                    Text("Default Institution Plan", style = MaterialTheme.typography.labelMedium)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("FREE", "STANDARD", "PRO", "ENTERPRISE").forEach { plan ->
                            FilterChip(selected = defaultPlan == plan, onClick = { defaultPlan = plan }, label = { Text(plan) })
                        }
                    }
                }
            }
        }

        item {
            Button(
                onClick = {
                    onSave(
                        UpdatePlatformSettingsRequest(
                            platformName = platformName.trim(),
                            supportEmail = supportEmail.trim(),
                            maintenanceMode = maintenanceMode,
                            allowUserSelfRegistration = allowSelfReg,
                            requireEmailVerification = requireEmailVerify,
                            enforceMfaForAdmins = enforceMfaAdmins,
                            emailNotificationsEnabled = emailNotif,
                            pushNotificationsEnabled = pushNotif,
                            globalAnnouncementBanner = banner.trim().ifBlank { null },
                            institutionRegistrationMode = instRegMode,
                            defaultSubscriptionPlan = defaultPlan,
                            paidSubscriptionsEnabled = paidSubs
                        )
                    )
                },
                modifier = Modifier.fillMaxWidth().height(50.dp),
                shape = CircleShape
            ) {
                Text("Save Platform Settings")
            }
        }
    }
}

@Composable
private fun SettingSwitchRow(title: String, checked: Boolean, onChanged: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChanged)
    }
}

@Composable
private fun ActivityRowCard(act: PlatformActivityDto) {
    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(act.eventType.replace('_', ' '), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                StatusChip(act.institutionName)
            }
            Text(
                "${act.actorEmail ?: "System"} · ${formatFriendlyDateTime(act.createdAt)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun CreateInstitutionDialog(
    onDismiss: () -> Unit,
    onCreate: (String, String, String, String, String, String, String, String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var slug by remember { mutableStateOf("") }
    var domain by remember { mutableStateOf("") }
    var contactEmail by remember { mutableStateOf("") }
    var plan by remember { mutableStateOf("STANDARD") }
    var adminName by remember { mutableStateOf("") }
    var adminEmail by remember { mutableStateOf("") }
    var adminPass by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Register New Institution") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.verticalScroll(rememberScrollState())) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Institution Name *") }, shape = RoundedCornerShape(12.dp))
                OutlinedTextField(value = slug, onValueChange = { slug = it }, label = { Text("Slug * (e.g. oxford-high)") }, shape = RoundedCornerShape(12.dp))
                OutlinedTextField(value = domain, onValueChange = { domain = it }, label = { Text("Domain (optional)") }, shape = RoundedCornerShape(12.dp))
                OutlinedTextField(value = contactEmail, onValueChange = { contactEmail = it }, label = { Text("Contact Email (optional)") }, shape = RoundedCornerShape(12.dp))
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("FREE", "STANDARD", "PRO", "ENTERPRISE").forEach { p ->
                        FilterChip(selected = plan == p, onClick = { plan = p }, label = { Text(p) })
                    }
                }
                HorizontalDivider(Modifier.padding(vertical = 4.dp))
                Text("Initial School Admin (optional)", style = MaterialTheme.typography.labelMedium)
                OutlinedTextField(value = adminName, onValueChange = { adminName = it }, label = { Text("Admin Name") }, shape = RoundedCornerShape(12.dp))
                OutlinedTextField(value = adminEmail, onValueChange = { adminEmail = it }, label = { Text("Admin Email") }, shape = RoundedCornerShape(12.dp))
                OutlinedTextField(value = adminPass, onValueChange = { adminPass = it }, label = { Text("Admin Password (10+ chars)") }, shape = RoundedCornerShape(12.dp))
            }
        },
        confirmButton = {
            Button(
                onClick = { onCreate(name, slug, domain, contactEmail, plan, adminName, adminEmail, adminPass) },
                shape = CircleShape
            ) { Text("Register") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}

@Composable
private fun CreateSuperAdminDialog(
    onDismiss: () -> Unit,
    onCreate: (String, String, String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create Platform Super Admin") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Display Name") }, shape = RoundedCornerShape(12.dp))
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, shape = RoundedCornerShape(12.dp))
                OutlinedTextField(value = pass, onValueChange = { pass = it }, label = { Text("Password (10+ chars)") }, shape = RoundedCornerShape(12.dp))
            }
        },
        confirmButton = {
            Button(onClick = { onCreate(name, email, pass) }, shape = CircleShape) { Text("Create") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}

@Composable
private fun ReasonInputDialog(
    title: String,
    confirmLabel: String,
    onDismiss: () -> Unit,
    onConfirm: (String?) -> Unit
) {
    var reason by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            OutlinedTextField(
                value = reason,
                onValueChange = { reason = it },
                label = { Text("Reason (audit logged)") },
                shape = RoundedCornerShape(12.dp)
            )
        },
        confirmButton = {
            Button(onClick = { onConfirm(reason.trim().ifBlank { null }) }, shape = CircleShape) { Text(confirmLabel) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}
