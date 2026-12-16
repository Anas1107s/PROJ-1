package com.smartclass.lms.presentation.superadmin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.dto.*
import com.smartclass.lms.data.api.toReadableMessage
import com.smartclass.lms.data.api.validateEmailError
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class SuperAdminSection(val label: String) {
    DASHBOARD("Dashboard"),
    INSTITUTIONS("Institutions"),
    USERS("Users & Security"),
    AUDIT_LOGS("Audit Logs"),
    SETTINGS("Platform Settings")
}

data class SuperAdminUiState(
    val isLoading: Boolean = false,
    val selectedSection: SuperAdminSection = SuperAdminSection.DASHBOARD,
    val dashboard: SuperAdminDashboardDto = SuperAdminDashboardDto(),
    val institutions: List<PlatformInstitutionDto> = emptyList(),
    val selectedInstitutionDetail: PlatformInstitutionDetailDto? = null,
    val institutionSearch: String = "",
    val institutionStatusFilter: String = "ALL",
    val users: List<PlatformUserDto> = emptyList(),
    val userSearch: String = "",
    val userRoleFilter: String = "ADMINS",
    val showSecurityView: Boolean = false,
    val securityIssues: PlatformSecurityIssuesDto = PlatformSecurityIssuesDto(),
    val auditLogs: List<PlatformActivityDto> = emptyList(),
    val auditSearch: String = "",
    val auditEventFilter: String = "ALL",
    val settings: PlatformSettingsDto = PlatformSettingsDto(),
    val feedback: String? = null,
    val error: String? = null
)

@HiltViewModel
class SuperAdminViewModel @Inject constructor(
    private val api: SmartClassApi
) : ViewModel() {

    private val _uiState = MutableStateFlow(SuperAdminUiState())
    val uiState: StateFlow<SuperAdminUiState> = _uiState.asStateFlow()

    fun selectSection(section: SuperAdminSection) {
        _uiState.value = _uiState.value.copy(
            selectedSection = section,
            selectedInstitutionDetail = if (section != SuperAdminSection.INSTITUTIONS) null else _uiState.value.selectedInstitutionDetail
        )
    }

    fun clearFeedback() {
        _uiState.value = _uiState.value.copy(feedback = null, error = null)
    }

    fun loadAll() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            runCatching { api.getSuperAdminDashboard() }
                .onSuccess { dash ->
                    _uiState.value = _uiState.value.copy(dashboard = dash)
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(error = err.toReadableMessage("Access denied or failed to load dashboard"))
                }

            fetchInstitutionsInternal()
            fetchUsersInternal()
            fetchSecurityIssuesInternal()
            fetchAuditLogsInternal()
            fetchSettingsInternal()

            _uiState.value = _uiState.value.copy(isLoading = false)
        }
    }

    private suspend fun fetchInstitutionsInternal() {
        val st = _uiState.value
        runCatching {
            api.listSuperAdminInstitutions(
                search = st.institutionSearch.takeIf { it.isNotBlank() },
                status = st.institutionStatusFilter.takeIf { it != "ALL" }
            )
        }.onSuccess { res ->
            _uiState.value = _uiState.value.copy(institutions = res.items)
        }
    }

    private suspend fun fetchUsersInternal() {
        val st = _uiState.value
        runCatching {
            api.listSuperAdminUsers(
                search = st.userSearch.takeIf { it.isNotBlank() },
                role = st.userRoleFilter
            )
        }.onSuccess { res ->
            _uiState.value = _uiState.value.copy(users = res.items)
        }
    }

    private suspend fun fetchSecurityIssuesInternal() {
        runCatching { api.getPlatformSecurityIssues() }
            .onSuccess { sec ->
                _uiState.value = _uiState.value.copy(securityIssues = sec)
            }
    }

    private suspend fun fetchAuditLogsInternal() {
        val st = _uiState.value
        runCatching {
            api.listPlatformAuditLogs(
                eventType = st.auditEventFilter.takeIf { it != "ALL" },
                search = st.auditSearch.takeIf { it.isNotBlank() }
            )
        }.onSuccess { res ->
            _uiState.value = _uiState.value.copy(auditLogs = res.items)
        }
    }

    private suspend fun fetchSettingsInternal() {
        runCatching { api.getPlatformSettings() }
            .onSuccess { s ->
                _uiState.value = _uiState.value.copy(settings = s)
            }
    }

    fun setInstitutionFilters(search: String, status: String) {
        _uiState.value = _uiState.value.copy(institutionSearch = search, institutionStatusFilter = status)
        viewModelScope.launch { fetchInstitutionsInternal() }
    }

    fun openInstitutionDetail(id: String) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            runCatching { api.getSuperAdminInstitutionDetail(id) }
                .onSuccess { detail ->
                    _uiState.value = _uiState.value.copy(
                        selectedSection = SuperAdminSection.INSTITUTIONS,
                        selectedInstitutionDetail = detail,
                        isLoading = false
                    )
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        feedback = err.toReadableMessage("Failed to load institution details")
                    )
                }
        }
    }

    fun closeInstitutionDetail() {
        _uiState.value = _uiState.value.copy(selectedInstitutionDetail = null)
    }

    fun createInstitution(
        name: String,
        slug: String,
        domain: String,
        contactEmail: String,
        plan: String,
        adminName: String,
        adminEmail: String,
        adminPassword: String
    ) {
        if (name.trim().length < 2 || slug.trim().length < 2) {
            _uiState.value = _uiState.value.copy(feedback = "Institution name and slug are required")
            return
        }
        val cleanContact = contactEmail.trim().takeIf { it.isNotBlank() }
        if (cleanContact != null) {
            val err = validateEmailError(cleanContact)
            if (err != null) {
                _uiState.value = _uiState.value.copy(feedback = err)
                return
            }
        }
        val cleanAdminEmail = adminEmail.trim().takeIf { it.isNotBlank() }
        if (cleanAdminEmail != null) {
            val err = validateEmailError(cleanAdminEmail)
            if (err != null) {
                _uiState.value = _uiState.value.copy(feedback = err)
                return
            }
            if (adminPassword.length < 10) {
                _uiState.value = _uiState.value.copy(feedback = "Initial admin password must be 10+ characters")
                return
            }
        }

        viewModelScope.launch {
            runCatching {
                api.createSuperAdminInstitution(
                    CreatePlatformInstitutionRequest(
                        name = name.trim(),
                        slug = slug.trim().lowercase(),
                        domain = domain.trim().takeIf { it.isNotBlank() },
                        contactEmail = cleanContact,
                        subscriptionPlan = plan,
                        initialAdminEmail = cleanAdminEmail,
                        initialAdminPassword = if (cleanAdminEmail != null) adminPassword else null,
                        initialAdminName = adminName.trim().takeIf { it.isNotBlank() }
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedback = "Institution registered")
                loadAll()
            }.onFailure { err ->
                _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("Failed to create institution"))
            }
        }
    }

    fun updateInstitution(
        id: String,
        name: String,
        domain: String,
        contactEmail: String,
        plan: String,
        subscriptionStatus: String
    ) {
        viewModelScope.launch {
            runCatching {
                api.updateSuperAdminInstitution(
                    id,
                    UpdatePlatformInstitutionRequest(
                        name = name.trim().takeIf { it.length >= 2 },
                        domain = domain.trim().takeIf { it.isNotBlank() },
                        contactEmail = contactEmail.trim().takeIf { it.isNotBlank() },
                        subscriptionPlan = plan,
                        subscriptionStatus = subscriptionStatus
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedback = "Institution updated")
                openInstitutionDetail(id)
                fetchInstitutionsInternal()
                fetchAuditLogsInternal()
            }.onFailure { err ->
                _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("Update failed"))
            }
        }
    }

    fun performInstitutionAction(id: String, action: String, reason: String? = null) {
        viewModelScope.launch {
            runCatching {
                when (action) {
                    "APPROVE" -> api.approveSuperAdminInstitution(id)
                    "REJECT" -> api.rejectSuperAdminInstitution(id, InstitutionReasonRequest(reason))
                    "ACTIVATE" -> api.activateSuperAdminInstitution(id)
                    "SUSPEND" -> api.suspendSuperAdminInstitution(id, InstitutionReasonRequest(reason))
                    "DEACTIVATE" -> api.deactivateSuperAdminInstitution(id, InstitutionReasonRequest(reason))
                    else -> api.activateSuperAdminInstitution(id)
                }
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedback = "Institution status updated")
                if (_uiState.value.selectedInstitutionDetail?.institution?.id == id) {
                    openInstitutionDetail(id)
                }
                loadAll()
            }.onFailure { err ->
                _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("Action failed"))
            }
        }
    }

    fun provisionInstitutionAdmin(instId: String, email: String, displayName: String, password: String) {
        val emailErr = validateEmailError(email)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(feedback = emailErr)
            return
        }
        viewModelScope.launch {
            runCatching {
                api.provisionInstitutionAdmin(
                    instId,
                    ProvisionAdminRequest(
                        email = email.trim().lowercase(),
                        displayName = displayName.trim().takeIf { it.isNotBlank() },
                        password = password.takeIf { it.length >= 10 }
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedback = "Institution administrator assigned")
                openInstitutionDetail(instId)
                fetchUsersInternal()
                fetchAuditLogsInternal()
            }.onFailure { err ->
                _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("Failed to assign administrator"))
            }
        }
    }

    fun revokeInstitutionAdmin(instId: String, userId: String) {
        viewModelScope.launch {
            runCatching { api.revokeInstitutionAdmin(instId, userId) }
                .onSuccess {
                    _uiState.value = _uiState.value.copy(feedback = "Administrator access revoked")
                    openInstitutionDetail(instId)
                    fetchUsersInternal()
                    fetchAuditLogsInternal()
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("Failed to revoke admin"))
                }
        }
    }

    fun setUserFilters(search: String, roleFilter: String, securityTab: Boolean) {
        _uiState.value = _uiState.value.copy(
            userSearch = search,
            userRoleFilter = roleFilter,
            showSecurityView = securityTab
        )
        viewModelScope.launch {
            if (securityTab) fetchSecurityIssuesInternal() else fetchUsersInternal()
        }
    }

    fun createSuperAdmin(name: String, email: String, password: String) {
        val emailErr = validateEmailError(email)
        if (emailErr != null) {
            _uiState.value = _uiState.value.copy(feedback = emailErr)
            return
        }
        if (name.trim().length < 2 || password.length < 10) {
            _uiState.value = _uiState.value.copy(feedback = "Name (2+ chars) and password (10+ chars) required")
            return
        }
        viewModelScope.launch {
            runCatching {
                api.createSuperAdminAccount(
                    CreateSuperAdminRequest(
                        email = email.trim().lowercase(),
                        password = password,
                        displayName = name.trim()
                    )
                )
            }.onSuccess {
                _uiState.value = _uiState.value.copy(feedback = "Super Admin account created")
                loadAll()
            }.onFailure { err ->
                _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("Failed to create Super Admin"))
            }
        }
    }

    fun toggleUserActive(userId: String, currentlyActive: Boolean) {
        viewModelScope.launch {
            runCatching {
                if (currentlyActive) api.suspendPlatformUser(userId) else api.activatePlatformUser(userId)
            }.onSuccess {
                _uiState.value = _uiState.value.copy(
                    feedback = if (currentlyActive) "Account suspended & sessions revoked" else "Account activated"
                )
                fetchUsersInternal()
                fetchSecurityIssuesInternal()
                fetchAuditLogsInternal()
            }.onFailure { err ->
                _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("User update failed"))
            }
        }
    }

    fun setAuditFilters(search: String, eventType: String) {
        _uiState.value = _uiState.value.copy(auditSearch = search, auditEventFilter = eventType)
        viewModelScope.launch { fetchAuditLogsInternal() }
    }

    fun updateSettings(req: UpdatePlatformSettingsRequest) {
        viewModelScope.launch {
            runCatching { api.updatePlatformSettings(req) }
                .onSuccess { saved ->
                    _uiState.value = _uiState.value.copy(
                        settings = saved,
                        feedback = "Platform settings saved to database"
                    )
                    fetchAuditLogsInternal()
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(feedback = err.toReadableMessage("Failed to update settings"))
                }
        }
    }
}
