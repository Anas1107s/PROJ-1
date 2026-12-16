package com.smartclass.lms.util

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import com.smartclass.lms.data.api.SmartClassApi
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.ResponseBody
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Shared download/save/share utility for classroom attachments and CSV exports.
 * Persists files to Downloads (Android Q+ MediaStore) and launches FileProvider viewer/share sheets.
 */
@Singleton
class FileDownloadHelper @Inject constructor(
    @ApplicationContext private val context: Context,
    private val api: SmartClassApi
) {
    suspend fun downloadAndOpenAttachment(
        fileId: String,
        displayName: String?
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val response = api.downloadFile(fileId)
            if (!response.isSuccessful) {
                error("Download failed (HTTP ${response.code()})")
            }
            val body = response.body() ?: error("Empty file response")
            val contentType = response.headers()["Content-Type"]
                ?.substringBefore(';')
                ?.trim()
                ?.takeIf { it.isNotBlank() }
                ?: guessMimeType(displayName)
                ?: "application/octet-stream"
            val rawName = displayName?.takeIf { it.isNotBlank() } ?: "attachment_${fileId.take(8)}"
            val safeName = ensureExtension(sanitizeFilename(rawName), contentType)

            val saved = persistResponseBody(body, safeName, contentType)
            openUriWithChooser(saved.contentUri, contentType, "Open $safeName")
            "Saved $safeName (${saved.sizeBytes} bytes)"
        }
    }

    suspend fun exportGradebookCsvAndShare(
        courseId: String,
        courseName: String?
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val response = api.exportGradebookCsv(courseId)
            if (!response.isSuccessful) {
                error("CSV export failed (HTTP ${response.code()})")
            }
            val body = response.body() ?: error("Empty CSV export")
            val slug = sanitizeFilename(courseName ?: "class_${courseId.take(6)}")
            val fileName = "${slug}_grades.csv"

            val saved = persistResponseBody(body, fileName, "text/csv")
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "text/csv"
                putExtra(Intent.EXTRA_STREAM, saved.contentUri)
                putExtra(Intent.EXTRA_SUBJECT, "${courseName ?: "SmartClass"} Gradebook CSV")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(shareIntent, "Share gradebook CSV").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chooser)
            "Exported $fileName (${saved.sizeBytes} bytes)"
        }
    }

    private data class SavedFile(val contentUri: Uri, val sizeBytes: Long)

    private fun persistResponseBody(
        body: ResponseBody,
        safeName: String,
        mimeType: String
    ): SavedFile {
        val bytes = body.bytes()
        val cacheDir = File(context.cacheDir, "downloads").apply { mkdirs() }
        val cacheFile = File(cacheDir, safeName)
        cacheFile.writeBytes(bytes)
        val providerUri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            cacheFile
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runCatching {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/SmartClass")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = context.contentResolver
                val itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (itemUri != null) {
                    resolver.openOutputStream(itemUri)?.use { out -> out.write(bytes) }
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    resolver.update(itemUri, values, null, null)
                }
            }
        }
        return SavedFile(providerUri, bytes.size.toLong())
    }

    private fun openUriWithChooser(uri: Uri, mimeType: String, title: String) {
        val viewIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(viewIntent, title).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(chooser) }
    }

    private fun sanitizeFilename(input: String): String =
        input.trim().replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "file" }

    private fun guessMimeType(name: String?): String? {
        val ext = name?.substringAfterLast('.', "")?.lowercase()?.takeIf { it.isNotBlank() } ?: return null
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
    }

    private fun ensureExtension(name: String, mimeType: String): String {
        if (name.contains('.')) return name
        val ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType)
        return if (!ext.isNullOrBlank()) "$name.$ext" else name
    }
}
