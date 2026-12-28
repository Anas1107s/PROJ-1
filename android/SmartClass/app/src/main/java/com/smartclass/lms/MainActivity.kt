package com.smartclass.lms

import android.content.Context
import android.content.res.Configuration
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Bundle
import android.view.WindowManager
import java.util.Locale
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import com.smartclass.lms.presentation.common.LocalAppStrings
import com.smartclass.lms.presentation.common.appStringsFor
import com.smartclass.lms.presentation.common.findLanguageOption
import androidx.fragment.app.FragmentActivity
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.smartclass.lms.data.local.ScreenGuardMode
import com.smartclass.lms.data.repository.AuthRepository
import com.smartclass.lms.presentation.common.SplashIntroScreen
import com.smartclass.lms.presentation.theme.LocalScholarisColors
import com.smartclass.lms.presentation.admin.AdminConsoleScreen
import com.smartclass.lms.presentation.admin.AdminViewModel
import com.smartclass.lms.presentation.admin.RolePermissionControlScreen
import com.smartclass.lms.presentation.analytics.AnalyticsScreen
import com.smartclass.lms.presentation.analytics.AnalyticsViewModel
import com.smartclass.lms.presentation.attendance.AttendanceScreen
import com.smartclass.lms.presentation.attendance.AttendanceViewModel
import com.smartclass.lms.presentation.auth.*
import com.smartclass.lms.presentation.calendar.CalendarScreen
import com.smartclass.lms.presentation.calendar.CalendarTodoViewModel
import com.smartclass.lms.presentation.calendar.TimetableScreen
import com.smartclass.lms.presentation.calendar.TimetableViewModel
import com.smartclass.lms.presentation.calendar.TodoScreen
import com.smartclass.lms.presentation.classdetail.ClassDetailScreen
import com.smartclass.lms.presentation.classdetail.ClassDetailViewModel
import com.smartclass.lms.presentation.classwork.AssignmentDetailScreen
import com.smartclass.lms.presentation.classwork.AssignmentViewModel
import com.smartclass.lms.presentation.classwork.CreateAssignmentScreen
import com.smartclass.lms.presentation.exam.ExamViewModel
import com.smartclass.lms.presentation.exam.ExamsScreen
import com.smartclass.lms.presentation.grading.GradingViewModel
import com.smartclass.lms.presentation.grading.TeacherGradingScreen
import com.smartclass.lms.presentation.home.ArchivedClassesScreen
import com.smartclass.lms.presentation.home.ClassroomFoldersScreen
import com.smartclass.lms.presentation.home.CreateClassScreen
import com.smartclass.lms.presentation.home.HomeDashboardScreen
import com.smartclass.lms.presentation.home.HomeViewModel
import com.smartclass.lms.presentation.home.JoinClassScreen
import com.smartclass.lms.presentation.home.OfflineFilesScreen
import com.smartclass.lms.presentation.notification.NotificationCenterScreen
import com.smartclass.lms.presentation.notification.NotificationSettingsScreen
import com.smartclass.lms.presentation.parent.ParentPortalScreen
import com.smartclass.lms.presentation.parent.ParentViewModel
import com.smartclass.lms.presentation.notification.NotificationViewModel
import com.smartclass.lms.presentation.profile.ClassSettingsScreen
import com.smartclass.lms.presentation.profile.HelpScreen
import com.smartclass.lms.presentation.profile.ProfileSettingsScreen
import com.smartclass.lms.presentation.profile.ProfileSettingsViewModel
import com.smartclass.lms.presentation.search.GlobalSearchScreen
import com.smartclass.lms.presentation.search.SearchViewModel
import com.smartclass.lms.presentation.theme.SmartClassTheme
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : FragmentActivity() {

    @Inject lateinit var authRepository: AuthRepository

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            val profileVm: ProfileSettingsViewModel = hiltViewModel()
            val uiPrefs by profileVm.uiPreferences.collectAsState()
            val isOffline by rememberConnectivityState()

            SmartClassTheme(
                themeMode = uiPrefs.themeMode,
                fontScale = uiPrefs.fontScale,
                highContrast = uiPrefs.highContrast
            ) {
                val isDarkTheme = LocalScholarisColors.current.isDark
                var showSplash by rememberSaveable { mutableStateOf(true) }

                @Suppress("DEPRECATION")
                LaunchedEffect(uiPrefs.language) {
                    val loc = Locale.forLanguageTag(uiPrefs.language)
                    Locale.setDefault(loc)
                    val cfg = Configuration(resources.configuration)
                    cfg.setLocale(loc)
                    resources.updateConfiguration(cfg, resources.displayMetrics)
                }

                val appStrings = remember(uiPrefs.language) { appStringsFor(uiPrefs.language) }
                val langOption = remember(uiPrefs.language) { findLanguageOption(uiPrefs.language) }
                val layoutDir = if (langOption.isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr

                CompositionLocalProvider(
                    LocalAppStrings provides appStrings,
                    LocalLayoutDirection provides layoutDir
                ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                    contentColor = MaterialTheme.colorScheme.onBackground
                ) {
                    Crossfade(
                        targetState = showSplash,
                        animationSpec = tween(durationMillis = 360),
                        label = "splash_transition"
                    ) { splashActive ->
                        if (splashActive) {
                            SplashIntroScreen(onFinished = { showSplash = false })
                        } else {
                            SmartClassNavHost(
                                authRepository = authRepository,
                                profileVm = profileVm,
                                isOffline = isOffline,
                                onToggleTheme = { profileVm.toggleTheme(isDarkTheme) },
                                onSetScreenGuard = { secure ->
                                    if (secure) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                                    else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                                }
                            )
                        }
                    }
                }
                }
            }
        }
    }

    @Composable
    private fun rememberConnectivityState(): State<Boolean> {
        val state = remember { mutableStateOf(false) }
        DisposableEffect(Unit) {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val active = cm.getNetworkCapabilities(cm.activeNetwork)
            state.value = active?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) != true
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) { state.value = false }
                override fun onLost(network: Network) { state.value = true }
            }
            cm.registerDefaultNetworkCallback(callback)
            onDispose { cm.unregisterNetworkCallback(callback) }
        }
        return state
    }
}

@Composable
fun SmartClassNavHost(
    authRepository: AuthRepository,
    profileVm: ProfileSettingsViewModel,
    isOffline: Boolean,
    onToggleTheme: () -> Unit = {},
    onSetScreenGuard: (Boolean) -> Unit = {}
) {
    val navController = rememberNavController()
    val authVm: AuthViewModel = hiltViewModel()
    val authState by authVm.uiState.collectAsState()
    val uiPrefs by profileVm.uiPreferences.collectAsState()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route

    LaunchedEffect(uiPrefs.screenGuardMode, currentRoute) {
        val sensitive = currentRoute != null && (
            currentRoute == "settings" ||
                currentRoute == "admin" ||
                currentRoute == "admin/permissions" ||
                currentRoute.contains("/exams/")
            )
        val shouldSecure = when (uiPrefs.screenGuardMode) {
            ScreenGuardMode.ALL_SCREENS -> true
            ScreenGuardMode.SENSITIVE_ONLY -> sensitive
            ScreenGuardMode.OFF -> false
        }
        onSetScreenGuard(shouldSecure)
    }

    val authedHomeRoute = "home"

    val startDest = when {
        !uiPrefs.termsAccepted -> "welcome"
        authState.isLoggedIn -> authedHomeRoute
        else -> "login"
    }

    LaunchedEffect(authState.isLoggedIn, authState.isAddingAccount, uiPrefs.termsAccepted) {
        if (!uiPrefs.termsAccepted) {
            navController.navigate("welcome") {
                popUpTo(0) { inclusive = true }
            }
        } else if (authState.isAddingAccount) {
            navController.navigate("login") {
                launchSingleTop = true
            }
        } else if (authState.isLoggedIn) {
            navController.navigate(authedHomeRoute) {
                popUpTo(0) { inclusive = true }
            }
        } else {
            navController.navigate("login") {
                popUpTo(0) { inclusive = true }
            }
        }
    }

    NavHost(navController = navController, startDestination = startDest) {

        composable("welcome") {
            WelcomeOnboardingScreen(
                onGetStarted = {
                    profileVm.acceptTerms()
                    val dest = if (authState.isLoggedIn) authedHomeRoute else "login"
                    navController.navigate(dest) {
                        popUpTo(0) { inclusive = true }
                    }
                }
            )
        }

        composable("login") {
            LoginScreen(
                uiState = authState,
                onLogin = { e, p, m, expectedRole -> authVm.login(e, p, m, expectedRole) },
                onGetGoogleSignInIntent = { authVm.getGoogleSignInIntent() },
                onGoogleSignInResult = { act, data, slug, role, expectedRole ->
                    authVm.handleGoogleSignInResult(act, data, slug, role, expectedRole)
                },
                onSendPhoneOtp = { act, phone -> authVm.sendPhoneOtp(act, phone) },
                onVerifyPhoneOtp = { code, slug, name, role, mfa, expectedRole ->
                    authVm.verifyPhoneOtp(code, slug, name, role, mfa, expectedRole)
                },
                onResetPhoneOtp = { authVm.resetPhoneOtp() },
                onCompleteFirebaseRegistration = { slug, name, role ->
                    authVm.completeFirebaseRegistration(slug, name, role)
                },
                onBiometricSuccess = { authVm.onBiometricUnlocked() },
                onContinueWithoutLogin = { role -> authVm.continueWithoutLogin(role) }, // TEMP TEST PREVIEW
                currentLanguage = uiPrefs.language,
                onSelectLanguage = { lang -> profileVm.setLanguage(lang) },
                onToggleTheme = onToggleTheme,
                onCancelAddAccount = {
                    authVm.cancelAddAccount()
                    navController.popBackStack()
                },
                onNavigateRegister = { authVm.clearError(); navController.navigate("register") },
                onNavigateForgot = { authVm.clearError(); navController.navigate("forgot_password") }
            )
        }


        composable("register") {
            RegisterScreen(
                uiState = authState,
                onSendRegistrationOtp = { e -> authVm.sendEmailOtp(e, "REGISTER") },
                onResetEmailOtp = { authVm.resetEmailOtp() },
                onRegister = { e, p, n, slug, role, otp, instName ->
                    authVm.register(e, p, n, slug, role, otp, instName)
                },
                onToggleTheme = onToggleTheme,
                onBack = { navController.popBackStack() }
            )
        }


        composable("forgot_password") {
            ForgotPasswordScreen(
                uiState = authState,
                onRequestReset = { authVm.forgotPassword(it) },
                onConfirmReset = { t, p -> authVm.resetPassword(t, p) },
                onToggleTheme = onToggleTheme,
                onBack = { navController.popBackStack() }
            )
        }


        composable("home") {
            val session = authState.activeSession ?: return@composable
            val homeVm: HomeViewModel = hiltViewModel()
            val homeState by homeVm.uiState.collectAsState()
            LaunchedEffect(currentRoute, session.userId) {
                if (currentRoute == "home") {
                    homeVm.setSession(session) // TEMP TEST PREVIEW
                    homeVm.refresh()
                }
            }
            HomeDashboardScreen(
                session = session,
                savedAccounts = authRepository.getSavedAccounts(),
                uiState = homeState,
                isOffline = isOffline,
                onRefresh = { homeVm.refresh() },
                onToggleTheme = onToggleTheme,
                onOpenClass = { cid -> navController.navigate("class/$cid") },
                onJoinClass = { code -> homeVm.joinClassByCode(code) },
                onOpenCreateClass = { navController.navigate("create_class") },
                onCreateClass = { n, s, sub, r -> homeVm.createClass(n, s, sub, r) },
                onOpenCalendar = { navController.navigate("calendar") },
                onOpenTimetable = { navController.navigate("timetable") },
                onOpenTodo = { navController.navigate("todo") },
                onOpenNotifications = { navController.navigate("notifications") },
                onOpenSearch = { navController.navigate("search") },
                onOpenAnalytics = { navController.navigate("analytics/student") },
                onOpenParentPortal = { navController.navigate("parent_portal") },
                onOpenAdmin = { navController.navigate("admin") },
                onOpenRolePermissions = { navController.navigate("admin/permissions") },
                onOpenSettings = { navController.navigate("settings") },
                onOpenHelp = { navController.navigate("help") },
                onOpenArchived = { navController.navigate("archived_classes") },
                onOpenOfflineFiles = { navController.navigate("offline_files") },
                onOpenClassroomFolders = { navController.navigate("classroom_folders") },
                onOpenJoinClass = { navController.navigate("join_class") },
                onOpenClassSettings = { cid -> navController.navigate("class/$cid/settings") },
                onHideClass = { cid -> homeVm.hideClass(cid) },
                onReportClassAbuse = { cid, reason -> homeVm.reportClassAbuse(cid, reason) },
                onAddAnotherAccount = { authVm.beginAddAccount() },
                onAcceptInvitation = { token -> homeVm.acceptInvitation(token) },
                onDeclineInvitation = { id -> homeVm.declineInvitation(id) },
                onArchiveClass = { cid -> homeVm.archiveClass(cid) },
                onUnenrollClass = { cid -> homeVm.unenrollClass(cid) },
                onSwitchAccount = { uid -> authVm.switchAccount(uid); homeVm.refresh() },
                onTriggerSync = { homeVm.triggerSync() },
                onClearFeedback = { homeVm.clearFeedback() },
                onSignOut = { authVm.logout() },
                onSelectDashboardRole = { role -> homeVm.selectDashboardRole(role) },
                onSelectGuardianChild = { cid -> homeVm.selectGuardianChild(cid) },
                onSearchQueryChange = { q -> homeVm.onSearchQueryChange(q) },
                onSearchFilterChange = { f -> homeVm.onSearchFilterChange(f) },
                onClearSearch = { homeVm.clearSearch() },
                onOpenAssignment = { cid, aid -> navController.navigate("class/$cid/assignment/$aid") }
            )
        }


        composable("create_class") {
            val session = authState.activeSession
            val allowed = session?.roles?.any { it in listOf("TEACHER", "CO_TEACHER", "ADMIN") } == true
            if (!allowed) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: Teacher or Administrator permission required to create classes",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                val homeVm: HomeViewModel = hiltViewModel()
                val createHomeState by homeVm.uiState.collectAsState()
                CreateClassScreen(
                    isCreating = createHomeState.isCreatingClass,
                    errorMessage = createHomeState.actionFeedback,
                    onCreate = { n, s, sub, r, level ->
                        homeVm.createClass(
                            name = n,
                            section = s,
                            subject = sub,
                            room = r,
                            description = level?.let { "Level: $it" }
                        ) { createdId ->
                            navController.navigate("class/$createdId") {
                                popUpTo("home")
                            }
                        }
                    },
                    onBack = { navController.popBackStack() }
                )
            }
        }

        composable(
            route = "class/{courseId}",
            arguments = listOf(navArgument("courseId") { type = NavType.StringType })
        ) { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val vm: ClassDetailViewModel = hiltViewModel()
            val state by vm.uiState.collectAsState()
            val isTeacher = vm.isTeacher()
            ClassDetailScreen(
                courseId = cid,
                uiState = state,
                isTeacher = isTeacher,
                onBack = { navController.popBackStack() },
                onOpenAssignment = { aid -> navController.navigate("class/$cid/assignment/$aid") },
                onOpenSubmissionsForGrading = { aid -> navController.navigate("class/$cid/grade/$aid") },
                onOpenCreateAssignment = { type -> navController.navigate("class/$cid/create/$type") },
                onOpenExams = { navController.navigate("class/$cid/exams/$isTeacher") },
                onOpenAttendance = { navController.navigate("class/$cid/attendance/$isTeacher") },
                onOpenClassAnalytics = { navController.navigate("analytics/class/$cid") },
                onOpenSettings = { navController.navigate("class/$cid/settings") },
                onOpenEditAssignment = { aid -> navController.navigate("class/$cid/edit/$aid") },
                viewModel = vm
            )
        }


        composable("class/{courseId}/settings") { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val vm: ClassDetailViewModel = hiltViewModel()
            LaunchedEffect(cid) { vm.loadClass(cid) }
            val state by vm.uiState.collectAsState()
            if (!state.isLoading && state.course != null && !vm.isTeacher()) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: Only classroom teachers or administrators can modify classroom settings",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                ClassSettingsScreen(course = state.course, viewModel = vm, onBack = { navController.popBackStack() })
            }
        }


        composable("class/{courseId}/create/{type}") { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val type = backStack.arguments?.getString("type") ?: "ASSIGNMENT"
            val classVm: ClassDetailViewModel = hiltViewModel()
            LaunchedEffect(cid) { classVm.loadClass(cid) }
            val classState by classVm.uiState.collectAsState()
            if (!classState.isLoading && classState.course != null && !classVm.isTeacher()) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: Only classroom teachers can create assignments",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                val vm: AssignmentViewModel = hiltViewModel()
                val state by vm.uiState.collectAsState()
                CreateAssignmentScreen(
                    courseId = cid,
                    initialType = type,
                    uiState = state,
                    viewModel = vm,
                    onBack = { navController.popBackStack() },
                    onOpenExams = { navController.navigate("class/$cid/exams/true") }
                )
            }
        }


        composable("class/{courseId}/edit/{aid}") { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val aid = backStack.arguments?.getString("aid") ?: return@composable
            val classVm: ClassDetailViewModel = hiltViewModel()
            LaunchedEffect(cid) { classVm.loadClass(cid) }
            val classState by classVm.uiState.collectAsState()
            if (!classState.isLoading && classState.course != null && !classVm.isTeacher()) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: Only classroom teachers can edit assignments",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                val vm: AssignmentViewModel = hiltViewModel()
                val state by vm.uiState.collectAsState()
                CreateAssignmentScreen(
                    courseId = cid,
                    initialType = "ASSIGNMENT",
                    uiState = state,
                    viewModel = vm,
                    onBack = { navController.popBackStack() },
                    editAssignmentId = aid,
                    onOpenExams = { navController.navigate("class/$cid/exams/true") }
                )
            }
        }


        composable("class/{courseId}/assignment/{aid}") { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val aid = backStack.arguments?.getString("aid") ?: return@composable
            val vm: AssignmentViewModel = hiltViewModel()
            val state by vm.uiState.collectAsState()
            AssignmentDetailScreen(
                courseId = cid,
                assignmentId = aid,
                uiState = state,
                viewModel = vm,
                onBack = { navController.popBackStack() },
                onOpenExams = { navController.navigate("class/$cid/exams/false") },
                onStartExam = { eid -> navController.navigate("class/$cid/exams/false?autoStartExamId=$eid") }
            )
        }


        composable("class/{courseId}/grade/{aid}") { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val aid = backStack.arguments?.getString("aid") ?: return@composable
            val classVm: ClassDetailViewModel = hiltViewModel()
            LaunchedEffect(cid) { classVm.loadClass(cid) }
            val classState by classVm.uiState.collectAsState()
            if (!classState.isLoading && classState.course != null && !classVm.isTeacher()) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: Only classroom teachers can grade submissions",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                val vm: GradingViewModel = hiltViewModel()
                val state by vm.uiState.collectAsState()
                TeacherGradingScreen(cid, aid, state, vm, onBack = { navController.popBackStack() })
            }
        }


        composable(
            route = "class/{courseId}/exams/{isTeacher}?autoStartExamId={autoStartExamId}",
            arguments = listOf(
                navArgument("courseId") { type = NavType.StringType },
                navArgument("isTeacher") { type = NavType.StringType },
                navArgument("autoStartExamId") { type = NavType.StringType; nullable = true; defaultValue = null }
            )
        ) { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val isTeacher = backStack.arguments?.getString("isTeacher")?.toBoolean() ?: false
            val autoExamId = backStack.arguments?.getString("autoStartExamId")
            val vm: ExamViewModel = hiltViewModel()
            val state by vm.uiState.collectAsState()
            ExamsScreen(cid, isTeacher, state, vm, onBack = { navController.popBackStack() }, autoStartExamId = autoExamId)
        }


        composable("class/{courseId}/attendance/{isTeacher}") { backStack ->
            val cid = backStack.arguments?.getString("courseId") ?: return@composable
            val isTeacher = backStack.arguments?.getString("isTeacher")?.toBoolean() ?: false
            val vm: AttendanceViewModel = hiltViewModel()
            val state by vm.uiState.collectAsState()
            AttendanceScreen(cid, isTeacher, state, vm, onBack = { navController.popBackStack() })
        }


        composable("notifications") {
            val vm: NotificationViewModel = hiltViewModel()
            val state by vm.uiState.collectAsState()
            NotificationCenterScreen(
                uiState = state,
                viewModel = vm,
                onBack = { navController.popBackStack() },
                onOpenSettings = { navController.navigate("notification_settings") }
            )
        }


        composable("notification_settings") {
            val vm: NotificationViewModel = hiltViewModel()
            LaunchedEffect(Unit) { vm.load() }
            val state by vm.uiState.collectAsState()
            NotificationSettingsScreen(state, vm, onBack = { navController.popBackStack() })
        }


        composable("calendar") {
            val vm: CalendarTodoViewModel = hiltViewModel()
            CalendarScreen(
                viewModel = vm,
                onOpenAssignment = { cid, aid -> navController.navigate("class/$cid/assignment/$aid") },
                onBack = { navController.popBackStack() }
            )
        }


        composable("todo") {
            val vm: CalendarTodoViewModel = hiltViewModel()
            TodoScreen(
                viewModel = vm,
                onOpenAssignment = { cid, aid -> navController.navigate("class/$cid/assignment/$aid") },
                onOpenGrading = { cid, aid -> navController.navigate("class/$cid/grade/$aid") },
                onBack = { navController.popBackStack() }
            )
        }


        composable("analytics/student") {
            val vm: AnalyticsViewModel = hiltViewModel()
            AnalyticsScreen(courseId = null, viewModel = vm, onBack = { navController.popBackStack() })
        }


        composable("analytics/class/{cid}") { backStack ->
            val cid = backStack.arguments?.getString("cid")
            val vm: AnalyticsViewModel = hiltViewModel()
            AnalyticsScreen(courseId = cid, viewModel = vm, onBack = { navController.popBackStack() })
        }


        composable("search") {
            val vm: SearchViewModel = hiltViewModel()
            GlobalSearchScreen(
                viewModel = vm,
                onOpenClass = { cid -> navController.navigate("class/$cid") },
                onOpenAssignment = { cid, aid -> navController.navigate("class/$cid/assignment/$aid") },
                onBack = { navController.popBackStack() }
            )
        }


        composable("admin") {
            val roles = authState.activeSession?.roles.orEmpty()
            if (!roles.contains("ADMIN")) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: School Administrator role required",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                val vm: AdminViewModel = hiltViewModel()
                AdminConsoleScreen(viewModel = vm, onBack = { navController.popBackStack() })
            }
        }

        composable("admin/permissions") {
            val roles = authState.activeSession?.roles.orEmpty()
            if (!roles.contains("ADMIN")) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: School Administrator role required",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                val vm: AdminViewModel = hiltViewModel()
                RolePermissionControlScreen(viewModel = vm, onBack = { navController.popBackStack() })
            }
        }

        composable("parent_portal") {
            val roles = authState.activeSession?.roles.orEmpty()
            if (!roles.contains("GUARDIAN") && !roles.contains("ADMIN")) {
                com.smartclass.lms.presentation.common.ErrorStateView(
                    message = "Access denied: Parent/Guardian role required",
                    onRetry = { navController.popBackStack() }
                )
            } else {
                val vm: ParentViewModel = hiltViewModel()
                ParentPortalScreen(
                    viewModel = vm,
                    onBack = { navController.popBackStack() },
                    onOpenNotifications = { navController.navigate("notifications") }
                )
            }
        }

        composable("settings") {
            ProfileSettingsScreen(
                viewModel = profileVm,
                currentDisplayName = authState.activeSession?.displayName.orEmpty(),
                onOpenNotificationSettings = { navController.navigate("notification_settings") },
                onSignOut = { authVm.logout() },
                onBack = { navController.popBackStack() }
            )
        }


        composable("help") {
            HelpScreen(onBack = { navController.popBackStack() })
        }


        composable("archived_classes") {
            val homeVm: HomeViewModel = hiltViewModel()
            val homeState by homeVm.uiState.collectAsState()
            val hiddenList = homeState.courses.filter { it.id in homeState.hiddenCourseIds }
            ArchivedClassesScreen(
                archivedCourses = homeState.archivedCourses,
                hiddenCourses = hiddenList,
                onRestoreClass = { cid -> homeVm.restoreArchivedClass(cid) },
                onUnhideClass = { cid -> homeVm.unhideClass(cid) },
                onOpenClass = { cid -> navController.navigate("class/$cid") },
                onBack = { navController.popBackStack() }
            )
        }

        composable("join_class") {
            val session = authState.activeSession ?: return@composable
            val homeVm: HomeViewModel = hiltViewModel()
            JoinClassScreen(
                session = session,
                onSwitchAccountClick = { authVm.beginAddAccount() },
                onOpenHelp = { navController.navigate("help") },
                onJoin = { code ->
                    homeVm.joinClassByCode(code)
                    navController.popBackStack()
                },
                onBack = { navController.popBackStack() }
            )
        }

        composable("classroom_folders") {
            val homeVm: HomeViewModel = hiltViewModel()
            val homeState by homeVm.uiState.collectAsState()
            ClassroomFoldersScreen(
                courses = homeState.courses,
                onOpenClass = { cid -> navController.navigate("class/$cid") },
                onBack = { navController.popBackStack() }
            )
        }


        composable("offline_files") {
            val homeVm: HomeViewModel = hiltViewModel()
            val homeState by homeVm.uiState.collectAsState()
            OfflineFilesScreen(
                offlineDrafts = homeState.offlineDrafts,
                onTriggerSync = { homeVm.triggerSync() },
                onDeleteDraft = { aid -> homeVm.deleteOfflineDraft(aid) },
                onBack = { navController.popBackStack() },
                onOpenAssignment = { cid, aid -> navController.navigate("class/$cid/assignment/$aid") }
            )
        }


        composable("timetable") {
            val vm: TimetableViewModel = hiltViewModel()
            val roles = authState.activeSession?.roles.orEmpty()
            val isTeacher = roles.any { it == "TEACHER" || it == "CO_TEACHER" || it == "ADMIN" }
            TimetableScreen(
                viewModel = vm,
                isTeacher = isTeacher,
                onOpenClass = { cid -> navController.navigate("class/$cid") },
                onBack = { navController.popBackStack() }
            )
        }
    }
}
