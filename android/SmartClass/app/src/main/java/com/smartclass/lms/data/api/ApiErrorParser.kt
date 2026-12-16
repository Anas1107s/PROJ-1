package com.smartclass.lms.data.api

import org.json.JSONArray
import org.json.JSONObject
import retrofit2.HttpException
import java.io.IOException
import java.net.SocketTimeoutException

/**
 * Extracts user-friendly validation or business error details from NestJS HTTP error JSON bodies
 * (`{ statusCode, message }`) instead of displaying raw "HTTP 400 Bad Request" messages.
 */
fun Throwable.toReadableMessage(fallback: String = "Request failed"): String {
    return when (this) {
        is HttpException -> parseHttpExceptionMessage(this)
        is SocketTimeoutException -> "Connection timed out. Please check your network and retry."
        is IOException -> "Network error: unable to reach SmartClass server."
        else -> message?.takeIf { it.isNotBlank() } ?: fallback
    }
}

private fun parseHttpExceptionMessage(e: HttpException): String {
    val raw = runCatching { e.response()?.errorBody()?.string() }.getOrNull()
    if (!raw.isNullOrBlank()) {
        runCatching {
            val obj = JSONObject(raw)
            if (obj.has("message")) {
                val msgVal = obj.get("message")
                val extracted = when (msgVal) {
                    is JSONArray -> (0 until msgVal.length())
                        .mapNotNull { idx -> msgVal.optString(idx).takeIf { it.isNotBlank() } }
                        .joinToString("; ")
                    is String -> msgVal
                    else -> msgVal?.toString().orEmpty()
                }
                if (extracted.isNotBlank()) return extracted
            }
        }
    }
    return when (e.code()) {
        400 -> "Invalid input (HTTP 400). Please check your entries."
        401 -> "Session expired or unauthorized. Please sign in again."
        403 -> "Permission denied for this action."
        404 -> "Requested item was not found."
        409 -> "Conflict detected. Please refresh and try again."
        429 -> "Too many requests. Please wait a moment and try again."
        else -> "Server error (HTTP ${e.code()})"
    }
}

/**
 * Normalizes strings like "9:00" -> "09:00" and validates 24-hour `HH:mm`. Returns null if invalid.
 */
fun normalizeTime24h(raw: String): String? {
    val trimmed = raw.trim()
    val match = Regex("^([0-9]{1,2}):([0-5][0-9])$").matchEntire(trimmed) ?: return null
    val hour = match.groupValues[1].toIntOrNull() ?: return null
    val minute = match.groupValues[2]
    if (hour !in 0..23) return null
    return "%02d:%s".format(hour, minute)
}

private val DISPOSABLE_EMAIL_DOMAINS = setOf(
    "mailinator.com",
    "tempmail.com",
    "temp-mail.org",
    "10minutemail.com",
    "guerrillamail.com",
    "yopmail.com",
    "trashmail.com",
    "throwawaymail.com",
    "fake.com",
    "fakeemail.com",
    "example.invalid",
    "test.invalid"
)

private val STRICT_EMAIL_REGEX = Regex(
    "^[a-zA-Z0-9.!#\$%&'*+/=?^_`{|}~-]{1,64}@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$"
)

/**
 * Returns null if the email passes strict format & domain checks, or a human-readable error message.
 */
fun validateEmailError(rawEmail: String): String? {
    val email = rawEmail.trim().lowercase()
    if (email.isBlank()) return "Email address is required"
    if (!email.contains('@')) return "Email must include '@' (example: name@gmail.com)"
    if (email.contains(' ')) return "Email cannot contain spaces"
    if (email.length > 254 || email.contains("..") || !STRICT_EMAIL_REGEX.matches(email)) {
        return "Enter a valid email address (example: name@gmail.com)"
    }
    val parts = email.split('@')
    if (parts.size != 2) return "Email must contain exactly one '@'"
    val (local, domain) = parts
    if (local.startsWith('.') || local.endsWith('.')) {
        return "Email username cannot start or end with a dot"
    }
    val tld = domain.substringAfterLast('.', "")
    if (tld.length < 2 || !tld.all { it in 'a'..'z' }) {
        return "Email must include a valid domain ending (example: .com, .edu, .in)"
    }
    if (domain in DISPOSABLE_EMAIL_DOMAINS) {
        return "Disposable or fake email domains are not allowed"
    }
    return null
}

fun isValidEmailAddress(rawEmail: String): Boolean = validateEmailError(rawEmail) == null
