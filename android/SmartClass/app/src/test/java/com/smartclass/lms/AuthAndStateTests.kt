package com.smartclass.lms

import com.google.common.truth.Truth.assertThat
import com.smartclass.lms.data.api.dto.AuthResponseDto
import com.smartclass.lms.data.api.dto.AuthUserDto
import com.smartclass.lms.data.api.dto.RegisterRequest
import com.smartclass.lms.presentation.common.UiState
import kotlinx.serialization.json.Json
import org.junit.Test

class AuthAndStateTests {

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun `register request defaults to unprivileged STUDENT role`() {
        val req = RegisterRequest(
            email = "student@school.edu",
            password = "StrongPassword!123",
            displayName = "Aarav",
            institutionSlug = "demo-academy"
        )
        assertThat(req.role).isEqualTo("STUDENT")
    }

    @Test
    fun `auth response deserializes roles and tokens cleanly`() {
        val raw = """
            {
              "accessToken": "jwt.token.here",
              "refreshToken": "refresh-token",
              "sessionId": "sess-1",
              "expiresIn": 900,
              "user": {
                "id": "u1",
                "email": "teacher@demo.edu",
                "displayName": "Prof. Elena",
                "institutionId": "inst-1",
                "roles": ["TEACHER"]
              }
            }
        """.trimIndent()
        val parsed = json.decodeFromString(AuthResponseDto.serializer(), raw)
        assertThat(parsed.accessToken).isEqualTo("jwt.token.here")
        assertThat(parsed.user?.roles).containsExactly("TEACHER")
    }

    @Test
    fun `ui state variants distinguish loading, empty, success, and error`() {
        val loading: UiState<String> = UiState.Loading
        val empty: UiState<String> = UiState.Empty("No classes")
        val success: UiState<String> = UiState.Success("Data")
        val error: UiState<String> = UiState.Error("Network error")

        assertThat(loading).isInstanceOf(UiState.Loading::class.java)
        assertThat(empty).isInstanceOf(UiState.Empty::class.java)
        assertThat((success as UiState.Success).data).isEqualTo("Data")
        assertThat((error as UiState.Error).message).isEqualTo("Network error")
    }
}
