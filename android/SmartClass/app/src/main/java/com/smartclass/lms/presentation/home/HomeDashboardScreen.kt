package com.smartclass.lms.presentation.home

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.automirrored.filled.Grading
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import com.smartclass.lms.R
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.local.StoredAccountSession
import com.smartclass.lms.presentation.auth.LegalInfoDialog
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import com.smartclass.lms.presentation.theme.SmartClassNavigationType
import com.smartclass.lms.presentation.theme.rememberSmartClassWindowInfo
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeDashboardScreen(
    session: StoredAccountSession,
    savedAccounts: List<StoredAccountSession>,
    uiState: HomeUiState,
    isOffline: Boolean,
    onRefresh: () -> Unit,
    onToggleTheme: () -> Unit = {},
    onOpenClass: (String) -> Unit,
    onJoinClass: (String) -> Unit,
    onOpenCreateClass: () -> Unit = {},
    onCreateClass: (String, String, String, String) -> Unit,
    onOpenCalendar: () -> Unit,
    onOpenTimetable: () -> Unit = {},
    onOpenTodo: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenSearch: () -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenParentPortal: () -> Unit = {},
    onOpenAdmin: () -> Unit,
    onOpenRolePermissions: () -> Unit = {},
    onOpenSettings: () -> Unit,
    onOpenHelp: () -> Unit,
    onOpenArchived: () -> Unit = {},
    onOpenOfflineFiles: () -> Unit = {},
    onOpenClassroomFolders: () -> Unit = {},
    onOpenJoinClass: () -> Unit = {},
    onOpenClassSettings: (String) -> Unit = {},
    onHideClass: (String) -> Unit = {},
    onReportClassAbuse: (String, String) -> Unit = { _, _ -> },
    onAddAnotherAccount: () -> Unit = {},
    onAcceptInvitation: (String) -> Unit = {},
    onDeclineInvitation: (String) -> Unit = {},
    onArchiveClass: (String) -> Unit = {},
    onUnenrollClass: (String) -> Unit = {},
    onSwitchAccount: (String) -> Unit,
    onTriggerSync: () -> Unit,
    onClearFeedback: () -> Unit,
    onSignOut: () -> Unit,
    onSelectDashboardRole: (DashboardRole) -> Unit = {},
    onSelectGuardianChild: (String) -> Unit = {},
    onSearchQueryChange: (String) -> Unit = {},
    onSearchFilterChange: (String) -> Unit = {},
    onClearSearch: () -> Unit = {},
    onOpenAssignment: (String, String) -> Unit = { cid, _ -> onOpenClass(cid) }
) {
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    val s = LocalAppStrings.current

    var showFabSheet by remember { mutableStateOf(false) }
    var showAccountDialog by remember { mutableStateOf(false) }
    var showJoinDialog by remember { mutableStateOf(false) }
    var showSchoolNoticeDialog by remember { mutableStateOf(false) }
    var showPrivacyPolicyDialog by remember { mutableStateOf(false) }
    var showTermsDialog by remember { mutableStateOf(false) }
    var showNotificationRationaleDialog by remember { mutableStateOf(false) }
    var askedNotifPerm by rememberSaveable { mutableStateOf(false) }

    val notifPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ -> }

    LaunchedEffect(Unit) {
        if (!askedNotifPerm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            askedNotifPerm = true
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                showNotificationRationaleDialog = true
            }
        }
    }

    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(uiState.actionFeedback) {
        uiState.actionFeedback?.let {
            snackbarHostState.showSnackbar(it)
            onClearFeedback()
        }
    }

    val activeRole = uiState.selectedRole
    val rolePalette = rememberRoleDashboardPalette(activeRole)
    val isTeacher = activeRole == DashboardRole.TEACHER
    val isAdmin = activeRole == DashboardRole.ADMIN
    val isGuardianOnly = activeRole == DashboardRole.GUARDIAN
    val isStudent = activeRole == DashboardRole.STUDENT
    val permsLoaded = uiState.effectivePermissions.isNotEmpty()
    val canCreateClass = isTeacher && (!permsLoaded || uiState.effectivePermissions.contains("classrooms.create"))
    val canJoinClass = isStudent && (!permsLoaded || uiState.effectivePermissions.contains("classrooms.join"))
    val canManagePermissions = isAdmin && (uiState.effectivePermissions.contains("permissions.manage") || !permsLoaded)

    val studentTodoCount = (uiState.studentDashboard?.upcomingAssignments?.size ?: 0) +
        (uiState.studentDashboard?.missingAssignments?.size ?: 0)
    val teacherReviewCount = uiState.teacherDashboard?.pendingReviewCount ?: 0
    val windowInfo = rememberSmartClassWindowInfo()

    val drawerBody: @Composable (closeDrawer: () -> Unit) -> Unit = { closeDrawer ->
        Column(
            modifier = Modifier
                .fillMaxHeight()
                .verticalScroll(rememberScrollState())
                .padding(bottom = 24.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Surface(
                    modifier = Modifier.size(38.dp),
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xFF1E293B)
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.ic_launcher_foreground),
                        contentDescription = "SmartClass",
                        modifier = Modifier.fillMaxSize().scale(1.32f)
                    )
                }
                Column(Modifier.weight(1f)) {
                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Smart") }
                            withStyle(SpanStyle(fontWeight = FontWeight.Normal, color = MaterialTheme.colorScheme.primary)) {
                                append("Class")
                            }
                        },
                        style = MaterialTheme.typography.titleLarge
                    )
                    Text(
                        text = session.email.ifBlank { session.displayName },
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Spacer(Modifier.height(8.dp))

            NavigationDrawerItem(
                label = { Text(if (isAdmin) "${s.roleAdmin} · ${s.institutionOverview}" else if (isGuardianOnly) s.parentPortal else s.classes) },
                selected = true,
                onClick = closeDrawer,
                icon = { Icon(Icons.Default.Home, contentDescription = "Dashboard") },
                colors = NavigationDrawerItemDefaults.colors(
                    selectedContainerColor = MaterialTheme.colorScheme.secondaryContainer,
                    selectedIconColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    selectedTextColor = MaterialTheme.colorScheme.onSecondaryContainer
                ),
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text(s.calendar) },
                selected = false,
                onClick = { closeDrawer(); onOpenCalendar() },
                icon = { Icon(Icons.Default.CalendarToday, contentDescription = s.calendar) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            if (!isGuardianOnly) {
                NavigationDrawerItem(
                    label = { Text(s.timetable) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenTimetable() },
                    icon = { Icon(Icons.Default.Schedule, contentDescription = s.timetable) },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
            }
            NavigationDrawerItem(
                label = { Text(s.notifications) },
                selected = false,
                onClick = { closeDrawer(); onOpenNotifications() },
                icon = { Icon(Icons.Default.NotificationsNone, contentDescription = s.notifications) },
                badge = {
                    if (uiState.unreadNotifications > 0) {
                        Badge { Text("${uiState.unreadNotifications}") }
                    }
                },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )

            val teachingCourses = if (isTeacher) uiState.courses.filter { it.myRole == "TEACHER" || it.myRole == "CO_TEACHER" } else emptyList()
            val enrolledCourses = if (isStudent) uiState.courses.filter { it.myRole != "TEACHER" && it.myRole != "CO_TEACHER" } else emptyList()

            if (isTeacher) {
                HorizontalDivider(
                    modifier = Modifier.padding(vertical = 8.dp),
                    color = MaterialTheme.colorScheme.outlineVariant
                )
                Text(
                    text = "Teaching",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 24.dp, vertical = 6.dp)
                )
                NavigationDrawerItem(
                    label = { Text(s.toReview) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenTodo() },
                    icon = { Icon(Icons.AutoMirrored.Filled.Grading, contentDescription = s.toReview) },
                    badge = {
                        if (teacherReviewCount > 0) {
                            Text(
                                "$teacherReviewCount",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
                teachingCourses.forEachIndexed { idx, c ->
                    val cTheme = classroomCourseTheme(c.id, c.subject, idx)
                    NavigationDrawerItem(
                        label = {
                            Column {
                                Text(c.name, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                c.section?.takeIf { it.isNotBlank() }?.let { sec ->
                                    Text(
                                        sec,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1
                                    )
                                }
                            }
                        },
                        selected = false,
                        onClick = { closeDrawer(); onOpenClass(c.id) },
                        icon = {
                            ScholarisAvatar(
                                name = c.name,
                                modifier = Modifier.size(28.dp),
                                containerColor = cTheme.primary,
                                contentColor = Color.White
                            )
                        },
                        modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                    )
                }
            }

            if (isStudent) {
                HorizontalDivider(
                    modifier = Modifier.padding(vertical = 8.dp),
                    color = MaterialTheme.colorScheme.outlineVariant
                )
                Text(
                    text = "Enrolled",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 24.dp, vertical = 6.dp)
                )
                val todoLabel = s.todo
                NavigationDrawerItem(
                    label = { Text(todoLabel) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenTodo() },
                    icon = { Icon(Icons.AutoMirrored.Filled.FactCheck, contentDescription = todoLabel) },
                    badge = {
                        if (studentTodoCount > 0) {
                            Text(
                                "$studentTodoCount",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
                enrolledCourses.forEachIndexed { idx, c ->
                    val cTheme = classroomCourseTheme(c.id, c.subject, idx)
                    NavigationDrawerItem(
                        label = {
                            Column {
                                Text(c.name, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                c.section?.takeIf { it.isNotBlank() }?.let { sec ->
                                    Text(
                                        sec,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1
                                    )
                                }
                            }
                        },
                        selected = false,
                        onClick = { closeDrawer(); onOpenClass(c.id) },
                        icon = {
                            ScholarisAvatar(
                                name = c.name,
                                modifier = Modifier.size(28.dp),
                                containerColor = cTheme.primary,
                                contentColor = Color.White
                            )
                        },
                        modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                    )
                }
            }

            HorizontalDivider(
                modifier = Modifier.padding(vertical = 8.dp),
                color = MaterialTheme.colorScheme.outlineVariant
            )

            if (isStudent || isTeacher) {
                NavigationDrawerItem(
                    label = { Text(s.offlineFiles) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenOfflineFiles() },
                    icon = { Icon(Icons.Default.OfflinePin, contentDescription = s.offlineFiles) },
                    badge = {
                        if (uiState.pendingSyncCount > 0) {
                            Badge { Text("${uiState.pendingSyncCount}") }
                        }
                    },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
                NavigationDrawerItem(
                    label = { Text(s.archivedClasses) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenArchived() },
                    icon = { Icon(Icons.Default.Inventory2, contentDescription = s.archivedClasses) },
                    badge = {
                        val hiddenOrArch = uiState.archivedCourses.size + uiState.hiddenCourseIds.size
                        if (hiddenOrArch > 0) {
                            Text(
                                "$hiddenOrArch",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
                NavigationDrawerItem(
                    label = { Text(s.classroomFolders) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenClassroomFolders() },
                    icon = { Icon(Icons.Default.FolderOpen, contentDescription = s.classroomFolders) },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
                NavigationDrawerItem(
                    label = { Text(s.analytics) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenAnalytics() },
                    icon = { Icon(Icons.Default.BarChart, contentDescription = s.analytics) },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
            }
            if (isGuardianOnly) {
                NavigationDrawerItem(
                    label = { Text(s.parentPortal) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenParentPortal() },
                    icon = { Icon(Icons.Default.FamilyRestroom, contentDescription = s.parentPortal) },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
            }
            if (isAdmin) {
                NavigationDrawerItem(
                    label = { Text("${s.adminConsole} & ${s.financials}") },
                    selected = false,
                    onClick = { closeDrawer(); onOpenAdmin() },
                    icon = { Icon(Icons.Default.AdminPanelSettings, contentDescription = s.adminConsole) },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
            }
            if (canManagePermissions) {
                NavigationDrawerItem(
                    label = { Text(s.permissions) },
                    selected = false,
                    onClick = { closeDrawer(); onOpenRolePermissions() },
                    icon = { Icon(Icons.Default.Tune, contentDescription = s.permissions) },
                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                )
            }
            NavigationDrawerItem(
                label = { Text(s.settings) },
                selected = false,
                onClick = { closeDrawer(); onOpenSettings() },
                icon = { Icon(Icons.Default.Settings, contentDescription = s.settings) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text(s.help) },
                selected = false,
                onClick = { closeDrawer(); onOpenHelp() },
                icon = { Icon(Icons.AutoMirrored.Filled.HelpOutline, contentDescription = s.help) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text(s.switchTheme) },
                selected = false,
                onClick = { closeDrawer(); onToggleTheme() },
                icon = { Icon(Icons.Default.Contrast, contentDescription = s.switchTheme) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            Spacer(Modifier.navigationBarsPadding())
        }
    }

    val homeScaffold: @Composable () -> Unit = {
        Scaffold(
            containerColor = rolePalette.screenBg,
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                Surface(
                    color = rolePalette.topBarBg,
                    shadowElevation = if (isAdmin || isTeacher || isGuardianOnly) 0.dp else 1.dp,
                    border = if (isAdmin || isTeacher || isGuardianOnly) BorderStroke(1.dp, rolePalette.cardBorder.copy(alpha = 0.65f)) else null
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 8.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            if (windowInfo.navigationType != SmartClassNavigationType.PERMANENT_DRAWER) {
                                IconButton(onClick = { scope.launch { drawerState.open() } }) {
                                    Icon(Icons.Default.Menu, contentDescription = "Open menu")
                                }
                                Spacer(Modifier.width(4.dp))
                            } else {
                                Spacer(Modifier.width(12.dp))
                            }
                            Text(
                                text = buildAnnotatedString {
                                    withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = rolePalette.textPrimary)) { append("Smart") }
                                    withStyle(SpanStyle(fontWeight = FontWeight.Normal, color = rolePalette.primary)) {
                                        append("Class")
                                    }
                                },
                                style = MaterialTheme.typography.titleLarge,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = onOpenSearch) {
                                Icon(
                                    Icons.Default.Search,
                                    contentDescription = s.search,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            IconButton(onClick = onOpenNotifications) {
                                BadgedBox(
                                    badge = {
                                        if (uiState.unreadNotifications > 0) {
                                            Badge { Text("${uiState.unreadNotifications}") }
                                        }
                                    }
                                ) {
                                    Icon(
                                        Icons.Default.NotificationsNone,
                                        contentDescription = s.notifications,
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            if (windowInfo.widthClass != com.smartclass.lms.presentation.theme.SmartClassWidthSizeClass.COMPACT) {
                                IconButton(onClick = onToggleTheme) {
                                    Icon(
                                        Icons.Default.Contrast,
                                        contentDescription = "Toggle theme",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            Spacer(Modifier.width(6.dp))
                            ScholarisAvatar(
                                name = session.displayName,
                                modifier = Modifier
                                    .padding(end = 8.dp)
                                    .size(36.dp)
                                    .clickable { showAccountDialog = true },
                                containerColor = MaterialTheme.colorScheme.secondary,
                                showGoogleRing = true
                            )
                        }
                    }
                }
            },
            floatingActionButton = {
                if (!isGuardianOnly && (canCreateClass || canJoinClass)) {
                    FloatingActionButton(
                        onClick = { showFabSheet = true },
                        shape = RoundedCornerShape(16.dp),
                        containerColor = rolePalette.fabBg,
                        contentColor = rolePalette.fabContent,
                        elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 3.dp)
                    ) {
                        Icon(Icons.Default.Add, contentDescription = "Join or create class", modifier = Modifier.size(26.dp))
                    }
                }
            }
        ) { padding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
            ) {
                OfflineSyncBanner(
                    isOffline = isOffline,
                    pendingSyncCount = uiState.pendingSyncCount,
                    onTriggerSync = onTriggerSync
                )

                when {
                    uiState.isLoading && uiState.courses.isEmpty() -> {
                        ShimmerClassCardList()
                    }

                    uiState.error != null && uiState.courses.isEmpty() -> {
                        ErrorStateView(uiState.error, onRetry = onRefresh)
                    }

                    else -> {
                        PullToRefreshBox(
                            isRefreshing = uiState.isLoading && uiState.courses.isNotEmpty(),
                            onRefresh = onRefresh,
                            modifier = Modifier.fillMaxSize()
                        ) {
                            ClassroomFeedList(
                                uiState = uiState,
                                displayName = session.displayName,
                                rolePalette = rolePalette,
                                gridColumns = windowInfo.gridColumns,
                                horizontalPadding = windowInfo.horizontalPadding,
                                isTeacher = isTeacher,
                                isAdmin = isAdmin,
                                isGuardianOnly = isGuardianOnly,
                                onOpenClass = onOpenClass,
                                onOpenAssignment = onOpenAssignment,
                                onOpenTodo = onOpenTodo,
                                onOpenAnalytics = onOpenAnalytics,
                                onOpenParentPortal = onOpenParentPortal,
                                onOpenNotifications = onOpenNotifications,
                                onOpenAdmin = onOpenAdmin,
                                onOpenRolePermissions = onOpenRolePermissions,
                                onSelectDashboardRole = onSelectDashboardRole,
                                onSelectGuardianChild = onSelectGuardianChild,
                                onSearchQueryChange = onSearchQueryChange,
                                onSearchFilterChange = onSearchFilterChange,
                                onClearSearch = onClearSearch,
                                onCopyCode = { code ->
                                    clipboard.setText(AnnotatedString(code))
                                    scope.launch { snackbarHostState.showSnackbar("Copied class code: $code") }
                                },
                                onJoinClick = { onOpenJoinClass() },
                                onAcceptInvitation = onAcceptInvitation,
                                onDeclineInvitation = onDeclineInvitation,
                                onArchiveClass = onArchiveClass,
                                onUnenrollClass = onUnenrollClass,
                                onEditClass = onOpenClassSettings,
                                onHideClass = onHideClass,
                                onReportAbuse = onReportClassAbuse,
                                onShareInvite = { course ->
                                    val code = course.classCode.orEmpty()
                                    val shareMsg = if (code.isNotBlank()) {
                                        "Join my class \"${course.name}\" on SmartClass!\nClass code: $code"
                                    } else {
                                        "Join \"${course.name}\" on SmartClass!"
                                    }
                                    val intent = Intent(Intent.ACTION_SEND).apply {
                                        type = "text/plain"
                                        putExtra(Intent.EXTRA_SUBJECT, "Join ${course.name}")
                                        putExtra(Intent.EXTRA_TEXT, shareMsg)
                                    }
                                    runCatching {
                                        context.startActivity(Intent.createChooser(intent, "Share class invite"))
                                    }
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    if (windowInfo.navigationType == SmartClassNavigationType.PERMANENT_DRAWER) {
        PermanentNavigationDrawer(
            drawerContent = {
                PermanentDrawerSheet(
                    drawerContainerColor = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.width(276.dp)
                ) {
                    drawerBody {}
                }
            }
        ) {
            homeScaffold()
        }
    } else {
        ModalNavigationDrawer(
            drawerState = drawerState,
            drawerContent = {
                ModalDrawerSheet(
                    drawerContainerColor = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.widthIn(max = 310.dp)
                ) {
                    drawerBody { scope.launch { drawerState.close() } }
                }
            }
        ) {
            if (windowInfo.navigationType == SmartClassNavigationType.NAVIGATION_RAIL) {
                Row(modifier = Modifier.fillMaxSize()) {
                    NavigationRail(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                        header = {
                            IconButton(onClick = { scope.launch { drawerState.open() } }) {
                                Icon(Icons.Default.Menu, contentDescription = "Open class list")
                            }
                        }
                    ) {
                        NavigationRailItem(
                            selected = true,
                            onClick = {},
                            icon = { Icon(Icons.Default.Home, contentDescription = stringResource(R.string.nav_classes)) },
                            label = { Text(stringResource(R.string.nav_classes)) }
                        )
                        NavigationRailItem(
                            selected = false,
                            onClick = onOpenCalendar,
                            icon = { Icon(Icons.Default.CalendarToday, contentDescription = stringResource(R.string.nav_calendar)) },
                            label = { Text(stringResource(R.string.nav_calendar)) }
                        )
                        if (isStudent || isTeacher) {
                            val todoLabel = stringResource(if (isTeacher) R.string.nav_to_review else R.string.nav_todo)
                            NavigationRailItem(
                                selected = false,
                                onClick = onOpenTodo,
                                icon = {
                                    Icon(
                                        if (isTeacher) Icons.AutoMirrored.Filled.Grading else Icons.AutoMirrored.Filled.FactCheck,
                                        contentDescription = todoLabel
                                    )
                                },
                                label = { Text(todoLabel) }
                            )
                            NavigationRailItem(
                                selected = false,
                                onClick = onOpenOfflineFiles,
                                icon = { Icon(Icons.Default.OfflinePin, contentDescription = stringResource(R.string.nav_offline_files)) },
                                label = { Text("Offline") }
                            )
                        }
                        if (isGuardianOnly) {
                            NavigationRailItem(
                                selected = false,
                                onClick = onOpenParentPortal,
                                icon = { Icon(Icons.Default.FamilyRestroom, contentDescription = "Parent Portal") },
                                label = { Text("Portal") }
                            )
                        }
                        if (isAdmin) {
                            NavigationRailItem(
                                selected = false,
                                onClick = onOpenAdmin,
                                icon = { Icon(Icons.Default.AdminPanelSettings, contentDescription = "Admin Console") },
                                label = { Text("Admin") }
                            )
                        }
                        NavigationRailItem(
                            selected = false,
                            onClick = onOpenSettings,
                            icon = { Icon(Icons.Default.Settings, contentDescription = stringResource(R.string.nav_settings)) },
                            label = { Text(stringResource(R.string.nav_settings)) }
                        )
                    }
                    Box(modifier = Modifier.weight(1f)) {
                        homeScaffold()
                    }
                }
            } else {
                homeScaffold()
            }
        }
    }

    if (showFabSheet) {
        ModalBottomSheet(onDismissRequest = { showFabSheet = false }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(start = 20.dp, end = 20.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (canJoinClass) {
                    ListItem(
                        headlineContent = { Text(stringResource(R.string.join_class), style = MaterialTheme.typography.titleMedium) },
                        leadingContent = { Icon(Icons.Default.GroupAdd, null, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                showFabSheet = false
                                onOpenJoinClass()
                            }
                    )
                }
                if (canCreateClass) {
                    ListItem(
                        headlineContent = { Text(stringResource(R.string.create_class), style = MaterialTheme.typography.titleMedium) },
                        leadingContent = { Icon(Icons.Default.AddCircleOutline, null, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                showFabSheet = false
                                showSchoolNoticeDialog = true
                            }
                    )
                }
            }
        }
    }

    if (showSchoolNoticeDialog) {
        var noticeAcknowledged by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { showSchoolNoticeDialog = false },
            title = {
                Text(
                    "Using SmartClass at a school with students?",
                    style = MaterialTheme.typography.headlineSmall
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text(
                        "If you are using SmartClass in a school setting with students, ensure your class follows institutional privacy and safety guidelines. You will be the primary teacher for this class.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { noticeAcknowledged = !noticeAcknowledged }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Checkbox(
                                checked = noticeAcknowledged,
                                onCheckedChange = { noticeAcknowledged = it }
                            )
                            Text(
                                "I've read and understand the above notice, and I'm not using SmartClass with a school account that restricts class creation.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showSchoolNoticeDialog = false
                        onOpenCreateClass()
                    },
                    enabled = noticeAcknowledged,
                    shape = CircleShape
                ) { Text("Continue") }
            },
            dismissButton = {
                TextButton(onClick = { showSchoolNoticeDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showJoinDialog) {
        var code by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showJoinDialog = false },
            title = { Text("Join class") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Ask your teacher for the class code, then enter it here.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = code,
                        onValueChange = { code = it },
                        label = { Text("Class code") },
                        placeholder = { Text("e.g. A7K9M2X4P8Q3") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (code.isNotBlank()) {
                            onJoinClass(code)
                            showJoinDialog = false
                        }
                    },
                    shape = CircleShape
                ) { Text("Join") }
            },
            dismissButton = {
                TextButton(onClick = { showJoinDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showAccountDialog) {
        AlertDialog(
            onDismissRequest = { showAccountDialog = false },
            title = {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        IconButton(onClick = { showAccountDialog = false }, modifier = Modifier.size(32.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "Close")
                        }
                        Text("Choose an account", style = MaterialTheme.typography.titleMedium)
                    }
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val accountsToShow = if (savedAccounts.isNotEmpty()) savedAccounts else listOf(session)
                    accountsToShow.forEach { acct ->
                        val isCurrent = acct.userId == session.userId
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(
                                    if (isCurrent) MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.45f)
                                    else Color.Transparent
                                )
                                .clickable {
                                    showAccountDialog = false
                                    if (!isCurrent) onSwitchAccount(acct.userId)
                                }
                                .padding(horizontal = 10.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            ScholarisAvatar(
                                name = acct.displayName,
                                modifier = Modifier.size(38.dp),
                                showGoogleRing = isCurrent
                            )
                            Column(Modifier.weight(1f)) {
                                Text(acct.displayName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                                Text(
                                    acct.email ?: acct.roles.joinToString(", "),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            if (isCurrent) StatusChip("Active", isPositive = true)
                        }
                    }

                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { showAccountDialog = false; onAddAnotherAccount() }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Default.PersonAddAlt1, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("Add another account", style = MaterialTheme.typography.bodyMedium)
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { showAccountDialog = false; onOpenSettings() }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Default.ManageAccounts, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("Manage privacy & device security", style = MaterialTheme.typography.bodyMedium)
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { showAccountDialog = false; onToggleTheme() }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.Default.Contrast, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("Switch Light / Dark theme", style = MaterialTheme.typography.bodyMedium)
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { showAccountDialog = false; onSignOut() }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Logout, null, tint = MaterialTheme.colorScheme.error)
                        Text(LocalAppStrings.current.signOut, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                    }

                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "Privacy Policy",
                            style = MaterialTheme.typography.labelSmall.copy(textDecoration = TextDecoration.Underline),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.clickable { showPrivacyPolicyDialog = true }
                        )
                        Text("  ·  ", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            "Terms of Service",
                            style = MaterialTheme.typography.labelSmall.copy(textDecoration = TextDecoration.Underline),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.clickable { showTermsDialog = true }
                        )
                    }
                }
            },
            confirmButton = {}
        )
    }

    if (showNotificationRationaleDialog) {
        AlertDialog(
            onDismissRequest = { showNotificationRationaleDialog = false },
            icon = {
                Icon(
                    Icons.Default.NotificationsNone,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.size(30.dp)
                )
            },
            title = {
                Text(
                    "Allow SmartClass to send you notifications?",
                    style = MaterialTheme.typography.titleLarge,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center
                )
            },
            text = {
                Text(
                    "Stay updated on class announcements, upcoming assignment deadlines, returned grades, and timed exam alerts. You can customize categories or enable Quiet Hours anytime in Settings.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showNotificationRationaleDialog = false
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }
                ) { Text("Allow", fontWeight = FontWeight.SemiBold) }
            },
            dismissButton = {
                TextButton(onClick = { showNotificationRationaleDialog = false }) {
                    Text("Don't allow")
                }
            }
        )
    }

    if (showPrivacyPolicyDialog) {
        LegalInfoDialog(
            title = "Privacy Policy & Data Protection",
            icon = Icons.Default.Policy,
            paragraphs = listOf(
                "1. Data Collection: SmartClass stores only profile, course membership, assignment, and grading records needed for classroom learning.",
                "2. Encrypted Communication: Data exchanged between your app and the server is protected with end-to-end session encryption and replay protection.",
                "3. Strict Class Isolation: Student records, private feedback, and submissions are scoped strictly to authorized members of your course.",
                "4. Screen & Token Security: Sign-in sessions are stored in protected device storage, and Selective Screen Guard shields sensitive sign-in and exam screens."
            ),
            onDismiss = { showPrivacyPolicyDialog = false }
        )
    }

    if (showTermsDialog) {
        LegalInfoDialog(
            title = "Terms of Service",
            icon = Icons.Default.Lock,
            paragraphs = listOf(
                "1. Authorized Use: Only access classes and materials provisioned for your institutional account.",
                "2. Audit Integrity: Submissions, exams, and grading updates are timestamped and securely logged."
            ),
            onDismiss = { showTermsDialog = false }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ClassroomFeedList(
    uiState: HomeUiState,
    displayName: String,
    rolePalette: RoleDashboardPalette,
    gridColumns: Int,
    horizontalPadding: androidx.compose.ui.unit.Dp,
    isTeacher: Boolean,
    isAdmin: Boolean,
    isGuardianOnly: Boolean,
    onOpenClass: (String) -> Unit,
    onOpenAssignment: (String, String) -> Unit,
    onOpenTodo: () -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenParentPortal: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenAdmin: () -> Unit,
    onOpenRolePermissions: () -> Unit = {},
    onSelectDashboardRole: (DashboardRole) -> Unit = {},
    onSelectGuardianChild: (String) -> Unit = {},
    onSearchQueryChange: (String) -> Unit = {},
    onSearchFilterChange: (String) -> Unit = {},
    onClearSearch: () -> Unit = {},
    onCopyCode: (String) -> Unit,
    onJoinClick: () -> Unit,
    onAcceptInvitation: (String) -> Unit,
    onDeclineInvitation: (String) -> Unit,
    onArchiveClass: (String) -> Unit,
    onUnenrollClass: (String) -> Unit,
    onEditClass: (String) -> Unit,
    onHideClass: (String) -> Unit,
    onReportAbuse: (String, String) -> Unit,
    onShareInvite: (CourseDto) -> Unit
) {
    var confirmArchiveCourse by remember { mutableStateOf<CourseDto?>(null) }
    var confirmUnenrollCourse by remember { mutableStateOf<CourseDto?>(null) }
    var reportAbuseCourse by remember { mutableStateOf<CourseDto?>(null) }
    var actionSheetCourse by remember { mutableStateOf<CourseDto?>(null) }
    val visibleCourses = remember(uiState.courses, uiState.hiddenCourseIds) {
        uiState.courses.filterNot { it.id in uiState.hiddenCourseIds }
    }
    val studentDueByCourse = remember(uiState.studentDashboard) {
        val sd = uiState.studentDashboard
        if (sd == null) emptyMap()
        else (sd.missingAssignments + sd.upcomingAssignments).groupBy { it.courseId }
    }
    val teacherDueByCourse = remember(uiState.teacherDashboard) {
        uiState.teacherDashboard?.upcomingDeadlines.orEmpty().groupBy { it.courseId }
    }

    LazyVerticalGrid(
        columns = GridCells.Fixed(gridColumns.coerceAtLeast(1)),
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = horizontalPadding, end = horizontalPadding, top = 16.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            RoleDashboardSwitcherRow(
                availableRoles = uiState.availableRoles,
                selectedRole = uiState.selectedRole,
                palette = rolePalette,
                onSelectRole = onSelectDashboardRole
            )
        }

        if (isAdmin) {
            if (uiState.adminDashboard != null) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    AdminRoleDashboardContent(
                        admin = uiState.adminDashboard,
                        palette = rolePalette,
                        searchQuery = uiState.searchQuery,
                        searchFilter = uiState.searchFilter,
                        isSearching = uiState.isSearching,
                        searchResult = uiState.adminSearchResult,
                        onSearchQueryChange = onSearchQueryChange,
                        onSearchFilterChange = onSearchFilterChange,
                        onClearSearch = onClearSearch,
                        onOpenAdmin = onOpenAdmin,
                        onOpenPermissions = onOpenRolePermissions
                    )
                }
            } else if (!uiState.isLoading) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Admin Dashboard", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text(
                                "Unable to load live institution metrics right now. You can still open the Admin Console or retry.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = onOpenAdmin, shape = RoundedCornerShape(10.dp)) {
                                    Text("Open Admin Console")
                                }
                                OutlinedButton(onClick = onOpenRolePermissions, shape = RoundedCornerShape(10.dp)) {
                                    Text("Permissions")
                                }
                            }
                        }
                    }
                }
            }
        }

        if (uiState.pendingInvitations.isNotEmpty() && !isGuardianOnly && !isAdmin) {
            items(
                items = uiState.pendingInvitations,
                key = { "inv_${it.id}" },
                span = { GridItemSpan(maxLineSpan) }
            ) { inv ->
                ScholarisCard(
                    modifier = Modifier.fillMaxWidth(),
                    containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f),
                    elevation = 1.dp
                ) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Invitation to join ${inv.course?.name ?: "class"}",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = buildString {
                                append("Role: ${inv.role.replace('_', ' ')}")
                                inv.inviter?.displayName?.let { append(" · Invited by $it") }
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onAcceptInvitation(inv.token) },
                                shape = CircleShape
                            ) { Text("Accept") }
                            OutlinedButton(
                                onClick = { onDeclineInvitation(inv.id) },
                                shape = CircleShape
                            ) { Text("Decline") }
                        }
                    }
                }
            }
        }

        if (isGuardianOnly) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                ParentRoleDashboardContent(
                    displayName = displayName,
                    dashboard = uiState.guardianDashboard,
                    selectedChildId = uiState.selectedChildId,
                    palette = rolePalette,
                    onSelectChild = onSelectGuardianChild,
                    onOpenParentPortal = onOpenParentPortal
                )
            }
        }

        if (isTeacher) {
            if (uiState.teacherDashboard != null) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    TeacherRoleDashboardContent(
                        displayName = displayName,
                        td = uiState.teacherDashboard,
                        palette = rolePalette,
                        searchQuery = uiState.searchQuery,
                        searchFilter = uiState.searchFilter,
                        isSearching = uiState.isSearching,
                        searchResult = uiState.teacherSearchResult,
                        onSearchQueryChange = onSearchQueryChange,
                        onSearchFilterChange = onSearchFilterChange,
                        onClearSearch = onClearSearch,
                        onOpenClass = onOpenClass,
                        onOpenAssignment = onOpenAssignment,
                        onOpenTodo = onOpenTodo
                    )
                }
            } else if (!uiState.isLoading) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 1.dp) {
                        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Teacher Workspace", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("Unable to load teacher summary right now. Pull down to retry.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        } else if (!isGuardianOnly && !isAdmin) {
            if (uiState.studentDashboard != null) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    StudentRoleDashboardContent(
                        displayName = displayName,
                        sd = uiState.studentDashboard,
                        palette = rolePalette,
                        onOpenClass = onOpenClass,
                        onOpenTodo = onOpenTodo,
                        onOpenAnalytics = onOpenAnalytics,
                        onOpenNotifications = onOpenNotifications
                    )
                }
            }
        }

        if (!isGuardianOnly && !isAdmin && visibleCourses.isEmpty()) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(32.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(64.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.primaryContainer),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.School,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(32.dp)
                            )
                        }
                        Text("No classes here yet", style = MaterialTheme.typography.titleMedium)
                        Text(
                            if (isTeacher) "Tap + to create your first class." else "Tap + to join a class with a class code.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center
                        )
                        if (!isTeacher) {
                            Button(onClick = onJoinClick, shape = CircleShape) {
                                Text("Join class")
                            }
                        }
                    }
                }
            }
        } else if (!isGuardianOnly && !isAdmin) {
            itemsIndexed(visibleCourses, key = { _, c -> c.id }) { idx, course ->
                val dueList = if (isTeacher) teacherDueByCourse[course.id].orEmpty() else studentDueByCourse[course.id].orEmpty()
                val canManageCourse = course.myRole == "TEACHER" || course.myRole == "CO_TEACHER"
                ClassroomCourseCard(
                    course = course,
                    colorIndex = idx,
                    dueAssignments = dueList,
                    canManage = canManageCourse,
                    onClick = { onOpenClass(course.id) },
                    onMoreActionsClick = { actionSheetCourse = course }
                )
            }
        }
    }

    actionSheetCourse?.let { target ->
        val canManageTarget = isAdmin || target.myRole == "TEACHER" || target.myRole == "CO_TEACHER"
        ModalBottomSheet(onDismissRequest = { actionSheetCourse = null }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (canManageTarget) {
                    ListItem(
                        headlineContent = { Text("Share invite link") },
                        leadingContent = { Icon(Icons.Default.Share, null) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                actionSheetCourse = null
                                onShareInvite(target)
                            }
                    )
                    target.classCode?.let { code ->
                        ListItem(
                            headlineContent = { Text("Copy class code ($code)") },
                            leadingContent = { Icon(Icons.Default.ContentCopy, null) },
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .clickable {
                                    actionSheetCourse = null
                                    onCopyCode(code)
                                }
                        )
                    }
                    ListItem(
                        headlineContent = { Text("Edit") },
                        leadingContent = { Icon(Icons.Default.Edit, null) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                actionSheetCourse = null
                                onEditClass(target.id)
                            }
                    )
                    ListItem(
                        headlineContent = { Text("Archive") },
                        leadingContent = { Icon(Icons.Default.Inventory2, null) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                actionSheetCourse = null
                                confirmArchiveCourse = target
                            }
                    )
                } else {
                    ListItem(
                        headlineContent = { Text("Hide") },
                        leadingContent = { Icon(Icons.Default.VisibilityOff, null) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                actionSheetCourse = null
                                onHideClass(target.id)
                            }
                    )
                    ListItem(
                        headlineContent = { Text("Unenroll") },
                        leadingContent = { Icon(Icons.AutoMirrored.Filled.Logout, null) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                actionSheetCourse = null
                                confirmUnenrollCourse = target
                            }
                    )
                    ListItem(
                        headlineContent = { Text("Report abuse", color = MaterialTheme.colorScheme.error) },
                        leadingContent = { Icon(Icons.Default.Flag, null, tint = MaterialTheme.colorScheme.error) },
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                actionSheetCourse = null
                                reportAbuseCourse = target
                            }
                    )
                }
            }
        }
    }

    reportAbuseCourse?.let { target ->
        var abuseReason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { reportAbuseCourse = null },
            icon = { Icon(Icons.Default.Flag, null, tint = MaterialTheme.colorScheme.error) },
            title = { Text("Report abuse for ${target.name}?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Reports are logged securely and escalated to your institution's administrators.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = abuseReason,
                        onValueChange = { abuseReason = it },
                        label = { Text("Reason / details") },
                        minLines = 2,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val cid = target.id
                        reportAbuseCourse = null
                        onReportAbuse(cid, abuseReason.ifBlank { "Reported abuse or policy violation" })
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    shape = CircleShape
                ) { Text("Report") }
            },
            dismissButton = { TextButton(onClick = { reportAbuseCourse = null }) { Text("Cancel") } }
        )
    }

    confirmArchiveCourse?.let { target ->
        AlertDialog(
            onDismissRequest = { confirmArchiveCourse = null },
            title = { Text("Archive ${target.name}?") },
            text = { Text("Archiving moves this class to Archived classes. Teachers and students will no longer see it on the active feed until restored.") },
            confirmButton = {
                Button(
                    onClick = {
                        val cid = target.id
                        confirmArchiveCourse = null
                        onArchiveClass(cid)
                    },
                    shape = CircleShape
                ) { Text("Archive") }
            },
            dismissButton = { TextButton(onClick = { confirmArchiveCourse = null }) { Text("Cancel") } }
        )
    }

    confirmUnenrollCourse?.let { target ->
        AlertDialog(
            onDismissRequest = { confirmUnenrollCourse = null },
            title = { Text("Unenroll from ${target.name}?") },
            text = { Text("You will be removed from this class. You can rejoin later with a valid class code.") },
            confirmButton = {
                Button(
                    onClick = {
                        val cid = target.id
                        confirmUnenrollCourse = null
                        onUnenrollClass(cid)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    shape = CircleShape
                ) { Text("Unenroll") }
            },
            dismissButton = { TextButton(onClick = { confirmUnenrollCourse = null }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun StudentThisWeekCard(
    sd: StudentDashboardDto,
    onOpenClass: (String) -> Unit,
    onOpenTodo: () -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenNotifications: () -> Unit
) {
    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    Text(
                        "Student Dashboard",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        "Attendance ${sd.attendanceOverview.attendanceRatePercent.toInt()}% · Progress ${sd.academicProgress.completionRatePercent.toInt()}% · Avg ${sd.academicProgress.averageScorePercent}%",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    TextButton(
                        onClick = onOpenAnalytics,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)
                    ) { Text("Progress") }
                    TextButton(
                        onClick = onOpenTodo,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)
                    ) { Text("To-do") }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                StatusChip("${sd.classes.size} classes", mono = true)
                StatusChip("${sd.pendingSubmissions.size} pending", mono = true)
                if (sd.missingAssignments.isNotEmpty()) {
                    StatusChip("${sd.missingAssignments.size} missing", isError = true, mono = true)
                }
                if (sd.unreadNotifications > 0) {
                    Box(modifier = Modifier.clickable { onOpenNotifications() }) {
                        StatusChip(
                            "${sd.unreadNotifications} alerts",
                            isWarning = true,
                            mono = true
                        )
                    }
                }
            }

            if (sd.subjects.isNotEmpty()) {
                Text(
                    "Subjects: ${sd.subjects.joinToString(" · ")}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            if (sd.upcomingClasses.isNotEmpty()) {
                val nextSlot = sd.upcomingClasses.first()
                Text(
                    "Next class: ${nextSlot.courseName} (${nextSlot.startTime}–${nextSlot.endTime}${nextSlot.room?.let { " · $it" }.orEmpty()})",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.secondary
                )
            }

            if (sd.recentGrades.isNotEmpty()) {
                val g = sd.recentGrades.first()
                Text(
                    "Recent mark: ${g.assignmentTitle ?: "Assignment"} · ${g.earnedPoints ?: "-"} / ${g.possiblePoints?.toInt() ?: "-"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = LocalScholarisColors.current.success,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            val previewItems = (sd.missingAssignments + sd.upcomingAssignments).take(2)
            previewItems.forEach { a ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { onOpenClass(a.courseId) }
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        Icons.AutoMirrored.Filled.Assignment,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.secondary,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = a.title,
                        style = MaterialTheme.typography.bodyMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = formatFriendlyDue(a.dueAt),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
private fun TeacherToReviewBannerCard(
    td: TeacherDashboardDto,
    onOpenClass: (String) -> Unit,
    onOpenTodo: () -> Unit
) {
    ScholarisCard(
        modifier = Modifier.fillMaxWidth(),
        containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f),
        elevation = 1.dp
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.AutoMirrored.Filled.Grading, null, tint = MaterialTheme.colorScheme.primary)
                    Column {
                        Text(
                            "${td.pendingReviewCount} submissions to review",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            "${td.totalAssignedStudents} students · Attendance ${td.attendanceOverview.attendanceRatePercent}% · Avg ${td.studentPerformanceOverview.averagePercent}%",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                TextButton(
                    onClick = onOpenTodo,
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)
                ) {
                    Text("To review")
                }
            }

            if (td.upcomingClasses.isNotEmpty()) {
                val nextSlot = td.upcomingClasses.first()
                Text(
                    "Next class: ${nextSlot.courseName} (${nextSlot.startTime}–${nextSlot.endTime}${nextSlot.room?.let { " · $it" }.orEmpty()})",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary
                )
            }

            td.submissionsToGrade.take(2).forEach { item ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { onOpenClass(item.courseId) }
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        "${item.studentName ?: "Student"} · ${item.assignmentTitle ?: "Assignment"}",
                        style = MaterialTheme.typography.bodySmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    StatusChip("Review", isWarning = true)
                }
            }
        }
    }
}

@Composable
private fun ClassroomCourseCard(
    course: CourseDto,
    colorIndex: Int,
    dueAssignments: List<AssignmentDto>,
    canManage: Boolean,
    onClick: () -> Unit,
    onMoreActionsClick: () -> Unit
) {
    val theme = classroomCourseTheme(course.id, course.subject, colorIndex)

    ScholarisCard(
        modifier = Modifier.fillMaxWidth(),
        elevation = 2.dp,
        onClick = onClick
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.fillMaxWidth()) {
                // Header banner with bespoke academic artwork
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 118.dp)
                ) {
                    CourseBannerArtwork(
                        theme = theme,
                        modifier = Modifier.matchParentSize()
                    )
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(start = 16.dp, end = 8.dp, top = 14.dp, bottom = 14.dp),
                        verticalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = course.name,
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Medium,
                                    color = Color.White,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val secSub = listOfNotNull(course.section, course.subject)
                                    .filter { it.isNotBlank() }
                                    .joinToString(" · ")
                                if (secSub.isNotBlank()) {
                                    Text(
                                        text = secSub,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = Color.White.copy(alpha = 0.90f),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }

                            IconButton(onClick = onMoreActionsClick) {
                                Icon(
                                    Icons.Default.MoreVert,
                                    contentDescription = "Class actions",
                                    tint = Color.White
                                )
                            }
                        }

                        Spacer(Modifier.height(16.dp))

                        val bottomMeta = if (canManage) {
                            "${course.studentCount} ${if (course.studentCount == 1) "student" else "students"}"
                        } else {
                            course.ownerName ?: course.room?.let { "Room $it" } ?: "Classroom"
                        }
                        Text(
                            text = bottomMeta,
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.88f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                // Clean Google Classroom card footer matching modern sleek layout
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    if (dueAssignments.isEmpty()) {
                        Text(
                            text = "No work due soon",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    } else {
                        dueAssignments.take(2).forEach { item ->
                            Text(
                                text = "${formatFriendlyDue(item.dueAt)} – ${item.title}",
                                style = MaterialTheme.typography.bodySmall,
                                color = if (item.mySubmissionStatus == "MISSING") MaterialTheme.colorScheme.error
                                else MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminBannerCard(
    admin: AdminDashboardDto,
    onOpenAdmin: () -> Unit
) {
    ScholarisCard(
        modifier = Modifier.fillMaxWidth(),
        containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f),
        elevation = 1.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f)) {
                Text("Institution Admin", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    "${admin.activeUsers}/${admin.totalUsers} users · ${admin.activeCourses} active classes",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            FilledTonalButton(onClick = onOpenAdmin, shape = CircleShape) {
                Text("Console")
            }
        }
    }
}

@Composable
private fun GuardianSummaryCard(gs: GuardianSummaryDto, onClick: () -> Unit = {}) {
    ScholarisCard(modifier = Modifier.fillMaxWidth(), elevation = 2.dp, onClick = onClick) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                ScholarisAvatar(name = gs.studentName ?: "Student", modifier = Modifier.size(38.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        gs.studentName ?: "Linked Student",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        "Guardian Summary",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                if (gs.missingWork.isNotEmpty()) {
                    StatusChip("${gs.missingWork.size} missing", isError = true)
                } else {
                    StatusChip("On track", isPositive = true)
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "Missing: ${gs.missingWork.size}",
                    style = MaterialTheme.typography.labelMedium,
                    color = if (gs.missingWork.isNotEmpty()) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    "Upcoming: ${gs.upcomingDeadlines.size}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.secondary
                )
                Text(
                    "Activity: ${gs.recentClassActivity.size}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
