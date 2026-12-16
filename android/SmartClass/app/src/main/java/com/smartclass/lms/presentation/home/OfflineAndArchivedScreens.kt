package com.smartclass.lms.presentation.home

import android.content.Intent
import android.webkit.MimeTypeMap
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.smartclass.lms.data.api.dto.CourseDto
import com.smartclass.lms.data.db.entity.SubmissionDraftEntity
import com.smartclass.lms.presentation.common.*
import com.smartclass.lms.presentation.theme.AdaptiveContentBox
import java.io.File
import java.text.DecimalFormat

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ArchivedClassesScreen(
    archivedCourses: List<CourseDto>,
    hiddenCourses: List<CourseDto> = emptyList(),
    onRestoreClass: (String) -> Unit,
    onUnhideClass: (String) -> Unit = {},
    onOpenClass: (String) -> Unit,
    onBack: () -> Unit
) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                title = { Text("Archived & hidden classes") }
            )
        }
    ) { padding ->
        AdaptiveContentBox(
            maxWidth = 840.dp,
            modifier = Modifier.padding(padding)
        ) {
            if (archivedCourses.isEmpty() && hiddenCourses.isEmpty()) {
                Box(Modifier.fillMaxSize()) {
                    EmptyStateView(
                        title = "None of your classes have been archived",
                        subtitle = "Classes you archive or hide from the home screen appear here."
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (hiddenCourses.isNotEmpty()) {
                        item {
                            Text("Hidden Classes", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        }
                        items(hiddenCourses, key = { "hidden_${it.id}" }) { course ->
                            ScholarisCard(
                                modifier = Modifier.fillMaxWidth(),
                                onClick = { onOpenClass(course.id) }
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(course.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium)
                                        StatusChip("HIDDEN")
                                    }
                                    FilledTonalButton(
                                        onClick = { onUnhideClass(course.id) },
                                        shape = CircleShape
                                    ) {
                                        Icon(Icons.Default.Visibility, null, Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Unhide")
                                    }
                                }
                            }
                        }
                    }

                    if (archivedCourses.isNotEmpty()) {
                        item {
                            Text("Archived Classes", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        }
                        items(archivedCourses, key = { it.id }) { course ->
                            ScholarisCard(
                                modifier = Modifier.fillMaxWidth(),
                                onClick = { onOpenClass(course.id) }
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(course.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium)
                                        val sub = listOfNotNull(course.section, course.subject).filter { it.isNotBlank() }.joinToString(" · ")
                                        if (sub.isNotBlank()) {
                                            Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                        StatusChip("ARCHIVED")
                                    }
                                    if (course.myRole == "TEACHER" || course.myRole == "CO_TEACHER") {
                                        FilledTonalButton(
                                            onClick = { onRestoreClass(course.id) },
                                            shape = CircleShape
                                        ) {
                                            Icon(Icons.Default.RestoreFromTrash, null, Modifier.size(16.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("Restore")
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClassroomFoldersScreen(
    courses: List<CourseDto>,
    onOpenClass: (String) -> Unit,
    onBack: () -> Unit
) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                title = { Text("Classroom folders") }
            )
        }
    ) { padding ->
        AdaptiveContentBox(
            maxWidth = 840.dp,
            modifier = Modifier.padding(padding)
        ) {
            if (courses.isEmpty()) {
                Box(Modifier.fillMaxSize()) {
                    EmptyStateView(
                        title = "No classroom folders yet",
                        subtitle = "Folders for each of your active classes appear here for quick access to shared materials and files."
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(courses, key = { it.id }) { course ->
                        val cTheme = classroomCourseTheme(course.id, course.subject)
                        ScholarisCard(
                            modifier = Modifier.fillMaxWidth(),
                            onClick = { onOpenClass(course.id) }
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Icon(Icons.Default.Folder, null, tint = cTheme.primary, modifier = Modifier.size(30.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(course.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        listOfNotNull(course.section, course.subject, course.room)
                                            .filter { it.isNotBlank() }
                                            .joinToString(" · ")
                                            .ifBlank { "Class workspace files & materials" },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Icon(Icons.Default.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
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
fun OfflineFilesScreen(
    offlineDrafts: List<SubmissionDraftEntity>,
    onTriggerSync: () -> Unit,
    onDeleteDraft: (String) -> Unit,
    onBack: () -> Unit,
    onOpenAssignment: (String, String) -> Unit = { _, _ -> }
) {
    val context = LocalContext.current
    var downloadVersion by remember { mutableIntStateOf(0) }
    val downloadedFiles = remember(downloadVersion) {
        val dir = File(context.cacheDir, "downloads")
        dir.listFiles()?.sortedByDescending { it.lastModified() }.orEmpty()
    }

    fun openLocalFile(file: File) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val ext = file.extension.lowercase()
        val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "*/*"
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mime)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        runCatching { context.startActivity(Intent.createChooser(intent, "Open ${file.name}")) }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                title = { Text("Offline files & drafts") },
                actions = {
                    if (offlineDrafts.any { it.syncStatus != "SYNCED" }) {
                        TextButton(onClick = onTriggerSync) { Text("Sync now") }
                    }
                }
            )
        }
    ) { padding ->
        if (offlineDrafts.isEmpty() && downloadedFiles.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(padding)) {
                EmptyStateView(
                    title = "No offline files yet",
                    subtitle = "Downloaded attachments and queued submission drafts appear here for offline access."
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (offlineDrafts.isNotEmpty()) {
                    item {
                        Text(
                            "Submission Drafts (${offlineDrafts.size})",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    items(offlineDrafts, key = { it.assignmentId }) { draft ->
                        ScholarisCard(modifier = Modifier.fillMaxWidth()) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(
                                        draft.textResponse.ifBlank { "Queued submission draft" },
                                        style = MaterialTheme.typography.bodyMedium,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    StatusChip(
                                        text = draft.syncStatus,
                                        isPositive = draft.syncStatus == "SYNCED",
                                        isWarning = draft.syncStatus == "PENDING_SYNC" || draft.syncStatus == "SYNCING",
                                        isError = draft.syncStatus == "FAILED" || draft.syncStatus == "CONFLICT"
                                    )
                                    draft.errorMessage?.let {
                                        Text(it, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
                                    }
                                    if (draft.syncStatus == "CONFLICT") {
                                        TextButton(
                                            onClick = { onOpenAssignment(draft.courseId, draft.assignmentId) },
                                            contentPadding = PaddingValues(0.dp)
                                        ) {
                                            Text("Resolve sync conflict")
                                        }
                                    }
                                }
                                IconButton(onClick = { onDeleteDraft(draft.assignmentId) }) {
                                    Icon(Icons.Default.DeleteOutline, "Remove draft", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }

                if (downloadedFiles.isNotEmpty()) {
                    item {
                        Text(
                            "Downloaded Attachments (${downloadedFiles.size})",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    items(downloadedFiles, key = { it.absolutePath }) { file ->
                        val sizeKb = DecimalFormat("#,##0.0").format(file.length() / 1024.0)
                        ScholarisCard(
                            modifier = Modifier.fillMaxWidth(),
                            onClick = { openLocalFile(file) }
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.InsertDriveFile, null, tint = MaterialTheme.colorScheme.primary)
                                Column(Modifier.weight(1f)) {
                                    Text(file.name, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("$sizeKb KB · Tap to open", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                IconButton(onClick = {
                                    file.delete()
                                    downloadVersion++
                                }) {
                                    Icon(Icons.Default.DeleteOutline, "Delete file", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
