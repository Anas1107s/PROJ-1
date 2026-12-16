package com.smartclass.lms.presentation.home

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

/**
 * Full-screen Google Classroom "Create class" flow:
 * Class name (required), Section, Room, Subject, and Level(s) selector,
 * with a top pill "Create" action button.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreateClassScreen(
    isCreating: Boolean = false,
    errorMessage: String? = null,
    onCreate: (name: String, section: String, subject: String, room: String, level: String?) -> Unit,
    onBack: () -> Unit
) {
    var className by remember { mutableStateOf("") }
    var section by remember { mutableStateOf("") }
    var room by remember { mutableStateOf("") }
    var subject by remember { mutableStateOf("") }
    var selectedLevel by remember { mutableStateOf("") }
    var levelMenuExpanded by remember { mutableStateOf(false) }

    val levelOptions = remember {
        listOf(
            "Nursery",
            "Reception",
            "Year 1",
            "Year 2",
            "Year 3",
            "Year 4",
            "Year 5",
            "Year 6",
            "Middle School",
            "High School",
            "Undergraduate",
            "Postgraduate"
        )
    }

    val canCreate = className.trim().length >= 2 && !isCreating

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 1.dp) {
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
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                        Text(
                            "Create class",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Normal
                        )
                    }
                    Button(
                        onClick = {
                            onCreate(
                                className.trim(),
                                section.trim(),
                                subject.trim(),
                                room.trim(),
                                selectedLevel.ifBlank { null }
                            )
                        },
                        enabled = canCreate,
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.secondary,
                            contentColor = MaterialTheme.colorScheme.onSecondary
                        ),
                        modifier = Modifier.padding(end = 6.dp)
                    ) {
                        if (isCreating) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onSecondary
                            )
                        } else {
                            Text("Create")
                        }
                    }
                }
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 640.dp)
                    .navigationBarsPadding()
                    .imePadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
            if (!errorMessage.isNullOrBlank()) {
                Surface(
                    color = MaterialTheme.colorScheme.errorContainer,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = errorMessage,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }
            OutlinedTextField(
                value = className,
                onValueChange = { className = it },
                label = { Text("Class name (required)") },
                isError = className.isNotBlank() && className.trim().length < 2,
                supportingText = if (className.isNotBlank() && className.trim().length < 2) {
                    { Text("Enter at least 2 characters") }
                } else null,
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                trailingIcon = {
                    if (className.isNotEmpty()) {
                        IconButton(onClick = { className = "" }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear")
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = section,
                onValueChange = { section = it },
                label = { Text("Section") },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                trailingIcon = {
                    if (section.isNotEmpty()) {
                        IconButton(onClick = { section = "" }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear")
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = room,
                onValueChange = { room = it },
                label = { Text("Room") },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                trailingIcon = {
                    if (room.isNotEmpty()) {
                        IconButton(onClick = { room = "" }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear")
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = subject,
                onValueChange = { subject = it },
                label = { Text("Subject") },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                trailingIcon = {
                    if (subject.isNotEmpty()) {
                        IconButton(onClick = { subject = "" }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear")
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )

            ExposedDropdownMenuBox(
                expanded = levelMenuExpanded,
                onExpandedChange = { levelMenuExpanded = it },
                modifier = Modifier.fillMaxWidth()
            ) {
                OutlinedTextField(
                    value = selectedLevel,
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Level(s)") },
                    placeholder = { Text("Select year / grade level") },
                    trailingIcon = {
                        Icon(Icons.Default.KeyboardArrowDown, contentDescription = "Choose level")
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier
                        .menuAnchor(MenuAnchorType.PrimaryNotEditable, true)
                        .fillMaxWidth()
                )
                ExposedDropdownMenu(
                    expanded = levelMenuExpanded,
                    onDismissRequest = { levelMenuExpanded = false }
                ) {
                    levelOptions.forEach { lvl ->
                        DropdownMenuItem(
                            text = { Text(lvl) },
                            onClick = {
                                selectedLevel = lvl
                                levelMenuExpanded = false
                            }
                        )
                    }
                }
            }
        }
        }
    }
}
