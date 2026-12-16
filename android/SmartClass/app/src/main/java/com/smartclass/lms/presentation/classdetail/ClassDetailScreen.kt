package com.smartclass.lms.presentation.classdetail

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import com.smartclass.lms.R
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.AdaptiveContentBox
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import com.smartclass.lms.presentation.theme.SmartClassWidthSizeClass
import com.smartclass.lms.presentation.theme.rememberSmartClassWindowInfo
import com.smartclass.lms.util.SecurityIntegrityChecker
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClassDetailScreen(
    courseId: String,
    uiState: ClassDetailUiState,
    isTeacher: Boolean,
    onBack: () -> Unit,
    onOpenAssignment: (String) -> Unit,
    onOpenSubmissionsForGrading: (String) -> Unit,
    onOpenCreateAssignment: (String) -> Unit,
    onOpenExams: () -> Unit,
    onOpenAttendance: () -> Unit,
    onOpenClassAnalytics: () -> Unit,
    onOpenSettings: () -> Unit,
    onOpenEditAssignment: (String) -> Unit = {},
    viewModel: ClassDetailViewModel
) {
    LaunchedEffect(courseId) { viewModel.loadClass(courseId) }

    var selectedTab by remember { mutableIntStateOf(0) } // 0=Stream, 1=Classwork, 2=People, 3=Grades
    var showOverflow by remember { mutableStateOf(false) }
    var showClassInfoDialog by remember { mutableStateOf(false) }
    var showCreateSheet by remember { mutableStateOf(false) }
    var showReuseDialog by remember { mutableStateOf(false) }
    var showTopicDialog by remember { mutableStateOf(false) }
    var showArchiveConfirm by remember { mutableStateOf(false) }
    var showUnenrollConfirm by remember { mutableStateOf(false) }

    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val windowInfo = rememberSmartClassWindowInfo()
    val useTopTabs = windowInfo.widthClass != SmartClassWidthSizeClass.COMPACT

    LaunchedEffect(uiState.feedbackMessage) {
        uiState.feedbackMessage?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearFeedback()
        }
    }

    val course = uiState.course
    val courseTheme = remember(course?.id, course?.subject) {
        classroomCourseTheme(course?.id ?: courseId, course?.subject)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(
                color = MaterialTheme.colorScheme.background
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 6.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.weight(1f)
                    ) {
                        IconButton(
                            onClick = {
                                if (selectedTab == 3) selectedTab = 0 else onBack()
                            }
                        ) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (selectedTab == 3) "Grades" else (course?.name ?: "Class"),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            val subtitleText = if (selectedTab == 3) course?.name else course?.section
                            subtitleText?.takeIf { it.isNotBlank() }?.let { sec ->
                                Text(
                                    text = sec,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        course?.meetingLink?.takeIf { it.isNotBlank() }?.let { url ->
                            IconButton(onClick = {
                                SecurityIntegrityChecker.safeOpenExternalUrl(context, url)
                            }) {
                                Icon(
                                    Icons.Default.Videocam,
                                    contentDescription = "Join video meeting",
                                    tint = courseTheme.primary
                                )
                            }
                        }
                        if (useTopTabs) {
                            IconButton(onClick = { selectedTab = if (selectedTab == 3) 0 else 3 }) {
                                Icon(
                                    Icons.Default.Grade,
                                    contentDescription = "Grades",
                                    tint = if (selectedTab == 3) courseTheme.primary else MaterialTheme.colorScheme.onSurface
                                )
                            }
                            IconButton(onClick = { showClassInfoDialog = true }) {
                                Icon(Icons.Default.Info, contentDescription = "Class info")
                            }
                            if (isTeacher) {
                                IconButton(onClick = onOpenSettings) {
                                    Icon(Icons.Default.Settings, contentDescription = "Class settings")
                                }
                            }
                        }
                        Box {
                            IconButton(onClick = { showOverflow = true }) {
                                Icon(Icons.Default.MoreVert, contentDescription = "Class options")
                            }
                            DropdownMenu(expanded = showOverflow, onDismissRequest = { showOverflow = false }) {
                                DropdownMenuItem(
                                    text = { Text("Class Info & Code") },
                                    leadingIcon = { Icon(Icons.Default.Info, null) },
                                    onClick = { showOverflow = false; showClassInfoDialog = true }
                                )
                                DropdownMenuItem(
                                    text = { Text("Class Grades") },
                                    leadingIcon = { Icon(Icons.Default.Grade, null) },
                                    onClick = { showOverflow = false; selectedTab = 3 }
                                )
                                DropdownMenuItem(
                                    text = { Text("Exams & Quizzes") },
                                    leadingIcon = { Icon(Icons.Default.Quiz, null) },
                                    onClick = { showOverflow = false; onOpenExams() }
                                )
                                DropdownMenuItem(
                                    text = { Text("Attendance") },
                                    leadingIcon = { Icon(Icons.AutoMirrored.Filled.FactCheck, null) },
                                    onClick = { showOverflow = false; onOpenAttendance() }
                                )
                                if (isTeacher) {
                                    DropdownMenuItem(
                                        text = { Text("Class Settings") },
                                        leadingIcon = { Icon(Icons.Default.Settings, null) },
                                        onClick = { showOverflow = false; onOpenSettings() }
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Class Analytics") },
                                        leadingIcon = { Icon(Icons.Default.BarChart, null) },
                                        onClick = { showOverflow = false; onOpenClassAnalytics() }
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Archive class") },
                                        leadingIcon = { Icon(Icons.Default.Inventory2, null) },
                                        onClick = { showOverflow = false; showArchiveConfirm = true }
                                    )
                                } else {
                                    DropdownMenuItem(
                                        text = { Text("Unenroll from class", color = MaterialTheme.colorScheme.error) },
                                        leadingIcon = { Icon(Icons.AutoMirrored.Filled.Logout, null, tint = MaterialTheme.colorScheme.error) },
                                        onClick = { showOverflow = false; showUnenrollConfirm = true }
                                    )
                                }
                                DropdownMenuItem(
                                    text = { Text("Refresh") },
                                    leadingIcon = { Icon(Icons.Default.Refresh, null) },
                                    onClick = { showOverflow = false; viewModel.loadClass(courseId) }
                                )
                            }
                        }
                    }
                }
            }
        },
        floatingActionButton = {
            if (isTeacher && selectedTab == 1) {
                FloatingActionButton(
                    onClick = { showCreateSheet = true },
                    shape = RoundedCornerShape(16.dp),
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Create classwork")
                }
            }
        },
        bottomBar = {
            if (!useTopTabs) {
                val navColors = NavigationBarItemDefaults.colors(
                    selectedIconColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    selectedTextColor = MaterialTheme.colorScheme.onSurface,
                    indicatorColor = MaterialTheme.colorScheme.secondaryContainer,
                    unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                    unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant
                )
                NavigationBar(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    tonalElevation = 0.dp
                ) {
                    val streamLabel = stringResource(R.string.tab_stream)
                    val classworkLabel = stringResource(R.string.tab_classwork)
                    val peopleLabel = stringResource(R.string.tab_people)
                    NavigationBarItem(
                        selected = selectedTab == 0,
                        onClick = { selectedTab = 0 },
                        icon = { Icon(Icons.Default.DynamicFeed, contentDescription = streamLabel) },
                        label = { Text(streamLabel) },
                        colors = navColors
                    )
                    NavigationBarItem(
                        selected = selectedTab == 1,
                        onClick = { selectedTab = 1 },
                        icon = { Icon(Icons.AutoMirrored.Filled.Assignment, contentDescription = classworkLabel) },
                        label = { Text(classworkLabel) },
                        colors = navColors
                    )
                    NavigationBarItem(
                        selected = selectedTab == 2,
                        onClick = { selectedTab = 2 },
                        icon = { Icon(Icons.Default.People, contentDescription = peopleLabel) },
                        label = { Text(peopleLabel) },
                        colors = navColors
                    )
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            if (useTopTabs) {
                PrimaryTabRow(
                    selectedTabIndex = selectedTab,
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = courseTheme.primary
                ) {
                    val tabTitles = listOf(
                        stringResource(R.string.tab_stream),
                        stringResource(R.string.tab_classwork),
                        stringResource(R.string.tab_people),
                        stringResource(R.string.tab_grades)
                    )
                    tabTitles.forEachIndexed { idx, label ->
                        Tab(
                            selected = selectedTab == idx,
                            onClick = { selectedTab = idx },
                            text = { Text(label, maxLines = 1) }
                        )
                    }
                }
            }

            AdaptiveContentBox(
                maxWidth = windowInfo.contentMaxWidth,
                modifier = Modifier.weight(1f)
            ) {
                if (uiState.isLoading && course == null) {
                    LoadingView("Loading class...")
                } else {
                    PullToRefreshBox(
                        isRefreshing = uiState.isLoading && course != null,
                        onRefresh = { viewModel.loadClass(courseId) },
                        modifier = Modifier.fillMaxSize()
                    ) {
                        when (selectedTab) {
                            0 -> StreamTab(
                                uiState = uiState,
                                courseTheme = courseTheme,
                                isTeacher = isTeacher,
                                onOpenItem = { item ->
                                    if (isTeacher && item.type != "MATERIAL") onOpenSubmissionsForGrading(item.id)
                                    else onOpenAssignment(item.id)
                                },
                                onShowInfo = { showClassInfoDialog = true },
                                viewModel = viewModel
                            )
                            1 -> ClassworkTab(
                                uiState = uiState,
                                courseTheme = courseTheme,
                                isTeacher = isTeacher,
                                onOpenItem = { item ->
                                    if (isTeacher && item.type != "MATERIAL") onOpenSubmissionsForGrading(item.id)
                                    else onOpenAssignment(item.id)
                                },
                                onOpenAssignmentDetail = onOpenAssignment,
                                onOpenSubmissionsForGrading = onOpenSubmissionsForGrading,
                                onOpenEditAssignment = onOpenEditAssignment,
                                viewModel = viewModel
                            )
                            2 -> PeopleTab(uiState, courseTheme, isTeacher, viewModel)
                            3 -> GradesTab(uiState, courseTheme, isTeacher, onOpenSubmissionsForGrading, viewModel)
                        }
                    }
                }
            }
        }
    }

    if (showClassInfoDialog && course != null) {
        AlertDialog(
            onDismissRequest = { showClassInfoDialog = false },
            title = { Text(course.name) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    course.section?.takeIf { it.isNotBlank() }?.let { Text("Section: $it") }
                    course.subject?.takeIf { it.isNotBlank() }?.let { Text("Subject: $it") }
                    course.room?.takeIf { it.isNotBlank() }?.let { Text("Room: $it") }
                    course.ownerName?.takeIf { it.isNotBlank() }?.let { Text("Instructor: $it") }
                    course.description?.takeIf { it.isNotBlank() }?.let {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        Text(it, style = MaterialTheme.typography.bodySmall)
                    }
                    course.classCode?.takeIf { it.isNotBlank() }?.let { code ->
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        Row(
                            Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text("Class code", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    code,
                                    style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                                    color = courseTheme.primary
                                )
                            }
                            TextButton(onClick = {
                                clipboard.setText(AnnotatedString(code))
                                showClassInfoDialog = false
                            }) { Text("Copy") }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showClassInfoDialog = false }) { Text("Close") }
            }
        )
    }

    if (showCreateSheet) {
        ModalBottomSheet(onDismissRequest = { showCreateSheet = false }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 20.dp, end = 20.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    "Create",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(bottom = 6.dp)
                )
                CreateOptionRow("Assignment", Icons.AutoMirrored.Filled.Assignment, courseTheme.primary) {
                    showCreateSheet = false; onOpenCreateAssignment("ASSIGNMENT")
                }
                CreateOptionRow("Quiz assignment", Icons.Default.Quiz, courseTheme.primary) {
                    showCreateSheet = false; onOpenCreateAssignment("QUIZ")
                }
                CreateOptionRow("Question", Icons.AutoMirrored.Filled.HelpOutline, courseTheme.primary) {
                    showCreateSheet = false; onOpenCreateAssignment("QUESTION")
                }
                CreateOptionRow("Material", Icons.AutoMirrored.Filled.MenuBook, courseTheme.primary) {
                    showCreateSheet = false; onOpenCreateAssignment("MATERIAL")
                }
                HorizontalDivider(modifier = Modifier.padding(vertical = 6.dp), color = MaterialTheme.colorScheme.outlineVariant)
                CreateOptionRow("Reuse post", Icons.Default.Repeat, MaterialTheme.colorScheme.onSurfaceVariant) {
                    showCreateSheet = false; showReuseDialog = true
                }
                CreateOptionRow("Topic", Icons.Default.FolderOpen, MaterialTheme.colorScheme.onSurfaceVariant) {
                    showCreateSheet = false; showTopicDialog = true
                }
            }
        }
    }

    if (showReuseDialog) {
        AlertDialog(
            onDismissRequest = { showReuseDialog = false },
            title = { Text("Reuse post") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (uiState.classwork.isEmpty()) {
                        Text("No prior classwork items to reuse.")
                    } else {
                        uiState.classwork.take(10).forEach { src ->
                            OutlinedButton(
                                onClick = { showReuseDialog = false; viewModel.reuseClassworkPost(src.id) },
                                modifier = Modifier.fillMaxWidth(),
                                shape = CircleShape
                            ) { Text("${src.title} (${src.type})") }
                        }
                    }
                }
            },
            confirmButton = {},
            dismissButton = { TextButton(onClick = { showReuseDialog = false }) { Text("Close") } }
        )
    }

    if (showTopicDialog) {
        var topicName by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showTopicDialog = false },
            title = { Text("Add topic") },
            text = {
                OutlinedTextField(
                    value = topicName,
                    onValueChange = { topicName = it },
                    label = { Text("Topic name") },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (topicName.isNotBlank()) {
                            showTopicDialog = false
                            viewModel.createTopic(topicName)
                        }
                    },
                    shape = CircleShape
                ) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showTopicDialog = false }) { Text("Cancel") } }
        )
    }

    if (showArchiveConfirm) {
        AlertDialog(
            onDismissRequest = { showArchiveConfirm = false },
            title = { Text("Archive ${course?.name ?: "class"}?") },
            text = { Text("This moves the class into Archived classes. You can restore it anytime from Archived classes in the main menu.") },
            confirmButton = {
                Button(
                    onClick = {
                        showArchiveConfirm = false
                        viewModel.archiveClass { onBack() }
                    },
                    shape = CircleShape
                ) { Text("Archive") }
            },
            dismissButton = { TextButton(onClick = { showArchiveConfirm = false }) { Text("Cancel") } }
        )
    }

    if (uiState.activeMediaTarget != null) {
        InAppMediaPlayerDialog(
            target = uiState.activeMediaTarget,
            onDownloadExternally = {
                viewModel.downloadAttachmentExternally(uiState.activeMediaTarget.fileId, uiState.activeMediaTarget.title)
                viewModel.dismissMediaPlayer()
            },
            onDismiss = { viewModel.dismissMediaPlayer() }
        )
    }

    if (showUnenrollConfirm) {
        AlertDialog(
            onDismissRequest = { showUnenrollConfirm = false },
            title = { Text("Unenroll from ${course?.name ?: "class"}?") },
            text = { Text("You will be removed from this class.") },
            confirmButton = {
                Button(
                    onClick = {
                        showUnenrollConfirm = false
                        viewModel.unenrollFromClass { onBack() }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    shape = CircleShape
                ) { Text("Unenroll") }
            },
            dismissButton = { TextButton(onClick = { showUnenrollConfirm = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun CreateOptionRow(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    tint: Color,
    onClick: () -> Unit
) {
    ListItem(
        headlineContent = { Text(label) },
        leadingContent = { Icon(icon, null, tint = tint) },
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StreamTab(
    uiState: ClassDetailUiState,
    courseTheme: CourseVisualTheme,
    isTeacher: Boolean,
    onOpenItem: (AssignmentDto) -> Unit,
    onShowInfo: () -> Unit,
    viewModel: ClassDetailViewModel
) {
    val context = LocalContext.current
    var draftText by remember { mutableStateOf("") }
    var isImportant by remember { mutableStateOf(false) }
    var isPinned by remember { mutableStateOf(false) }
    var scheduledAt by remember { mutableStateOf("") }
    var showSchedulePicker by remember { mutableStateOf(false) }
    var composerExpanded by remember { mutableStateOf(false) }
    var attachedUris by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var editingAnnouncement by remember { mutableStateOf<AnnouncementDto?>(null) }
    var showRepostDialog by remember { mutableStateOf(false) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri?.let { attachedUris = attachedUris + it }
    }

    val course = uiState.course
    val classPerms = course?.settings?.classroomPermissions
    val permsLoaded = uiState.effectivePermissions.isNotEmpty()
    val canPost = isTeacher || (
        course?.streamPermission == "STUDENTS_CAN_POST" &&
            !course.isMuted &&
            classPerms?.groupMessaging != false &&
            classPerms?.classroomDiscussions != false &&
            classPerms?.discussionParticipation != false &&
            (!permsLoaded || "messages.post" in uiState.effectivePermissions)
        )

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Google Classroom Stream Banner with Artwork
        item {
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 132.dp)
                ) {
                    CourseBannerArtwork(
                        theme = courseTheme,
                        modifier = Modifier.matchParentSize()
                    )
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = course?.name ?: "Class Stream",
                                    style = MaterialTheme.typography.headlineSmall,
                                    fontWeight = FontWeight.Medium,
                                    color = Color.White
                                )
                                val sub = listOfNotNull(course?.section, course?.subject)
                                    .filter { it.isNotBlank() }
                                    .joinToString(" · ")
                                if (sub.isNotBlank()) {
                                    Text(
                                        text = sub,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = Color.White.copy(alpha = 0.9f)
                                    )
                                }
                            }
                            IconButton(onClick = onShowInfo) {
                                Icon(Icons.Default.Info, contentDescription = "Class info", tint = Color.White)
                            }
                        }

                        Spacer(Modifier.height(16.dp))

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            course?.classCode?.let { code ->
                                Surface(color = Color.Black.copy(alpha = 0.25f), shape = CircleShape) {
                                    Text(
                                        text = "Code: $code",
                                        style = MaterialTheme.typography.labelSmall.copy(
                                            fontFamily = FontFamily.Monospace,
                                            fontFeatureSettings = "tnum"
                                        ),
                                        color = Color.White,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                    )
                                }
                            }
                            course?.meetingLink?.takeIf { it.isNotBlank() }?.let { url ->
                                Surface(
                                    color = Color.White,
                                    shape = CircleShape,
                                    modifier = Modifier.clickable {
                                        SecurityIntegrityChecker.safeOpenExternalUrl(context, url)
                                    }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(Icons.Default.Videocam, null, tint = courseTheme.primary, modifier = Modifier.size(14.dp))
                                        Text(
                                            "Meet",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = courseTheme.primary,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Google Classroom "New announcement" + "Repost" action pills / expandable composer
        if (canPost) {
            item {
                if (!composerExpanded && draftText.isEmpty() && attachedUris.isEmpty()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Button(
                            onClick = { composerExpanded = true },
                            shape = CircleShape,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.secondaryContainer,
                                contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .height(46.dp)
                        ) {
                            Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("New announcement", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        OutlinedButton(
                            onClick = { showRepostDialog = true },
                            shape = CircleShape,
                            modifier = Modifier.height(46.dp)
                        ) {
                            Icon(Icons.Default.Repeat, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Repost")
                        }
                    }
                } else {
                    ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedTextField(
                                value = draftText,
                                onValueChange = { draftText = it },
                                placeholder = { Text("Announce something to your class...") },
                                minLines = 3,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            )
                            if (isTeacher) {
                                Row(
                                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    FilterChip(
                                        selected = isImportant,
                                        onClick = { isImportant = !isImportant },
                                        label = { Text("Important") }
                                    )
                                    FilterChip(
                                        selected = isPinned,
                                        onClick = { isPinned = !isPinned },
                                        label = { Text("Pin") }
                                    )
                                    AssistChip(
                                        onClick = {
                                            scheduledAt = LocalDate.now().plusDays(1)
                                                .atTime(LocalTime.of(9, 0))
                                                .atZone(ZoneId.systemDefault())
                                                .toInstant()
                                                .toString()
                                        },
                                        label = { Text("Tomorrow 9 AM") },
                                        leadingIcon = { Icon(Icons.Default.Schedule, null, Modifier.size(16.dp)) }
                                    )
                                    AssistChip(
                                        onClick = { showSchedulePicker = true },
                                        label = { Text(if (scheduledAt.isBlank()) "Pick date" else "Change date") },
                                        leadingIcon = { Icon(Icons.Default.Event, null, Modifier.size(16.dp)) }
                                    )
                                }
                                if (scheduledAt.isNotBlank()) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            "Scheduled: ${formatFriendlyDateTime(scheduledAt)}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        TextButton(onClick = { scheduledAt = "" }) { Text("Clear") }
                                    }
                                }
                            }
                            if (attachedUris.isNotEmpty()) {
                                Row(
                                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    attachedUris.forEach { uri ->
                                        AssistChip(
                                            onClick = { attachedUris = attachedUris - uri },
                                            label = { Text(uri.lastPathSegment ?: "File") },
                                            trailingIcon = { Icon(Icons.Default.Close, null, Modifier.size(16.dp)) }
                                        )
                                    }
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    OutlinedButton(onClick = { picker.launch("*/*") }, shape = CircleShape) {
                                        Icon(Icons.Default.AttachFile, null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Add")
                                    }
                                    TextButton(onClick = {
                                        composerExpanded = false; draftText = ""; attachedUris = emptyList()
                                    }) { Text("Cancel") }
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (isTeacher && draftText.isNotBlank()) {
                                        OutlinedButton(
                                            onClick = {
                                                viewModel.postAnnouncement(
                                                    content = draftText,
                                                    status = "DRAFT",
                                                    isImportant = isImportant,
                                                    isPinned = isPinned,
                                                    attachmentUris = attachedUris
                                                )
                                                draftText = ""; attachedUris = emptyList(); composerExpanded = false
                                            },
                                            shape = CircleShape
                                        ) { Text("Draft") }
                                    }
                                    Button(
                                        onClick = {
                                            val st = if (scheduledAt.isNotBlank()) "SCHEDULED" else "PUBLISHED"
                                            viewModel.postAnnouncement(
                                                content = draftText,
                                                status = st,
                                                isImportant = isImportant,
                                                isPinned = isPinned,
                                                scheduledAt = scheduledAt.ifBlank { null },
                                                attachmentUris = attachedUris
                                            )
                                            draftText = ""; scheduledAt = ""; attachedUris = emptyList()
                                            isImportant = false; isPinned = false; composerExpanded = false
                                        },
                                        enabled = draftText.isNotBlank(),
                                        shape = CircleShape
                                    ) { Text(if (scheduledAt.isNotBlank()) "Schedule" else "Post") }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (uiState.announcements.isNotEmpty() || uiState.classwork.isNotEmpty() || uiState.streamFilter != "all") {
            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("all" to "All posts", "important" to "Important", "attachments" to "Files").forEach { (key, label) ->
                        FilterChip(
                            selected = uiState.streamFilter == key,
                            onClick = { viewModel.setStreamFilter(key) },
                            label = { Text(label) }
                        )
                    }
                }
            }
        }

        // Google Classroom Classwork Activity cards in Stream when enabled
        if (course?.showClassworkOnStream != false && uiState.streamFilter == "all" && uiState.classwork.isNotEmpty()) {
            items(uiState.classwork.filter { it.status == "PUBLISHED" }.take(3), key = { "stream_cw_${it.id}" }) { cw ->
                ScholarisCard(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = { onOpenItem(cw) }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        val cwIcon = when (cw.type) {
                            "MATERIAL" -> Icons.AutoMirrored.Filled.MenuBook
                            "QUIZ", "QUIZ_ASSIGNMENT" -> Icons.Default.Quiz
                            else -> Icons.AutoMirrored.Filled.Assignment
                        }
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(CircleShape)
                                .background(courseTheme.primary),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(cwIcon, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                        }
                        Column(Modifier.weight(1f)) {
                            Text(
                                text = "New ${cw.type.lowercase()}: ${cw.title}",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = if (cw.dueAt != null) formatFriendlyDue(cw.dueAt) else "Posted to classwork",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Icon(Icons.Default.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        if (uiState.announcements.isEmpty() && uiState.classwork.isEmpty()) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    StreamEmptyIllustration()
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "This is where you can talk to your class",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Medium,
                        textAlign = TextAlign.Center
                    )
                    Text(
                        text = "Use the stream to share announcements, post assignments, and respond to student questions",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                }
            }
        } else {
            items(uiState.announcements, key = { it.id }) { ann ->
                AnnouncementCard(
                    ann = ann,
                    courseTheme = courseTheme,
                    isTeacher = isTeacher,
                    currentUserId = uiState.currentUserId,
                    canEditOwn = !permsLoaded || "messages.edit.own" in uiState.effectivePermissions,
                    canDeleteOwn = !permsLoaded || "messages.delete.own" in uiState.effectivePermissions,
                    canComment = isTeacher || (
                        course?.streamPermission != "ONLY_TEACHERS" &&
                            !course?.isMuted.orFalse() &&
                            classPerms?.studentComments != false &&
                            classPerms?.discussionParticipation != false &&
                            (!permsLoaded || "messages.comment" in uiState.effectivePermissions)
                        ),
                    onTogglePin = { viewModel.togglePin(ann.id) },
                    onEdit = { editingAnnouncement = ann },
                    onDelete = { viewModel.deleteAnnouncement(ann.id) },
                    onReport = { reason -> viewModel.reportMessage(ann.id, reason) },
                    onAddComment = { comment -> viewModel.addStreamComment(ann.id, comment) },
                    onOpenAttachment = { att ->
                        val url = att.url?.takeIf { it.isNotBlank() }
                        if (url != null) {
                            SecurityIntegrityChecker.safeOpenExternalUrl(context, url)
                        } else {
                            viewModel.openAttachment(att)
                        }
                    }
                )
            }
        }
    }

    if (showSchedulePicker) {
        val dateState = rememberDatePickerState()
        DatePickerDialog(
            onDismissRequest = { showSchedulePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        dateState.selectedDateMillis?.let { ms ->
                            scheduledAt = Instant.ofEpochMilli(ms)
                                .atZone(ZoneOffset.UTC)
                                .toLocalDate()
                                .atTime(LocalTime.of(9, 0))
                                .atZone(ZoneId.systemDefault())
                                .toInstant()
                                .toString()
                        }
                        showSchedulePicker = false
                    }
                ) { Text("Schedule") }
            },
            dismissButton = {
                TextButton(onClick = { showSchedulePicker = false }) { Text("Cancel") }
            }
        ) { DatePicker(state = dateState) }
    }

    if (showRepostDialog) {
        AlertDialog(
            onDismissRequest = { showRepostDialog = false },
            title = { Text("Repost announcement") },
            text = {
                if (uiState.announcements.isEmpty()) {
                    Text(
                        "No previous announcements in this class to repost yet.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            "Select an announcement to edit and share again:",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        uiState.announcements.take(6).forEach { prev ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerLow,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        draftText = prev.content
                                        isImportant = prev.isImportant
                                        composerExpanded = true
                                        showRepostDialog = false
                                    }
                            ) {
                                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        prev.content,
                                        style = MaterialTheme.typography.bodyMedium,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    val timeSuffix = prev.publishedAt?.let {
                                        " · ${formatFriendlyDateTime(it, fallback = "")}"
                                    }.orEmpty()
                                    Text(
                                        "${prev.authorName ?: "Teacher"}$timeSuffix",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showRepostDialog = false }) { Text("Close") }
            }
        )
    }

    editingAnnouncement?.let { target ->
        var editText by remember(target.id) { mutableStateOf(target.content) }
        AlertDialog(
            onDismissRequest = { editingAnnouncement = null },
            title = { Text("Edit announcement") },
            text = {
                OutlinedTextField(
                    value = editText,
                    onValueChange = { editText = it },
                    minLines = 3,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (editText.isNotBlank()) {
                            viewModel.editAnnouncement(target.id, editText)
                            editingAnnouncement = null
                        }
                    },
                    shape = CircleShape
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { editingAnnouncement = null }) { Text("Cancel") }
            }
        )
    }
}

private fun Boolean?.orFalse(): Boolean = this == true

@Composable
private fun AnnouncementCard(
    ann: AnnouncementDto,
    courseTheme: CourseVisualTheme,
    isTeacher: Boolean,
    currentUserId: String,
    canEditOwn: Boolean,
    canDeleteOwn: Boolean,
    canComment: Boolean,
    onTogglePin: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    onReport: (String) -> Unit,
    onAddComment: (String) -> Unit,
    onOpenAttachment: (AttachmentDto) -> Unit
) {
    var commentText by remember { mutableStateOf("") }
    var commentInputOpen by remember { mutableStateOf(false) }
    var showMenu by remember { mutableStateOf(false) }
    var showReportDialog by remember { mutableStateOf(false) }

    val cardColor = if (ann.isPinned) {
        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f)
    } else {
        LocalScholarisColors.current.cardSurface
    }

    ScholarisCard(
        modifier = Modifier.fillMaxWidth(),
        containerColor = cardColor
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                ScholarisAvatar(
                    name = ann.authorName ?: "Teacher",
                    modifier = Modifier.size(38.dp),
                    containerColor = courseTheme.primary
                )
                Column(Modifier.weight(1f)) {
                    Text(
                        ann.authorName ?: "Instructor",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Medium
                    )
                    ann.publishedAt?.let {
                        Text(
                            formatFriendlyDateTime(it, fallback = ""),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                if (ann.isPinned) StatusChip("Pinned", isPositive = true)
                if (ann.isImportant) StatusChip("Important", isWarning = true)
                if (ann.status != "PUBLISHED") StatusChip(ann.status)
                val isOwnPost = currentUserId.isNotBlank() && ann.authorId == currentUserId
                val showEdit = isTeacher || (isOwnPost && canEditOwn)
                val showDelete = isTeacher || (isOwnPost && canDeleteOwn)
                val showReport = !isTeacher && !isOwnPost
                if (isTeacher || showEdit || showDelete || showReport) {
                    Box {
                        IconButton(onClick = { showMenu = true }) {
                            Icon(Icons.Default.MoreVert, contentDescription = "Post actions")
                        }
                        DropdownMenu(expanded = showMenu, onDismissRequest = { showMenu = false }) {
                            if (isTeacher) {
                                DropdownMenuItem(
                                    text = { Text(if (ann.isPinned) "Unpin" else "Pin to top") },
                                    onClick = { showMenu = false; onTogglePin() }
                                )
                            }
                            if (showEdit) {
                                DropdownMenuItem(
                                    text = { Text("Edit") },
                                    onClick = { showMenu = false; onEdit() }
                                )
                            }
                            if (showDelete) {
                                DropdownMenuItem(
                                    text = { Text("Delete", color = MaterialTheme.colorScheme.error) },
                                    onClick = { showMenu = false; onDelete() }
                                )
                            }
                            if (showReport) {
                                DropdownMenuItem(
                                    text = { Text("Report message", color = MaterialTheme.colorScheme.error) },
                                    onClick = { showMenu = false; showReportDialog = true }
                                )
                            }
                        }
                    }
                }
            }

            if (showReportDialog) {
                var reportReason by remember { mutableStateOf("") }
                AlertDialog(
                    onDismissRequest = { showReportDialog = false },
                    title = { Text("Report inappropriate message") },
                    text = {
                        OutlinedTextField(
                            value = reportReason,
                            onValueChange = { reportReason = it },
                            label = { Text("Reason (optional)") },
                            minLines = 2,
                            modifier = Modifier.fillMaxWidth()
                        )
                    },
                    confirmButton = {
                        Button(
                            onClick = {
                                showReportDialog = false
                                onReport(reportReason)
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                            shape = CircleShape
                        ) { Text("Report") }
                    },
                    dismissButton = {
                        TextButton(onClick = { showReportDialog = false }) { Text("Cancel") }
                    }
                )
            }

            Text(ann.content, style = MaterialTheme.typography.bodyMedium)

            if (ann.attachments.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ann.attachments.forEach { att ->
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.clickable { onOpenAttachment(att) }
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(Icons.Default.AttachFile, null, tint = courseTheme.primary, modifier = Modifier.size(18.dp))
                                Text(
                                    att.displayName ?: att.url ?: att.attachmentType,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                Icon(
                                    Icons.Default.OpenInNew,
                                    contentDescription = "Open attachment",
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }
                }
            }

            if (ann.comments.isNotEmpty() || canComment) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                if (ann.comments.isNotEmpty()) {
                    Text(
                        "${ann.comments.size} class comment(s)",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                ann.comments.forEach { c ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ScholarisAvatar(
                            name = c.authorName ?: "M",
                            modifier = Modifier.size(24.dp),
                            containerColor = MaterialTheme.colorScheme.secondaryContainer,
                            contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                        )
                        Column(Modifier.weight(1f)) {
                            Text(
                                c.authorName ?: "Member",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(c.content, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                if (canComment) {
                    if (!commentInputOpen && commentText.isEmpty()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { commentInputOpen = true }
                                .padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "Add class comment",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedTextField(
                                value = commentText,
                                onValueChange = { commentText = it },
                                placeholder = { Text("Add class comment...") },
                                singleLine = true,
                                shape = CircleShape,
                                modifier = Modifier.weight(1f)
                            )
                            IconButton(
                                onClick = {
                                    if (commentText.isNotBlank()) {
                                        onAddComment(commentText)
                                        commentText = ""
                                        commentInputOpen = false
                                    }
                                }
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send comment", tint = courseTheme.primary)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ClassworkTab(
    uiState: ClassDetailUiState,
    courseTheme: CourseVisualTheme,
    isTeacher: Boolean,
    onOpenItem: (AssignmentDto) -> Unit,
    onOpenAssignmentDetail: (String) -> Unit,
    onOpenSubmissionsForGrading: (String) -> Unit,
    onOpenEditAssignment: (String) -> Unit,
    viewModel: ClassDetailViewModel
) {
    var myWorkOnly by remember { mutableStateOf(false) }
    val displayedClasswork = remember(uiState.classwork, myWorkOnly) {
        if (myWorkOnly && !isTeacher) {
            uiState.classwork.filter { it.type != "MATERIAL" }
        } else {
            uiState.classwork
        }
    }
    val groupedByTopic = remember(displayedClasswork, uiState.topics, uiState.selectedTopicId, myWorkOnly) {
        if (uiState.selectedTopicId != null || myWorkOnly) {
            listOf("" to displayedClasswork)
        } else {
            val noTopic = displayedClasswork.filter { it.topicId == null }
            val byTopic = uiState.topics.mapNotNull { topic ->
                val list = displayedClasswork.filter { it.topicId == topic.id }
                if (list.isEmpty()) null else topic.name to list
            }
            val result = mutableListOf<Pair<String, List<AssignmentDto>>>()
            if (noTopic.isNotEmpty()) result.add("" to noTopic)
            result.addAll(byTopic)
            result
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 12.dp, bottom = 92.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (uiState.classwork.isNotEmpty() || uiState.classworkSearch.isNotBlank() || uiState.favouritesOnly || uiState.selectedTopicId != null || myWorkOnly) {
            item {
                OutlinedTextField(
                    value = uiState.classworkSearch,
                    onValueChange = { viewModel.setClassworkFilters(search = it) },
                    placeholder = { Text("Search classwork...") },
                    leadingIcon = { Icon(Icons.Default.Search, null) },
                    singleLine = true,
                    shape = CircleShape,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                        unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLow
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FilterChip(
                        selected = uiState.selectedTopicId == null && !uiState.favouritesOnly && !myWorkOnly,
                        onClick = {
                            myWorkOnly = false
                            viewModel.setClassworkFilters(topicId = null, favouritesOnly = false)
                        },
                        label = { Text("All topics") }
                    )
                    if (!isTeacher) {
                        FilterChip(
                            selected = myWorkOnly,
                            onClick = { myWorkOnly = !myWorkOnly },
                            leadingIcon = { Icon(Icons.Default.AssignmentInd, null, Modifier.size(16.dp)) },
                            label = { Text("Your work") }
                        )
                    }
                    FilterChip(
                        selected = uiState.favouritesOnly,
                        onClick = { viewModel.setClassworkFilters(favouritesOnly = !uiState.favouritesOnly) },
                        leadingIcon = { Icon(Icons.Default.Star, null, Modifier.size(16.dp)) },
                        label = { Text("Saved") }
                    )
                    uiState.topics.forEach { t ->
                        FilterChip(
                            selected = uiState.selectedTopicId == t.id,
                            onClick = { viewModel.setClassworkFilters(topicId = if (uiState.selectedTopicId == t.id) null else t.id) },
                            label = { Text(t.name) }
                        )
                    }
                }
            }
        }

        if (uiState.classwork.isEmpty()) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 56.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    ClassworkEmptyIllustration()
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "This is where you'll assign work",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Medium,
                        textAlign = TextAlign.Center
                    )
                    Text(
                        text = if (isTeacher) {
                            "You can add assignments and other work for the class, then organize it into topics"
                        } else {
                            "Posted assignments, quizzes, and study materials will appear here"
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                }
            }
        } else {
            groupedByTopic.forEach { (topicHeader, topicItems) ->
                if (topicHeader.isNotBlank()) {
                    item(key = "topic_hdr_$topicHeader") {
                        Column(Modifier.padding(top = 8.dp, bottom = 2.dp)) {
                            Text(
                                text = topicHeader,
                                style = MaterialTheme.typography.titleLarge,
                                color = courseTheme.primary,
                                fontWeight = FontWeight.Normal,
                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 4.dp)
                            )
                            HorizontalDivider(color = courseTheme.primary.copy(alpha = 0.7f), thickness = 1.5.dp)
                        }
                    }
                }

                items(topicItems, key = { it.id }) { item ->
                    var showItemMenu by remember { mutableStateOf(false) }
                    val isDraftOrMuted = item.status != "PUBLISHED"
                    val circleColor = if (isDraftOrMuted) MaterialTheme.colorScheme.outlineVariant else courseTheme.primary

                    ScholarisCard(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { onOpenItem(item) }
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            val iconVec = when (item.type) {
                                "MATERIAL" -> Icons.AutoMirrored.Filled.MenuBook
                                "QUIZ", "QUIZ_ASSIGNMENT" -> Icons.Default.Quiz
                                "QUESTION" -> Icons.AutoMirrored.Filled.HelpOutline
                                else -> Icons.AutoMirrored.Filled.Assignment
                            }
                            Box(
                                modifier = Modifier
                                    .size(40.dp)
                                    .clip(CircleShape)
                                    .background(circleColor),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    iconVec,
                                    contentDescription = null,
                                    tint = if (isDraftOrMuted) MaterialTheme.colorScheme.onSurfaceVariant else Color.White,
                                    modifier = Modifier.size(20.dp)
                                )
                            }

                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    item.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Medium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val meta = buildString {
                                    append(formatFriendlyDue(item.dueAt))
                                    item.points?.let { append(" · ${it.toInt()} pts") }
                                }
                                Text(
                                    meta,
                                    style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    item.mySubmissionStatus?.let { st ->
                                        StatusChip(
                                            text = st.replace('_', ' '),
                                            isPositive = st == "SUBMITTED" || st == "RETURNED",
                                            isError = st == "MISSING"
                                        )
                                    }
                                    if (item.status != "PUBLISHED") StatusChip(item.status, isWarning = true)
                                }
                            }

                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(onClick = { viewModel.toggleBookmark(item.id) }) {
                                    Icon(
                                        imageVector = if (item.isFavourite) Icons.Default.Star else Icons.Default.StarBorder,
                                        contentDescription = "Save classwork",
                                        tint = if (item.isFavourite) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                if (isTeacher) {
                                    Box {
                                        IconButton(onClick = { showItemMenu = true }) {
                                            Icon(Icons.Default.MoreVert, contentDescription = "Item actions")
                                        }
                                        DropdownMenu(expanded = showItemMenu, onDismissRequest = { showItemMenu = false }) {
                                            if (item.type != "MATERIAL") {
                                                DropdownMenuItem(
                                                    text = { Text("Student work & grading") },
                                                    onClick = { showItemMenu = false; onOpenSubmissionsForGrading(item.id) }
                                                )
                                            }
                                            DropdownMenuItem(
                                                text = { Text("Edit") },
                                                onClick = { showItemMenu = false; onOpenEditAssignment(item.id) }
                                            )
                                            DropdownMenuItem(
                                                text = { Text("View instructions") },
                                                onClick = { showItemMenu = false; onOpenAssignmentDetail(item.id) }
                                            )
                                            DropdownMenuItem(
                                                text = { Text("Reuse post") },
                                                onClick = { showItemMenu = false; viewModel.reuseClassworkPost(item.id) }
                                            )
                                            DropdownMenuItem(
                                                text = { Text("Delete", color = MaterialTheme.colorScheme.error) },
                                                onClick = { showItemMenu = false; viewModel.deleteClassworkItem(item.id) }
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
}

@Composable
private fun PeopleTab(
    uiState: ClassDetailUiState,
    courseTheme: CourseVisualTheme,
    isTeacher: Boolean,
    viewModel: ClassDetailViewModel
) {
    var showInviteDialog by remember { mutableStateOf(false) }
    var inviteRole by remember { mutableStateOf("STUDENT") }
    var messageRecipient by remember { mutableStateOf<MemberDto?>(null) }
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    val classPerms = uiState.course?.settings?.classroomPermissions
    val permsLoaded = uiState.effectivePermissions.isNotEmpty()
    val canMsgTeacher = isTeacher || (classPerms?.studentToTeacherMessaging != false && (!permsLoaded || "messages.teachers" in uiState.effectivePermissions))
    val canMsgStudent = isTeacher || (classPerms?.studentToStudentMessaging != false && (!permsLoaded || "messages.classmates" in uiState.effectivePermissions))

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Teachers",
                        style = MaterialTheme.typography.headlineSmall,
                        color = courseTheme.primary,
                        fontWeight = FontWeight.Normal
                    )
                    if (isTeacher) {
                        IconButton(onClick = { inviteRole = "CO_TEACHER"; showInviteDialog = true }) {
                            Icon(Icons.Default.PersonAddAlt1, contentDescription = "Invite co-teacher", tint = courseTheme.primary)
                        }
                    }
                }
                HorizontalDivider(color = courseTheme.primary, thickness = 1.5.dp)
            }
        }

        items(uiState.members.teachers) { t ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                ScholarisAvatar(
                    name = t.displayName ?: "Teacher",
                    modifier = Modifier.size(38.dp),
                    containerColor = courseTheme.primary
                )
                Column(Modifier.weight(1f)) {
                    Text(t.displayName ?: "Teacher", style = MaterialTheme.typography.bodyLarge)
                    t.email?.takeIf { it.isNotBlank() }?.let {
                        Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                StatusChip(t.role)
                if (canMsgTeacher && t.userId != uiState.currentUserId) {
                    IconButton(onClick = { messageRecipient = t }) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Message teacher", tint = courseTheme.primary)
                    }
                }
            }
        }

        item {
            Spacer(Modifier.height(10.dp))
            Column {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        if (isTeacher) "Students (${uiState.members.students.size})" else "Classmates (${uiState.members.students.size})",
                        style = MaterialTheme.typography.headlineSmall,
                        color = courseTheme.primary,
                        fontWeight = FontWeight.Normal
                    )
                    if (isTeacher) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (uiState.members.students.isNotEmpty()) {
                                val allMuted = uiState.members.students.all { it.isMuted }
                                TextButton(onClick = { viewModel.bulkMuteAllStudents(!allMuted) }) {
                                    Text(if (allMuted) "Unmute all" else "Mute all")
                                }
                            }
                            uiState.course?.classCode?.let { code ->
                                TextButton(onClick = { clipboard.setText(AnnotatedString(code)) }) {
                                    Text("Copy code")
                                }
                            }
                            IconButton(onClick = { inviteRole = "STUDENT"; showInviteDialog = true }) {
                                Icon(Icons.Default.PersonAddAlt1, contentDescription = "Invite student", tint = courseTheme.primary)
                            }
                        }
                    }
                }
                HorizontalDivider(color = courseTheme.primary, thickness = 1.5.dp)
            }
        }

        if (uiState.members.students.isEmpty()) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    PeopleEmptyIllustration()
                    Text(
                        text = if (isTeacher) "Invite students to your class" else "No other students enrolled yet",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Medium,
                        textAlign = TextAlign.Center
                    )
                    if (isTeacher) {
                        Button(
                            onClick = { inviteRole = "STUDENT"; showInviteDialog = true },
                            shape = CircleShape,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.secondaryContainer,
                                contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                        ) {
                            Text("Invite")
                        }
                    }
                }
            }
        } else {
            items(uiState.members.students) { st ->
                var showMore by remember { mutableStateOf(false) }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    ScholarisAvatar(
                        name = st.displayName ?: "Student",
                        modifier = Modifier.size(38.dp),
                        containerColor = MaterialTheme.colorScheme.secondaryContainer,
                        contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                    )
                    Column(Modifier.weight(1f)) {
                        Text(st.displayName ?: "Student", style = MaterialTheme.typography.bodyLarge)
                        Text(
                            if (st.isMuted) "${st.email ?: ""} · Muted" else st.email ?: "",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    if (canMsgStudent && st.userId != uiState.currentUserId) {
                        IconButton(onClick = { messageRecipient = st }) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Message classmate", tint = courseTheme.primary)
                        }
                    }
                    st.email?.takeIf { it.isNotBlank() }?.let { mail ->
                        IconButton(onClick = {
                            runCatching { context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:$mail"))) }
                        }) {
                            Icon(Icons.Default.MailOutline, contentDescription = "Email student")
                        }
                    }
                    if (isTeacher) {
                        Box {
                            IconButton(onClick = { showMore = true }) {
                                Icon(Icons.Default.MoreVert, contentDescription = "Member actions")
                            }
                            DropdownMenu(expanded = showMore, onDismissRequest = { showMore = false }) {
                                DropdownMenuItem(
                                    text = { Text(if (st.isMuted) "Unmute" else "Mute") },
                                    onClick = { showMore = false; viewModel.muteMember(st.userId, !st.isMuted) }
                                )
                                DropdownMenuItem(
                                    text = { Text("Remove from class", color = MaterialTheme.colorScheme.error) },
                                    onClick = { showMore = false; viewModel.removeMember(st.userId) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showInviteDialog) {
        var email by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showInviteDialog = false },
            title = { Text("Invite $inviteRole") },
            text = {
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email (optional for link token)") },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showInviteDialog = false
                        viewModel.inviteMember(email, inviteRole)
                    },
                    shape = CircleShape
                ) { Text("Create invite") }
            },
            dismissButton = { TextButton(onClick = { showInviteDialog = false }) { Text("Cancel") } }
        )
    }

    messageRecipient?.let { target ->
        var msgSubject by remember(target.userId) { mutableStateOf("") }
        var msgBody by remember(target.userId) { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { messageRecipient = null },
            title = { Text("Message ${target.displayName ?: "Member"}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = msgSubject,
                        onValueChange = { msgSubject = it },
                        label = { Text("Subject") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = msgBody,
                        onValueChange = { msgBody = it },
                        label = { Text("Message") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val rid = target.userId
                        messageRecipient = null
                        viewModel.sendDirectMessage(rid, msgSubject, msgBody)
                    },
                    enabled = msgSubject.trim().length >= 2 && msgBody.isNotBlank(),
                    shape = CircleShape
                ) { Text("Send") }
            },
            dismissButton = { TextButton(onClick = { messageRecipient = null }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun GradesTab(
    uiState: ClassDetailUiState,
    courseTheme: CourseVisualTheme,
    isTeacher: Boolean,
    onOpenSubmissionsForGrading: (String) -> Unit,
    viewModel: ClassDetailViewModel
) {
    val gb = uiState.gradebook
    if (gb == null || gb.rows.isEmpty()) {
        EmptyStateView("No grades recorded yet", "Grades appear here once coursework is graded and returned.")
        return
    }

    var sortDescending by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    var showGradingSettings by remember { mutableStateOf(false) }

    val filteredRows = remember(gb.rows, searchQuery, sortDescending) {
        val matching = gb.rows.filter {
            searchQuery.isBlank() || (it.studentName?.contains(searchQuery, ignoreCase = true) == true)
        }
        if (sortDescending) matching.sortedByDescending { it.overallPercentage ?: -1.0 }
        else matching.sortedBy { it.studentName ?: "" }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            ScholarisCard(
                modifier = Modifier.fillMaxWidth(),
                containerColor = MaterialTheme.colorScheme.surfaceContainerLow
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            "Grades · ${gb.gradingMode.replace('_', ' ')}",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            "Policy: ${gb.missingWorkPolicy.replace('_', ' ')}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    if (isTeacher) {
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            IconButton(onClick = { showGradingSettings = true }) {
                                Icon(Icons.Default.Tune, contentDescription = "Grading settings")
                            }
                            FilledTonalButton(onClick = { viewModel.exportGradebookCsv() }, shape = CircleShape) {
                                Icon(Icons.Default.Download, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("CSV")
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Filter student...") },
                    leadingIcon = { Icon(Icons.Default.Search, null) },
                    singleLine = true,
                    shape = CircleShape,
                    modifier = Modifier.weight(1f)
                )
                FilterChip(
                    selected = sortDescending,
                    onClick = { sortDescending = !sortDescending },
                    label = { Text(if (sortDescending) "Top %" else "A-Z") }
                )
            }
        }

        items(filteredRows) { row ->
            ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            ScholarisAvatar(
                                name = row.studentName ?: "Student",
                                modifier = Modifier.size(34.dp),
                                containerColor = courseTheme.primary
                            )
                            Text(row.studentName ?: "Student", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                        }
                        StatusChip(
                            text = row.overallPercentage?.let { "${it}%" } ?: "Pending",
                            isPositive = (row.overallPercentage ?: 0.0) >= 75.0,
                            mono = true
                        )
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    row.cells.forEach { cell ->
                        val title = gb.assignments.find { it.id == cell.assignmentId }?.title ?: "Assignment"
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = isTeacher) {
                                    onOpenSubmissionsForGrading(cell.assignmentId)
                                }
                                .padding(vertical = 3.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(title, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                            Text(
                                text = when {
                                    cell.isExcused -> "Excused"
                                    cell.earnedPoints != null -> "${cell.earnedPoints} / ${cell.possiblePoints ?: "-"}"
                                    else -> cell.status
                                },
                                style = MaterialTheme.typography.bodySmall.copy(
                                    fontFamily = FontFamily.Monospace,
                                    fontFeatureSettings = "tnum"
                                ),
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }
    }

    if (showGradingSettings) {
        var selectedMode by remember(gb.gradingMode) { mutableStateOf(gb.gradingMode) }
        var selectedPolicy by remember(gb.missingWorkPolicy) { mutableStateOf(gb.missingWorkPolicy) }
        AlertDialog(
            onDismissRequest = { showGradingSettings = false },
            title = { Text("Grading Settings") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Grading Calculation", fontWeight = FontWeight.Bold)
                    listOf(
                        "TOTAL_POINTS" to "Total points",
                        "WEIGHTED_CATEGORIES" to "Weighted by category",
                        "NO_OVERALL_GRADE" to "No overall grade"
                    ).forEach { (mode, label) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = selectedMode == mode, onClick = { selectedMode = mode })
                            Text(label)
                        }
                    }
                    HorizontalDivider()
                    Text("Missing Work Policy", fontWeight = FontWeight.Bold)
                    listOf(
                        "MARK_MISSING_NO_AUTO_ZERO" to "Mark missing (no auto-zero)",
                        "EXCLUDE_UNTIL_GRADED" to "Exclude until graded",
                        "EXPLICIT_ZERO_BY_TEACHER" to "Teacher sets zero explicitly"
                    ).forEach { (pol, label) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = selectedPolicy == pol, onClick = { selectedPolicy = pol })
                            Text(label)
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showGradingSettings = false
                        viewModel.updateGradingSettings(selectedMode, selectedPolicy)
                    },
                    shape = CircleShape
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showGradingSettings = false }) { Text("Cancel") } }
        )
    }
}
