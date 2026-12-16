package com.smartclass.lms.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "smartclass_prefs")

enum class ThemeMode { SYSTEM, LIGHT, DARK }

enum class ScreenGuardMode { SENSITIVE_ONLY, ALL_SCREENS, OFF }

data class UserUiPreferences(
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val fontScale: Float = 1.0f,
    val highContrast: Boolean = false,
    val language: String = "en",
    val lastSyncTime: String = "",
    val termsAccepted: Boolean = false,
    val screenGuardMode: ScreenGuardMode = ScreenGuardMode.SENSITIVE_ONLY,
    val privacyScreenGuard: Boolean = true,
    val notificationPromptShown: Boolean = false,
    val syncOverCellular: Boolean = true,
    val hiddenCourseIds: Set<String> = emptySet()
)

@Singleton
class AppPreferences @Inject constructor(
    @ApplicationContext private val context: Context
) {
    val uiPreferences: Flow<UserUiPreferences> = context.dataStore.data.map { prefs ->
        UserUiPreferences(
            themeMode = runCatching {
                ThemeMode.valueOf(prefs[KEY_THEME] ?: ThemeMode.SYSTEM.name)
            }.getOrDefault(ThemeMode.SYSTEM),
            fontScale = prefs[KEY_FONT_SCALE] ?: 1.0f,
            highContrast = prefs[KEY_HIGH_CONTRAST] ?: false,
            language = prefs[KEY_LANGUAGE] ?: "en",
            lastSyncTime = prefs[KEY_LAST_SYNC] ?: "",
            termsAccepted = prefs[KEY_TERMS_ACCEPTED] ?: false,
            screenGuardMode = runCatching {
                ScreenGuardMode.valueOf(prefs[KEY_SCREEN_GUARD_MODE] ?: ScreenGuardMode.SENSITIVE_ONLY.name)
            }.getOrDefault(ScreenGuardMode.SENSITIVE_ONLY),
            privacyScreenGuard = (prefs[KEY_PRIVACY_SCREEN_GUARD] ?: true),
            notificationPromptShown = prefs[KEY_NOTIF_PROMPT_SHOWN] ?: false,
            syncOverCellular = prefs[KEY_SYNC_OVER_CELLULAR] ?: true,
            hiddenCourseIds = prefs[KEY_HIDDEN_COURSE_IDS] ?: emptySet()
        )
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.dataStore.edit { it[KEY_THEME] = mode.name }
    }

    suspend fun setFontScale(scale: Float) {
        context.dataStore.edit { it[KEY_FONT_SCALE] = scale.coerceIn(0.85f, 1.5f) }
    }

    suspend fun setHighContrast(enabled: Boolean) {
        context.dataStore.edit { it[KEY_HIGH_CONTRAST] = enabled }
    }

    suspend fun setLanguage(lang: String) {
        context.dataStore.edit { it[KEY_LANGUAGE] = lang }
    }

    suspend fun setLastSyncTime(isoTime: String) {
        context.dataStore.edit { it[KEY_LAST_SYNC] = isoTime }
    }

    suspend fun setTermsAccepted(accepted: Boolean) {
        context.dataStore.edit { it[KEY_TERMS_ACCEPTED] = accepted }
    }

    suspend fun setScreenGuardMode(mode: ScreenGuardMode) {
        context.dataStore.edit {
            it[KEY_SCREEN_GUARD_MODE] = mode.name
            it[KEY_PRIVACY_SCREEN_GUARD] = mode != ScreenGuardMode.OFF
        }
    }

    suspend fun setPrivacyScreenGuard(enabled: Boolean) {
        setScreenGuardMode(if (enabled) ScreenGuardMode.ALL_SCREENS else ScreenGuardMode.OFF)
    }

    suspend fun setNotificationPromptShown(shown: Boolean) {
        context.dataStore.edit { it[KEY_NOTIF_PROMPT_SHOWN] = shown }
    }

    suspend fun setSyncOverCellular(enabled: Boolean) {
        context.dataStore.edit { it[KEY_SYNC_OVER_CELLULAR] = enabled }
    }

    suspend fun hideCourse(courseId: String) {
        context.dataStore.edit {
            val next = (it[KEY_HIDDEN_COURSE_IDS] ?: emptySet()) + courseId
            it[KEY_HIDDEN_COURSE_IDS] = next
        }
    }

    suspend fun unhideCourse(courseId: String) {
        context.dataStore.edit {
            val next = (it[KEY_HIDDEN_COURSE_IDS] ?: emptySet()) - courseId
            it[KEY_HIDDEN_COURSE_IDS] = next
        }
    }

    companion object {
        private val KEY_THEME = stringPreferencesKey("theme_mode")
        private val KEY_FONT_SCALE = floatPreferencesKey("font_scale")
        private val KEY_HIGH_CONTRAST = booleanPreferencesKey("high_contrast")
        private val KEY_LANGUAGE = stringPreferencesKey("language")
        private val KEY_LAST_SYNC = stringPreferencesKey("last_sync_time")
        private val KEY_TERMS_ACCEPTED = booleanPreferencesKey("terms_accepted")
        private val KEY_PRIVACY_SCREEN_GUARD = booleanPreferencesKey("privacy_screen_guard")
        private val KEY_SCREEN_GUARD_MODE = stringPreferencesKey("screen_guard_mode")
        private val KEY_NOTIF_PROMPT_SHOWN = booleanPreferencesKey("notification_prompt_shown")
        private val KEY_SYNC_OVER_CELLULAR = booleanPreferencesKey("sync_over_cellular")
        private val KEY_HIDDEN_COURSE_IDS = stringSetPreferencesKey("hidden_course_ids")
    }
}
