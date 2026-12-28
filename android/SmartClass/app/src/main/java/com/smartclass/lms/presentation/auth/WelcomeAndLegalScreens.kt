package com.smartclass.lms.presentation.auth

import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Policy
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import com.smartclass.lms.R
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.smartclass.lms.presentation.common.ScholarisCard
import com.smartclass.lms.presentation.theme.SmartClassWidthSizeClass
import com.smartclass.lms.presentation.theme.rememberSmartClassWindowInfo

/**
 * First-launch onboarding & consent screen modeled after Google Classroom's welcome flow:
 * adapts cleanly between phone portrait and tablet/foldable split viewpapers,
 * presents the app purpose, ECDH + AES-256-GCM security commitment, and requires accepting Terms & Privacy.
 */
@Composable
fun WelcomeOnboardingScreen(
    onGetStarted: () -> Unit
) {
    var showPrivacyDialog by remember { mutableStateOf(false) }
    var showTermsDialog by remember { mutableStateOf(false) }
    val windowInfo = rememberSmartClassWindowInfo()
    val useTwoPane = windowInfo.widthClass != SmartClassWidthSizeClass.COMPACT && !windowInfo.isCompactHeight

    Box(
        modifier = Modifier
            .fillMaxSize()
            .systemBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = windowInfo.horizontalPadding, vertical = 20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = if (useTwoPane) 920.dp else 460.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(24.dp)
        ) {
            if (useTwoPane) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(32.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        horizontalAlignment = Alignment.Start,
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        WelcomeBrandBadge()
                        WelcomeWordmark()
                        Text(
                            text = stringResource(R.string.welcome_tagline),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Column(
                        modifier = Modifier.weight(1f),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(18.dp)
                    ) {
                        WelcomeSecurityCard()
                        Button(
                            onClick = onGetStarted,
                            shape = CircleShape,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.secondary,
                                contentColor = MaterialTheme.colorScheme.onSecondary
                            ),
                            modifier = Modifier
                                .height(50.dp)
                                .fillMaxWidth()
                                .widthIn(min = 200.dp)
                        ) {
                            Text(stringResource(R.string.get_started), fontWeight = FontWeight.Medium)
                        }
                        WelcomeConsentFooter(
                            onOpenPrivacy = { showPrivacyDialog = true },
                            onOpenTerms = { showTermsDialog = true }
                        )
                    }
                }
            } else {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(18.dp)
                ) {
                    WelcomeBrandBadge()
                    WelcomeWordmark()
                    Text(
                        text = stringResource(R.string.welcome_tagline),
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                    WelcomeSecurityCard()
                    Spacer(Modifier.height(4.dp))
                    Button(
                        onClick = onGetStarted,
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.secondary,
                            contentColor = MaterialTheme.colorScheme.onSecondary
                        ),
                        modifier = Modifier
                            .height(50.dp)
                            .widthIn(min = 200.dp)
                    ) {
                        Text(stringResource(R.string.get_started), fontWeight = FontWeight.Medium)
                    }
                }
                Spacer(Modifier.height(12.dp))
                WelcomeConsentFooter(
                    onOpenPrivacy = { showPrivacyDialog = true },
                    onOpenTerms = { showTermsDialog = true }
                )
            }
        }
    }

    if (showPrivacyDialog) {
        LegalInfoDialog(
            title = "Privacy Policy & Data Protection",
            icon = Icons.Default.Policy,
            paragraphs = listOf(
                "1. Data Minimization: SmartClass collects only your name, email or phone number, enrolled classes, assignments, submissions, and gradebook records needed for teaching and learning.",
                "2. Encrypted Communication: Messages, coursework, and files sent between your device and the server are end-to-end encrypted in transit with replay protection.",
                "3. Strict Class & Workspace Isolation: Access controls ensure that class streams, rubrics, private feedback, and exam records are visible only to authorized members of each class.",
                "4. On-Device Security: Login credentials are stored in hardware-backed private device storage with cloud app-data backup disabled, and sensitive auth and exam screens apply screen-capture protection.",
                "5. Portability & Consent Controls: You can export your academic archive or deactivate your account under Settings, and approve or revoke guardian summary sharing at any time."
            ),
            onDismiss = { showPrivacyDialog = false }
        )
    }

    if (showTermsDialog) {
        LegalInfoDialog(
            title = "Terms & Conditions",
            icon = Icons.Default.Lock,
            paragraphs = listOf(
                "1. Authorized Institutional Workspace: You agree to access only classes, exams, and educational materials provisioned for your verified role and institution.",
                "2. Credential & Device Stewardship: Keep your login credentials, TOTP MFA secrets, and 12-character class codes confidential. Active device sessions can be audited and revoked anytime from Settings.",
                "3. Academic Auditability & Versioning: Assignment submissions, exam attempts, grading updates, and teacher edit histories are timestamped and securely logged.",
                "4. Classroom Conduct: Stream posts and class comments must adhere to your school's academic code of conduct; instructors may mute discussions or archive completed courses."
            ),
            onDismiss = { showTermsDialog = false }
        )
    }
}

@Composable
private fun WelcomeBrandBadge() {
    Surface(
        modifier = Modifier.size(88.dp),
        shape = RoundedCornerShape(22.dp),
        color = Color(0xFF1E293B),
        shadowElevation = 8.dp
    ) {
        Image(
            painter = painterResource(id = R.drawable.ic_launcher_foreground),
            contentDescription = "SmartClass",
            modifier = Modifier.fillMaxSize().scale(1.32f)
        )
    }
}

@Composable
private fun WelcomeWordmark() {
    Text(
        text = buildAnnotatedString {
            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Smart") }
            withStyle(SpanStyle(fontWeight = FontWeight.Normal, color = MaterialTheme.colorScheme.secondary)) {
                append("Class")
            }
        },
        style = MaterialTheme.typography.headlineMedium
    )
}

@Composable
private fun WelcomeSecurityCard() {
    ScholarisCard(
        modifier = Modifier.fillMaxWidth(),
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        elevation = 0.dp
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(Icons.Default.Shield, null, tint = MaterialTheme.colorScheme.secondary)
            Column(Modifier.weight(1f)) {
                Text(
                    "End-to-End Encrypted Workspace",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    "Protected by end-to-end encrypted communication, hardware-backed device storage, selective screen privacy, and strict class access controls.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun WelcomeConsentFooter(
    onOpenPrivacy: () -> Unit,
    onOpenTerms: () -> Unit
) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = "By continuing, you agree to share contact and course profile details only with authorized members of your classes and accept SmartClass workspace privacy & encryption policies.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )
        Row(
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Privacy Policy",
                style = MaterialTheme.typography.labelMedium.copy(textDecoration = TextDecoration.Underline),
                color = MaterialTheme.colorScheme.secondary,
                modifier = Modifier.clickable(onClick = onOpenPrivacy)
            )
            Text("·", color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                text = "Terms & Conditions",
                style = MaterialTheme.typography.labelMedium.copy(textDecoration = TextDecoration.Underline),
                color = MaterialTheme.colorScheme.secondary,
                modifier = Modifier.clickable(onClick = onOpenTerms)
            )
        }
    }
}

@Composable
fun LegalInfoDialog(
    title: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    paragraphs: List<String>,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.secondary) },
        title = { Text(title, style = MaterialTheme.typography.titleMedium) },
        text = {
            Column(
                modifier = Modifier
                    .heightIn(max = 360.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                paragraphs.forEach { p ->
                    Text(
                        text = p,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        }
    )
}
