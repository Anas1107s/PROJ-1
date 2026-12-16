package com.smartclass.lms.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Debug
import java.io.File

data class DeviceIntegrityReport(
    val isRootedOrTampered: Boolean,
    val isDebuggerAttached: Boolean,
    val reasons: List<String>
)

/**
 * Client-side OWASP MASVS security checks:
 * - Root / su / test-keys / debugger detection for runtime security posture awareness
 * - Safe external URI launcher blocking javascript:, file:, content:, or intent:// deep-link attacks
 */
object SecurityIntegrityChecker {

    private val KNOWN_SU_PATHS = listOf(
        "/system/bin/su",
        "/system/xbin/su",
        "/sbin/su",
        "/system/sd/xbin/su",
        "/system/bin/.ext/.su",
        "/data/local/su",
        "/data/local/bin/su",
        "/data/local/xbin/su",
        "/su/bin/su"
    )

    fun assessDeviceIntegrity(): DeviceIntegrityReport {
        val reasons = mutableListOf<String>()

        if (KNOWN_SU_PATHS.any { runCatching { File(it).exists() }.getOrDefault(false) }) {
            reasons.add("Privileged su binary detected")
        }
        val buildTags = Build.TAGS.orEmpty()
        if (buildTags.contains("test-keys", ignoreCase = true)) {
            reasons.add("Non-production OS build (test-keys)")
        }
        val debuggerAttached = Debug.isDebuggerConnected() || Debug.waitingForDebugger()
        if (debuggerAttached) {
            reasons.add("Active runtime debugger attached")
        }

        return DeviceIntegrityReport(
            isRootedOrTampered = reasons.any { !it.contains("debugger", ignoreCase = true) },
            isDebuggerAttached = debuggerAttached,
            reasons = reasons
        )
    }

    /**
     * Pure scheme/host validator safe for JVM unit tests and runtime callers.
     */
    fun isSafeExternalUrl(rawUrl: String): Boolean {
        val trimmed = rawUrl.trim()
        val uri = runCatching { java.net.URI(trimmed) }.getOrNull() ?: return false
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme != "https" && scheme != "http") return false
        return !uri.host.isNullOrBlank()
    }

    /**
     * Opens only safe http:// or https:// web URLs in the device browser; blocks arbitrary
     * intent://, file://, content://, or javascript: payloads from untrusted class inputs.
     */
    fun safeOpenExternalUrl(context: Context, rawUrl: String): Boolean {
        if (!isSafeExternalUrl(rawUrl)) return false
        val uri = runCatching { Uri.parse(rawUrl.trim()) }.getOrNull() ?: return false

        return runCatching {
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                addCategory(Intent.CATEGORY_BROWSABLE)
            }
            context.startActivity(intent)
            true
        }.getOrDefault(false)
    }
}
