package com.smartclass.lms.util

import android.content.Context
import android.net.Uri
import androidx.hilt.work.HiltWorker
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.TurnInRequest
import com.smartclass.lms.data.db.dao.SubmissionDraftDao
import com.smartclass.lms.data.local.AppPreferences
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.time.Instant
import java.util.concurrent.TimeUnit

/**
 * WorkManager worker that syncs queued offline submission drafts and attachments
 * reliably with retry, exponential backoff, and idempotency keys when network restores.
 */
@HiltWorker
class OfflineSyncWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val draftDao: SubmissionDraftDao,
    private val api: SmartClassApi,
    private val appPreferences: AppPreferences
) : CoroutineWorker(appContext, workerParams) {

    private val json = Json { ignoreUnknownKeys = true }

    override suspend fun doWork(): Result {
        val pending = draftDao.getPendingSyncDrafts()
        if (pending.isEmpty()) {
            appPreferences.setLastSyncTime(Instant.now().toString())
            return Result.success()
        }

        var hadRetryableFailure = false
        for (draft in pending) {
            try {
                draftDao.upsert(draft.copy(syncStatus = "SYNCING", errorMessage = null))

                val localUris = runCatching {
                    json.decodeFromString<List<String>>(draft.localFileUrisJson)
                }.getOrDefault(emptyList())

                val uploadedIds = mutableListOf<String>()
                for (uriStr in localUris) {
                    val uri = Uri.parse(uriStr)
                    val bytes = applicationContext.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    if (bytes != null) {
                        val mime = applicationContext.contentResolver.getType(uri) ?: "application/octet-stream"
                        val fileName = uri.lastPathSegment?.substringAfterLast('/') ?: "attachment"
                        val part = MultipartBody.Part.createFormData(
                            "file",
                            fileName,
                            bytes.toRequestBody(mime.toMediaTypeOrNull())
                        )
                        val uploaded = api.uploadFile(part)
                        uploadedIds.add(uploaded.id)
                    }
                }

                api.turnInSubmission(
                    courseId = draft.courseId,
                    aid = draft.assignmentId,
                    body = TurnInRequest(
                        textResponse = draft.textResponse.ifBlank { null },
                        fileObjectIds = uploadedIds.ifEmpty { null },
                        idempotencyKey = draft.idempotencyKey,
                        expectedVersion = draft.baseSubmissionVersion,
                        expectedAssignmentUpdatedAt = draft.baseAssignmentUpdatedAt
                    )
                )

                draftDao.upsert(draft.copy(syncStatus = "SYNCED", errorMessage = null))
            } catch (e: retrofit2.HttpException) {
                val msg = e.message() ?: "HTTP ${e.code()}"
                if (e.code() == 409) {
                    draftDao.upsert(
                        draft.copy(
                            syncStatus = "CONFLICT",
                            errorMessage = "Conflict: assignment or submission changed on server while offline. Open to review."
                        )
                    )
                } else if (e.code() in 400..499 && e.code() != 408 && e.code() != 429) {
                    // Authoritative server rejection (e.g. past deadline): surface conflict, do not loop forever
                    draftDao.upsert(draft.copy(syncStatus = "FAILED", errorMessage = "Server rejected: $msg"))
                } else {
                    hadRetryableFailure = true
                    draftDao.upsert(draft.copy(syncStatus = "PENDING_SYNC", errorMessage = msg))
                }
            } catch (e: Exception) {
                hadRetryableFailure = true
                draftDao.upsert(
                    draft.copy(syncStatus = "PENDING_SYNC", errorMessage = e.localizedMessage ?: "Network unavailable")
                )
            }
        }

        appPreferences.setLastSyncTime(Instant.now().toString())
        return if (hadRetryableFailure) Result.retry() else Result.success()
    }

    companion object {
        private const val WORK_NAME = "smartclass_offline_sync"

        fun enqueue(context: Context, allowCellular: Boolean = true) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(if (allowCellular) NetworkType.CONNECTED else NetworkType.UNMETERED)
                .build()

            val request = OneTimeWorkRequestBuilder<OfflineSyncWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .build()

            WorkManager.getInstance(context).enqueueUniqueWork(
                WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                request
            )
        }
    }
}
