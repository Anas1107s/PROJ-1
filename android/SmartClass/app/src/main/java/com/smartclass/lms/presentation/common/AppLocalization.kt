package com.smartclass.lms.presentation.common

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import java.util.Locale

data class AppLanguageOption(
    val code: String,
    val nativeName: String,
    val englishName: String,
    val region: String,
    val isRtl: Boolean = false
)

/**
 * 25 major widely used languages across India (12) and globally (13).
 */
val SUPPORTED_APP_LANGUAGES: List<AppLanguageOption> = listOf(
    // India (12)
    AppLanguageOption("en", "English", "English", "India / Global"),
    AppLanguageOption("hi", "हिन्दी", "Hindi", "India"),
    AppLanguageOption("ta", "தமிழ்", "Tamil", "India"),
    AppLanguageOption("te", "తెలుగు", "Telugu", "India"),
    AppLanguageOption("kn", "ಕನ್ನಡ", "Kannada", "India"),
    AppLanguageOption("ml", "മലയാളം", "Malayalam", "India"),
    AppLanguageOption("mr", "मराठी", "Marathi", "India"),
    AppLanguageOption("bn", "বাংলা", "Bengali", "India"),
    AppLanguageOption("gu", "ગુજરાતી", "Gujarati", "India"),
    AppLanguageOption("pa", "ਪੰਜਾਬੀ", "Punjabi", "India"),
    AppLanguageOption("or", "ଓଡ଼ିଆ", "Odia", "India"),
    AppLanguageOption("ur", "اردو", "Urdu", "India", isRtl = true),
    // International (13)
    AppLanguageOption("es", "Español", "Spanish", "Global"),
    AppLanguageOption("fr", "Français", "French", "Global"),
    AppLanguageOption("de", "Deutsch", "German", "Global"),
    AppLanguageOption("pt", "Português", "Portuguese", "Global"),
    AppLanguageOption("it", "Italiano", "Italian", "Global"),
    AppLanguageOption("ar", "العربية", "Arabic", "Global", isRtl = true),
    AppLanguageOption("zh", "中文", "Chinese (Simplified)", "Global"),
    AppLanguageOption("ja", "日本語", "Japanese", "Global"),
    AppLanguageOption("ko", "한국어", "Korean", "Global"),
    AppLanguageOption("ru", "Русский", "Russian", "Global"),
    AppLanguageOption("id", "Bahasa Indonesia", "Indonesian", "Global"),
    AppLanguageOption("ms", "Bahasa Melayu", "Malay", "Global"),
    AppLanguageOption("tr", "Türkçe", "Turkish", "Global"),
)

fun findLanguageOption(code: String): AppLanguageOption =
    SUPPORTED_APP_LANGUAGES.firstOrNull { it.code.equals(code, ignoreCase = true) }
        ?: SUPPORTED_APP_LANGUAGES.first()

fun formatRupee(amount: Double): String =
    String.format(Locale("en", "IN"), "₹%,.2f", amount)

data class AppStrings(
    val languageLabel: String = "Language",
    val selectLanguage: String = "Select Language",
    val searchLanguages: String = "Search language...",
    val welcomeBack: String = "Welcome back",
    val signInSubtitle: String = "Sign in to access your classes, coursework, and grades.",
    val passwordTab: String = "Password",
    val phoneTab: String = "Phone",
    val signInAs: String = "Sign in as",
    val selectRolePrompt: String = "Please select your role to continue.",
    val emailAddress: String = "Email address",
    val password: String = "Password",
    val forgotPassword: String = "Forgot password?",
    val signIn: String = "Sign in",
    val continueWithGoogle: String = "Continue with Google",
    val createAccount: String = "Create account",
    val noAccountPrompt: String = "Don't have an account?",
    val fullName: String = "Full name",
    val selectYourRole: String = "Select your role",
    val sendEmailOtp: String = "Send Email OTP",
    val roleStudent: String = "Student",
    val roleTeacher: String = "Teacher",
    val roleParent: String = "Parent",
    val roleAdmin: String = "Admin",
    val classes: String = "Classes",
    val calendar: String = "Calendar",
    val timetable: String = "Timetable",
    val notifications: String = "Notifications",
    val todo: String = "To-do",
    val toReview: String = "To review",
    val offlineFiles: String = "Offline files",
    val archivedClasses: String = "Archived classes",
    val classroomFolders: String = "Classroom folders",
    val analytics: String = "Grades & Analytics",
    val parentPortal: String = "Parent & Guardian Portal",
    val adminConsole: String = "Admin Console",
    val permissions: String = "Permissions",
    val settings: String = "Settings",
    val help: String = "Help & feedback",
    val signOut: String = "Sign out",
    val switchTheme: String = "Switch Light / Dark theme",
    val search: String = "Search",
    val accessibilityLanguage: String = "Accessibility & Language",
    val financialRecords: String = "Financial Records",
    val teachersRecords: String = "Teachers Records",
    val studentRecords: String = "Student Records",
    val officeStaffRecords: String = "Office Staff Records",
    val managementRecords: String = "Institution Management Records",
    val collected: String = "Collected",
    val pending: String = "Pending",
    val overdue: String = "Overdue",
    val payrollExpenses: String = "Payroll & Expenses",
    val netBalance: String = "Net Balance",
    val addRecord: String = "Add Record",
    val students: String = "Students",
    val teachers: String = "Teachers",
    val parents: String = "Parents",
    val classrooms: String = "Classrooms",
    val attendance: String = "Attendance",
    val missing: String = "Missing",
    val upcomingExams: String = "Upcoming Exams",
    val assignments: String = "Assignments",
    val markPaid: String = "Mark Paid",
    val delete: String = "Delete",
    val save: String = "Save",
    val cancel: String = "Cancel",
    val close: String = "Close",
    val searchTeacherPlaceholder: String = "Search student, assignment, or marks...",
    val searchAdminPlaceholder: String = "Search student, teacher, class, or finance record...",
    val all: String = "All",
    val marks: String = "Marks",
    val financials: String = "Financials",
    val studentHub: String = "STUDENT HUB",
    val teacherWorkspace: String = "TEACHER WORKSPACE",
    val parentCorner: String = "PARENT CORNER",
    val administration: String = "ADMINISTRATION",
    val institutionOverview: String = "Institution Overview",
    val assignmentCompletion: String = "Assignment Completion",
    val submissionsToReview: String = "Submissions to Review",
    val recentAuditActivity: String = "Recent Audit Activity",
    val teacherNotesFeedback: String = "Teacher Notes & Feedback",
    val completion: String = "Completion",
)

val LocalAppStrings = staticCompositionLocalOf { appStringsFor("en") }

fun appStringsFor(code: String): AppStrings = when (code.lowercase(Locale.ROOT)) {
    "hi" -> AppStrings(
        languageLabel = "भाषा", selectLanguage = "भाषा चुनें", searchLanguages = "भाषा खोजें...",
        welcomeBack = "वापसी पर स्वागत है", signInSubtitle = "अपनी कक्षाओं, असाइनमेंट और अंकों के लिए साइन इन करें।",
        passwordTab = "पासवर्ड", phoneTab = "फ़ोन", signInAs = "इस रूप में साइन इन करें",
        selectRolePrompt = "जारी रखने के लिए कृपया अपनी भूमिका चुनें।",
        emailAddress = "ईमेल पता", password = "पासवर्ड", forgotPassword = "पासवर्ड भूल गए?",
        signIn = "साइन इन", continueWithGoogle = "Google के साथ जारी रखें",
        createAccount = "खाता बनाएं", noAccountPrompt = "खाता नहीं है?", fullName = "पूरा नाम",
        selectYourRole = "अपनी भूमिका चुनें", sendEmailOtp = "ईमेल OTP भेजें",
        roleStudent = "छात्र", roleTeacher = "शिक्षक", roleParent = "अभिभावक", roleAdmin = "एडमिन",
        classes = "कक्षाएं", calendar = "कैलेंडर", timetable = "समय सारिणी", notifications = "सूचनाएं",
        todo = "कार्य सूची", toReview = "समीक्षा हेतु", offlineFiles = "ऑफ़लाइन फ़ाइलें",
        archivedClasses = "संग्रहीत कक्षाएं", classroomFolders = "कक्षा फ़ोल्डर", analytics = "अंक और विश्लेषण",
        parentPortal = "अभिभावक पोर्टल", adminConsole = "एडमिन कंसोल", permissions = "अनुमतियां",
        settings = "सेटिंग्स", help = "सहायता और फ़ीडबैक", signOut = "साइन आउट",
        switchTheme = "लाइट / डार्क थीम बदलें", search = "खोजें", accessibilityLanguage = "सुगमता और भाषा",
        financialRecords = "वित्तीय रिकॉर्ड", teachersRecords = "शिक्षकों के रिकॉर्ड",
        studentRecords = "छात्रों के रिकॉर्ड", officeStaffRecords = "कार्यालय स्टाफ रिकॉर्ड",
        managementRecords = "संस्थान प्रबंधन रिकॉर्ड", collected = "एकत्रित", pending = "लंबित",
        overdue = "बकाया", payrollExpenses = "वेतन और व्यय", netBalance = "शुद्ध शेष",
        addRecord = "रिकॉर्ड जोड़ें", students = "छात्र", teachers = "शिक्षक", parents = "अभिभावक",
        classrooms = "कक्षाएं", attendance = "उपस्थिति", missing = "छूटा हुआ",
        upcomingExams = "आगामी परीक्षाएं", assignments = "असाइनमेंट", markPaid = "भुगतान चिह्नित करें",
        delete = "हटाएं", save = "सहेजें", cancel = "रद्द करें", close = "बंद करें",
        searchTeacherPlaceholder = "छात्र, असाइनमेंट या अंक खोजें...",
        searchAdminPlaceholder = "छात्र, शिक्षक, कक्षा या वित्तीय रिकॉर्ड खोजें...",
        all = "सभी", marks = "अंक", financials = "वित्तीय",
        studentHub = "छात्र केंद्र", teacherWorkspace = "शिक्षक कार्यक्षेत्र", parentCorner = "अभिभावक अनुभाग",
        administration = "प्रशासन", institutionOverview = "संस्थान सारांश",
        assignmentCompletion = "असाइनमेंट पूर्णता", submissionsToReview = "समीक्षा हेतु प्रस्तुतियां",
        recentAuditActivity = "हाल की ऑडिट गतिविधि", teacherNotesFeedback = "शिक्षक टिप्पणियां", completion = "पूर्णता"
    )
    "ta" -> AppStrings(
        languageLabel = "மொழி", selectLanguage = "மொழியைத் தேர்ந்தெடுக்கவும்", searchLanguages = "மொழியைத் தேடு...",
        welcomeBack = "மீண்டும் வருக", signInSubtitle = "உங்கள் வகுப்புகள், பணிகள் மற்றும் மதிப்பெண்களைப் பார்க்க உள்நுழையவும்.",
        passwordTab = "கடவுச்சொல்", phoneTab = "தொலைபேசி", signInAs = "உள்நுழையும் பங்கு",
        selectRolePrompt = "தொடர உங்கள் பங்கைத் தேர்ந்தெடுக்கவும்.",
        emailAddress = "மின்னஞ்சல் முகவரி", password = "கடவுச்சொல்", forgotPassword = "கடவுச்சொல் மறந்ததா?",
        signIn = "உள்நுழை", continueWithGoogle = "Google மூலம் தொடர்",
        createAccount = "கணக்கு உருவாக்கு", noAccountPrompt = "கணக்கு இல்லையா?", fullName = "முழு பெயர்",
        selectYourRole = "உங்கள் பங்கைத் தேர்ந்தெடுக்கவும்", sendEmailOtp = "மின்னஞ்சல் OTP அனுப்பு",
        roleStudent = "மாணவர்", roleTeacher = "ஆசிரியர்", roleParent = "பெற்றோர்", roleAdmin = "நிர்வாகி",
        classes = "வகுப்புகள்", calendar = "நாட்காட்டி", timetable = "கால அட்டவணை", notifications = "அறிவிப்புகள்",
        todo = "செய்ய வேண்டியவை", toReview = "மதிப்பீடு செய்ய", offlineFiles = "ஆஃப்லைன் கோப்புகள்",
        archivedClasses = "காப்பக வகுப்புகள்", classroomFolders = "வகுப்பறை கோப்புறைகள்", analytics = "மதிப்பெண்கள் & பகுப்பாய்வு",
        parentPortal = "பெற்றோர் போர்டல்", adminConsole = "நிர்வாக மையம்", permissions = "அனுமதிகள்",
        settings = "அமைப்புகள்", help = "உதவி & கருத்து", signOut = "வெளியேறு",
        switchTheme = "ஒளி / இருள் தீம் மாற்று", search = "தேடு", accessibilityLanguage = "அணுகல்தன்மை & மொழி",
        financialRecords = "நிதிப் பதிவுகள்", teachersRecords = "ஆசிரியர் பதிவுகள்",
        studentRecords = "மாணவர் பதிவுகள்", officeStaffRecords = "அலுவலக பணியாளர் பதிவுகள்",
        managementRecords = "நிறுவன மேலாண்மை பதிவுகள்", collected = "வசூலிக்கப்பட்டது", pending = "நிலுவை",
        overdue = "தாமதம்", payrollExpenses = "சம்பளம் & செலவுகள்", netBalance = "நிகர இருப்பு",
        addRecord = "பதிவு சேர்", students = "மாணவர்கள்", teachers = "ஆசிரியர்கள்", parents = "பெற்றோர்கள்",
        classrooms = "வகுப்பறைகள்", attendance = "வருகை", missing = "விடுபட்டவை",
        upcomingExams = "வரவிருக்கும் தேர்வுகள்", assignments = "பணிகள்", markPaid = "செலுத்தியதாக குறி",
        delete = "நீக்கு", save = "சேமி", cancel = "ரத்து", close = "மூடு",
        searchTeacherPlaceholder = "மாணவர், பணி அல்லது மதிப்பெண் தேடு...",
        searchAdminPlaceholder = "மாணவர், ஆசிரியர், வகுப்பு அல்லது நிதிப் பதிவு தேடு...",
        all = "அனைத்தும்", marks = "மதிப்பெண்கள்", financials = "நிதி",
        studentHub = "மாணவர் மையம்", teacherWorkspace = "ஆசிரியர் பணியிடம்", parentCorner = "பெற்றோர் பகுதி",
        administration = "நிர்வாகம்", institutionOverview = "நிறுவன சுருக்கம்",
        assignmentCompletion = "பணி நிறைவு", submissionsToReview = "மதிப்பாய்வு செய்ய வேண்டியவை",
        recentAuditActivity = "சமீபத்திய செயல்பாடு", teacherNotesFeedback = "ஆசிரியர் குறிப்புகள்", completion = "நிறைவு"
    )
    "te" -> AppStrings(
        languageLabel = "భాష", selectLanguage = "భాషను ఎంచుకోండి", searchLanguages = "భాషను వెతకండి...",
        welcomeBack = "తిరిగి స్వాగతం", signInSubtitle = "మీ తరగతులు, అసైన్‌మెంట్లు మరియు మార్కుల కోసం సైన్ ఇన్ చేయండి.",
        passwordTab = "పాస్‌వర్డ్", phoneTab = "ఫోన్", signInAs = "ఈ పాత్రగా సైన్ ఇన్ చేయండి",
        selectRolePrompt = "కొనసాగడానికి మీ పాత్రను ఎంచుకోండి.",
        emailAddress = "ఇమెయిల్ చిరునామా", password = "పాస్‌వర్డ్", forgotPassword = "పాస్‌వర్డ్ మర్చిపోయారా?",
        signIn = "సైన్ ఇన్", continueWithGoogle = "Google తో కొనసాగండి",
        createAccount = "ఖాతా సృష్టించండి", noAccountPrompt = "ఖాతా లేదా?", fullName = "పూర్తి పేరు",
        selectYourRole = "మీ పాత్రను ఎంచుకోండి", sendEmailOtp = "ఇమెయిల్ OTP పంపండి",
        roleStudent = "విద్యార్థి", roleTeacher = "ఉపాధ్యాయుడు", roleParent = "తల్లిదండ్రులు", roleAdmin = "అడ్మిన్",
        classes = "తరగతులు", calendar = "క్యాలెండర్", timetable = "సమయ పట్టిక", notifications = "నోటిఫికేషన్లు",
        todo = "చేయవలసినవి", toReview = "సమీక్షకు", settings = "సెట్టింగ్స్", signOut = "సైన్ అవుట్",
        adminConsole = "అడ్మిన్ కన్సోల్", permissions = "అనుమతులు", search = "వెతకండి",
        accessibilityLanguage = "సౌలభ్యం & భాష", financialRecords = "ఆర్థిక రికార్డులు",
        teachersRecords = "ఉపాధ్యాయుల రికార్డులు", studentRecords = "విద్యార్థుల రికార్డులు",
        officeStaffRecords = "ఆఫీసు సిబ్బంది రికార్డులు", managementRecords = "సంస్థ నిర్వహణ రికార్డులు",
        collected = "వసూలు", pending = "పెండింగ్", overdue = "గడువు ముగిసినవి",
        payrollExpenses = "జీతాలు & ఖర్చులు", netBalance = "నికర నిల్వ", addRecord = "రికార్డు జోడించు",
        students = "విద్యార్థులు", teachers = "ఉపాధ్యాయులు", parents = "తల్లిదండ్రులు",
        classrooms = "తరగతి గదులు", attendance = "హాజరు", missing = "తప్పినవి",
        upcomingExams = "రాబోయే పరీక్షలు", assignments = "అసైన్‌మెంట్లు", markPaid = "చెల్లించినట్లు గుర్తు",
        delete = "తొలగించు", save = "సేవ్", cancel = "రద్దు", close = "మూసివేయి", all = "అన్నీ", marks = "మార్కులు",
        financials = "ఆర్థికం", studentHub = "విద్యార్థి కేంద్రం", teacherWorkspace = "ఉపాధ్యాయ కార్యస్థలం",
        parentCorner = "తల్లిదండ్రుల విభాగం", administration = "పరిపాలన", institutionOverview = "సంస్థ అవలోకనం"
    )
    "kn" -> AppStrings(
        languageLabel = "ಭಾಷೆ", selectLanguage = "ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ", searchLanguages = "ಭಾಷೆ ಹುಡುಕಿ...",
        welcomeBack = "ಮತ್ತೆ ಸ್ವಾಗತ", signInSubtitle = "ನಿಮ್ಮ ತರಗತಿಗಳು, ಕಾರ್ಯಗಳು ಮತ್ತು ಅಂಕಗಳಿಗಾಗಿ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        passwordTab = "ಪಾಸ್‌ವರ್ಡ್", phoneTab = "ಫೋನ್", signInAs = "ಸೈನ್ ಇನ್ ಪಾತ್ರ",
        selectRolePrompt = "ಮುಂದುವರಿಯಲು ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
        emailAddress = "ಇಮೇಲ್ ವಿಳಾಸ", password = "ಪಾಸ್‌ವರ್ಡ್", forgotPassword = "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿದ್ದೀರಾ?",
        signIn = "ಸೈನ್ ಇನ್", continueWithGoogle = "Google ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ",
        createAccount = "ಖಾತೆ ರಚಿಸಿ", noAccountPrompt = "ಖಾತೆ ಇಲ್ಲವೇ?", fullName = "ಪೂರ್ಣ ಹೆಸರು",
        roleStudent = "ವಿದ್ಯಾರ್ಥಿ", roleTeacher = "ಶಿಕ್ಷಕರು", roleParent = "ಪೋಷಕರು", roleAdmin = "ಅಡ್ಮಿನ್",
        classes = "ತರಗತಿಗಳು", calendar = "ಕ್ಯಾಲೆಂಡರ್", timetable = "ವೇಳಾಪಟ್ಟಿ", notifications = "ಸೂಚನೆಗಳು",
        settings = "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", signOut = "ಸೈನ್ ಔಟ್", adminConsole = "ಅಡ್ಮಿನ್ ಕನ್ಸೋಲ್",
        permissions = "ಅನುಮತಿಗಳು", search = "ಹುಡುಕಿ", accessibilityLanguage = "ಭಾಷೆ & ಪ್ರವೇಶಸೌಲಭ್ಯ",
        financialRecords = "ಹಣಕಾಸು ದಾಖಲೆಗಳು", teachersRecords = "ಶಿಕ್ಷಕರ ದಾಖಲೆಗಳು",
        studentRecords = "ವಿದ್ಯಾರ್ಥಿಗಳ ದಾಖಲೆಗಳು", officeStaffRecords = "ಕಚೇರಿ ಸಿಬ್ಬಂದಿ ದಾಖಲೆಗಳು",
        managementRecords = "ಸಂಸ್ಥೆ ನಿರ್ವಹಣಾ ದಾಖಲೆಗಳು", collected = "ಸಂಗ್ರಹಿಸಿದ", pending = "ಬಾಕಿ",
        payrollExpenses = "ವೇತನ & ವೆಚ್ಚಗಳು", netBalance = "ನಿವ್ವಳ ಬ್ಯಾಲೆನ್ಸ್", addRecord = "ದಾಖಲೆ ಸೇರಿಸಿ",
        students = "ವಿದ್ಯಾರ್ಥಿಗಳು", teachers = "ಶಿಕ್ಷಕರು", parents = "ಪೋಷಕರು", attendance = "ಹಾಜರಾತಿ",
        upcomingExams = "ಮುಂಬರುವ ಪರೀಕ್ಷೆಗಳು", assignments = "ಅಸೈನ್‌ಮೆಂಟ್‌ಗಳು", all = "ಎಲ್ಲಾ", marks = "ಅಂಕಗಳು",
        financials = "ಹಣಕಾಸು", save = "ಉಳಿಸಿ", cancel = "ರದ್ದು", delete = "ಅಳಿಸಿ", close = "ಮುಚ್ಚಿ"
    )
    "ml" -> AppStrings(
        languageLabel = "ഭാഷ", selectLanguage = "ഭാഷ തിരഞ്ഞെടുക്കുക", searchLanguages = "ഭാഷ തിരയുക...",
        welcomeBack = "തിരികെ സ്വാഗതം", signInSubtitle = "ക്ലാസുകളും അസൈൻമെന്റുകളും മാർക്കുകളും കാണാൻ സൈൻ ഇൻ ചെയ്യുക.",
        passwordTab = "പാസ്‌വേഡ്", phoneTab = "ഫോൺ", signInAs = "ലോഗിൻ പങ്ക്",
        selectRolePrompt = "തുടരാൻ നിങ്ങളുടെ പങ്ക് തിരഞ്ഞെടുക്കുക.",
        emailAddress = "ഇമെയിൽ വിലാസം", password = "പാസ്‌വേഡ്", forgotPassword = "പാസ്‌വേഡ് മറന്നോ?",
        signIn = "സൈൻ ഇൻ", continueWithGoogle = "Google വഴി തുടരുക",
        createAccount = "അക്കൗണ്ട് സൃഷ്ടിക്കുക", noAccountPrompt = "അക്കൗണ്ട് ഇല്ലേ?", fullName = "പൂർണ്ണ നാമം",
        roleStudent = "വിദ്യാർത്ഥി", roleTeacher = "അധ്യാപകൻ", roleParent = "രക്ഷിതാവ്", roleAdmin = "അഡ്മിൻ",
        classes = "ക്ലാസുകൾ", calendar = "കലണ്ടർ", timetable = "ടൈംടേബിൾ", notifications = "അറിയിപ്പുകൾ",
        settings = "ക്രമീകരണങ്ങൾ", signOut = "സൈൻ ഔട്ട്", adminConsole = "അഡ്മിൻ കൺസോൾ",
        permissions = "അനുമതികൾ", search = "തിരയുക", accessibilityLanguage = "ഭാഷയും സൗകര്യങ്ങളും",
        financialRecords = "സാമ്പത്തിക രേഖകൾ", teachersRecords = "അധ്യാപക രേഖകൾ",
        studentRecords = "വിദ്യാർത്ഥി രേഖകൾ", officeStaffRecords = "ഓഫീസ് ജീവനക്കാരുടെ രേഖകൾ",
        managementRecords = "സ്ഥാപന മാനേജ്മെന്റ് രേഖകൾ", collected = "ശേഖരിച്ചത്", pending = "ബാക്കി",
        payrollExpenses = "ശമ്പളവും ചെലവും", netBalance = "അറ്റ ബാലൻസ്", addRecord = "രേഖ ചേർക്കുക",
        students = "വിദ്യാർത്ഥികൾ", teachers = "അധ്യാപകർ", parents = "രക്ഷിതാക്കൾ", attendance = "ഹാജർ",
        upcomingExams = "വരാനിരിക്കുന്ന പരീക്ഷകൾ", assignments = "അസൈൻമെന്റുകൾ", all = "എല്ലാം", marks = "മാർക്കുകൾ",
        financials = "സാമ്പത്തികം", save = "സേവ്", cancel = "റദ്ദാക്കുക", delete = "നീക്കം ചെയ്യുക", close = "അടയ്ക്കുക"
    )
    "mr" -> AppStrings(
        languageLabel = "भाषा", selectLanguage = "भाषा निवडा", searchLanguages = "भाषा शोधा...",
        welcomeBack = "पुन्हा स्वागत आहे", signInSubtitle = "तुमचे वर्ग, गृहपाठ आणि गुण पाहण्यासाठी साइन इन करा.",
        passwordTab = "पासवर्ड", phoneTab = "फोन", signInAs = "म्हणून साइन इन करा",
        selectRolePrompt = "पुढे जाण्यासाठी कृपया तुमची भूमिका निवडा.",
        emailAddress = "ईमेल पत्ता", password = "पासवर्ड", forgotPassword = "पासवर्ड विसरलात?",
        signIn = "साइन इन", continueWithGoogle = "Google सह सुरू ठेवा", createAccount = "खाते तयार करा",
        noAccountPrompt = "खाते नाही?", fullName = "पूर्ण नाव",
        roleStudent = "विद्यार्थी", roleTeacher = "शिक्षक", roleParent = "पालक", roleAdmin = "अॅडमिन",
        classes = "वर्ग", calendar = "कॅलेंडर", timetable = "वेळापत्रक", notifications = "सूचना",
        settings = "सेटिंग्ज", signOut = "साइन आउट", adminConsole = "अॅडमिन कन्सोल",
        permissions = "परवानग्या", search = "शोधा", accessibilityLanguage = "भाषा आणि सुलभता",
        financialRecords = "आर्थिक नोंदी", teachersRecords = "शिक्षक नोंदी",
        studentRecords = "विद्यार्थी नोंदी", officeStaffRecords = "कार्यालय कर्मचारी नोंदी",
        managementRecords = "संस्था व्यवस्थापन नोंदी", collected = "संकलित", pending = "प्रलंबित",
        payrollExpenses = "वेतन आणि खर्च", netBalance = "निव्वळ शिल्लक", addRecord = "नोंद जोडा",
        students = "विद्यार्थी", teachers = "शिक्षक", parents = "पालक", attendance = "उपस्थिती",
        upcomingExams = "आगामी परीक्षा", assignments = "असाइनमेंट्स", all = "सर्व", marks = "गुण",
        financials = "आर्थिक", save = "जतन करा", cancel = "रद्द करा", delete = "हटवा", close = "बंद करा"
    )
    "bn" -> AppStrings(
        languageLabel = "ভাষা", selectLanguage = "ভাষা নির্বাচন করুন", searchLanguages = "ভাষা খুঁজুন...",
        welcomeBack = "আবার স্বাগতম", signInSubtitle = "আপনার ক্লাস, অ্যাসাইনমেন্ট এবং নম্বর দেখতে সাইন ইন করুন।",
        passwordTab = "পাসওয়ার্ড", phoneTab = "ফোন", signInAs = "হিসেবে সাইন ইন করুন",
        selectRolePrompt = "এগিয়ে যেতে আপনার ভূমিকা নির্বাচন করুন।",
        emailAddress = "ইমেল ঠিকানা", password = "পাসওয়ার্ড", forgotPassword = "পাসওয়ার্ড ভুলে গেছেন?",
        signIn = "সাইন ইন", continueWithGoogle = "Google দিয়ে চালিয়ে যান", createAccount = "অ্যাকাউন্ট তৈরি করুন",
        noAccountPrompt = "অ্যাকাউন্ট নেই?", fullName = "পূর্ণ নাম",
        roleStudent = "ছাত্র", roleTeacher = "শিক্ষক", roleParent = "অভিভাবক", roleAdmin = "অ্যাডমিন",
        classes = "ক্লাস", calendar = "ক্যালেন্ডার", timetable = "সময়সূচি", notifications = "বিজ্ঞপ্তি",
        settings = "সেটিংস", signOut = "সাইন আউট", adminConsole = "অ্যাডমিন কনসোল",
        permissions = "অনুমতি", search = "অনুসন্ধান", accessibilityLanguage = "ভাষা ও অ্যাক্সেসিবিলিটি",
        financialRecords = "আর্থিক রেকর্ড", teachersRecords = "শিক্ষকদের রেকর্ড",
        studentRecords = "ছাত্রদের রেকর্ড", officeStaffRecords = "অফিস কর্মী রেকর্ড",
        managementRecords = "প্রতিষ্ঠান ব্যবস্থাপনা রেকর্ড", collected = "সংগৃহীত", pending = "বাকি",
        payrollExpenses = "বেতন ও খরচ", netBalance = "নিট ব্যালেন্স", addRecord = "রেকর্ড যোগ করুন",
        students = "ছাত্র", teachers = "শিক্ষক", parents = "অভিভাবক", attendance = "উপস্থিতি",
        upcomingExams = "আসন্ন পরীক্ষা", assignments = "অ্যাসাইনমেন্ট", all = "সব", marks = "নম্বর",
        financials = "আর্থিক", save = "সংরক্ষণ", cancel = "বাতিল", delete = "মুছুন", close = "বন্ধ"
    )
    "gu" -> AppStrings(
        languageLabel = "ભાષા", selectLanguage = "ભાષા પસંદ કરો", searchLanguages = "ભાષા શોધો...",
        welcomeBack = "ફરી સ્વાગત છે", signInSubtitle = "તમારા વર્ગો, અસાઇનમેન્ટ અને ગુણ જોવા સાઇન ઇન કરો.",
        passwordTab = "પાસવર્ડ", phoneTab = "ફોન", signInAs = "તરીકે સાઇન ઇન કરો",
        selectRolePrompt = "આગળ વધવા તમારી ભૂમિકા પસંદ કરો.",
        emailAddress = "ઈમેઈલ સરનામું", password = "પાસવર્ડ", forgotPassword = "પાસવર્ડ ભૂલી ગયા?",
        signIn = "સાઇન ઇન", continueWithGoogle = "Google સાથે ચાલુ રાખો", createAccount = "ખાતું બનાવો",
        noAccountPrompt = "ખાતું નથી?", fullName = "પૂરું નામ",
        roleStudent = "વિદ્યાર્થી", roleTeacher = "શિક્ષક", roleParent = "વાલી", roleAdmin = "એડમિન",
        classes = "વર્ગો", settings = "સેટિંગ્સ", signOut = "સાઇન આઉટ", adminConsole = "એડમિન કન્સોલ",
        permissions = "પરવાનગીઓ", search = "શોધો", accessibilityLanguage = "ભાષા અને સુલભતા",
        financialRecords = "નાણાકીય રેકોર્ડ્સ", teachersRecords = "શિક્ષક રેકોર્ડ્સ",
        studentRecords = "વિદ્યાર્થી રેકોર્ડ્સ", officeStaffRecords = "ઓફિસ સ્ટાફ રેકોર્ડ્સ",
        managementRecords = "સંસ્થા મેનેજમેન્ટ રેકોર્ડ્સ", collected = "એકત્રિત", pending = "બાકી",
        payrollExpenses = "પગાર અને ખર્ચ", netBalance = "ચોખ્ખી બાકી", addRecord = "રેકોર્ડ ઉમેરો",
        students = "વિદ્યાર્થીઓ", teachers = "શિક્ષકો", parents = "વાલીઓ", attendance = "હાજરી",
        upcomingExams = "આગામી પરીક્ષાઓ", assignments = "અસાઇનમેન્ટ", all = "બધા", marks = "ગુણ",
        financials = "નાણાકીય", save = "સાચવો", cancel = "રદ કરો", delete = "કાઢી નાખો", close = "બંધ"
    )
    "pa" -> AppStrings(
        languageLabel = "ਭਾਸ਼ਾ", selectLanguage = "ਭਾਸ਼ਾ ਚੁਣੋ", searchLanguages = "ਭਾਸ਼ਾ ਖੋਜੋ...",
        welcomeBack = "ਵਾਪਸੀ 'ਤੇ ਸਵਾਗਤ ਹੈ", signInSubtitle = "ਆਪਣੀਆਂ ਕਲਾਸਾਂ ਅਤੇ ਅੰਕ ਦੇਖਣ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ।",
        passwordTab = "ਪਾਸਵਰਡ", phoneTab = "ਫ਼ੋਨ", signInAs = "ਵਜੋਂ ਸਾਈਨ ਇਨ ਕਰੋ",
        selectRolePrompt = "ਜਾਰੀ ਰੱਖਣ ਲਈ ਆਪਣੀ ਭੂਮਿਕਾ ਚੁਣੋ।",
        emailAddress = "ਈਮੇਲ ਪਤਾ", password = "ਪਾਸਵਰਡ", forgotPassword = "ਪਾਸਵਰਡ ਭੁੱਲ ਗਏ?",
        signIn = "ਸਾਈਨ ਇਨ", continueWithGoogle = "Google ਨਾਲ ਜਾਰੀ ਰੱਖੋ", createAccount = "ਖਾਤਾ ਬਣਾਓ",
        noAccountPrompt = "ਖਾਤਾ ਨਹੀਂ ਹੈ?", fullName = "ਪੂਰਾ ਨਾਮ",
        roleStudent = "ਵਿਦਿਆਰਥੀ", roleTeacher = "ਅਧਿਆਪਕ", roleParent = "ਮਾਪੇ", roleAdmin = "ਐਡਮਿਨ",
        classes = "ਕਲਾਸਾਂ", settings = "ਸੈਟਿੰਗਾਂ", signOut = "ਸਾਈਨ ਆਊਟ", adminConsole = "ਐਡਮਿਨ ਕੰਸੋਲ",
        permissions = "ਇਜਾਜ਼ਤਾਂ", search = "ਖੋਜੋ", accessibilityLanguage = "ਭਾਸ਼ਾ ਤੇ ਪਹੁੰਚਯੋਗਤਾ",
        financialRecords = "ਵਿੱਤੀ ਰਿਕਾਰਡ", teachersRecords = "ਅਧਿਆਪਕ ਰਿਕਾਰਡ",
        studentRecords = "ਵਿਦਿਆਰਥੀ ਰਿਕਾਰਡ", officeStaffRecords = "ਦਫ਼ਤਰ ਸਟਾਫ਼ ਰਿਕਾਰਡ",
        managementRecords = "ਸੰਸਥਾ ਪ੍ਰਬੰਧਨ ਰਿਕਾਰਡ", collected = "ਇਕੱਠਾ ਹੋਇਆ", pending = "ਬਕਾਇਆ",
        payrollExpenses = "ਤਨਖ਼ਾਹ ਤੇ ਖਰਚ", netBalance = "ਕੁੱਲ ਬਕਾਇਆ", addRecord = "ਰਿਕਾਰਡ ਜੋੜੋ",
        students = "ਵਿਦਿਆਰਥੀ", teachers = "ਅਧਿਆਪਕ", parents = "ਮਾਪੇ", attendance = "ਹਾਜ਼ਰੀ",
        upcomingExams = "ਆਉਣ ਵਾਲੀਆਂ ਪ੍ਰੀਖਿਆਵਾਂ", assignments = "ਅਸਾਈਨਮੈਂਟ", all = "ਸਭ", marks = "ਅੰਕ",
        financials = "ਵਿੱਤੀ", save = "ਸੰਭਾਲੋ", cancel = "ਰੱਦ ਕਰੋ", delete = "ਹਟਾਓ", close = "ਬੰਦ"
    )
    "or" -> AppStrings(
        languageLabel = "ଭାଷା", selectLanguage = "ଭାଷା ବାଛନ୍ତୁ", searchLanguages = "ଭାଷା ଖୋଜନ୍ତୁ...",
        welcomeBack = "ପୁଣି ସ୍ୱାଗତ", signInSubtitle = "ଆପଣଙ୍କ କ୍ଲାସ୍ ଏବଂ ନମ୍ବର ଦେଖିବାକୁ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ।",
        passwordTab = "ପାସୱାର୍ଡ", phoneTab = "ଫୋନ୍", signInAs = "ଭାବେ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ",
        selectRolePrompt = "ଆଗକୁ ବଢିବାକୁ ଭୂମିକା ବାଛନ୍ତୁ।",
        emailAddress = "ଇମେଲ୍ ଠିକଣା", password = "ପାସୱାର୍ଡ", forgotPassword = "ପାସୱାର୍ଡ ଭୁଲିଗଲେ?",
        signIn = "ସାଇନ୍ ଇନ୍", continueWithGoogle = "Google ସହ ଜାରି ରଖନ୍ତୁ", createAccount = "ଆକାଉଣ୍ଟ ଖୋଲନ୍ତୁ",
        roleStudent = "ଛାତ୍ର", roleTeacher = "ଶିକ୍ଷକ", roleParent = "ଅଭିଭାବକ", roleAdmin = "ଆଡମିନ୍",
        classes = "କ୍ଲାସ୍", settings = "ସେଟିଂସ୍", signOut = "ସାଇନ୍ ଆଉଟ୍", adminConsole = "ଆଡମିନ୍ କନସୋଲ୍",
        search = "ଖୋଜନ୍ତୁ", accessibilityLanguage = "ଭାଷା ଓ ସୁବିଧା",
        financialRecords = "ଆର୍ଥିକ ରେକର୍ଡ", teachersRecords = "ଶିକ୍ଷକ ରେକର୍ଡ",
        studentRecords = "ଛାତ୍ର ରେକର୍ଡ", officeStaffRecords = "ଅଫିସ୍ କର୍ମଚାରୀ ରେକର୍ଡ",
        managementRecords = "ସଂସ୍ଥା ପରିଚାଳନା ରେକର୍ଡ", collected = "ସଂଗୃହୀତ", pending = "ବାକି",
        payrollExpenses = "ଦରମା ଓ ଖର୍ଚ୍ଚ", netBalance = "ନିଟ୍ ବ୍ୟାଲାନ୍ସ", addRecord = "ରେକର୍ଡ ଯୋଡନ୍ତୁ",
        students = "ଛାତ୍ର", teachers = "ଶିକ୍ଷକ", parents = "ଅଭିଭାବକ", attendance = "ଉପସ୍ଥିତି",
        all = "ସବୁ", marks = "ନମ୍ବର", financials = "ଆର୍ଥିକ", save = "ସେଭ୍", cancel = "ବାତିଲ", delete = "ହଟାନ୍ତୁ", close = "ବନ୍ଦ"
    )
    "ur" -> AppStrings(
        languageLabel = "زبان", selectLanguage = "زبان منتخب کریں", searchLanguages = "زبان تلاش کریں...",
        welcomeBack = "خوش آمدید", signInSubtitle = "اپنی کلاسز، اسائنمنٹس اور نمبروں کے لیے سائن ان کریں۔",
        passwordTab = "پاس ورڈ", phoneTab = "فون", signInAs = "بطور سائن ان کریں",
        selectRolePrompt = "جاری رکھنے کے لیے اپنا کردار منتخب کریں۔",
        emailAddress = "ای میل پتہ", password = "پاس ورڈ", forgotPassword = "پاس ورڈ بھول گئے؟",
        signIn = "سائن ان", continueWithGoogle = "Google کے ساتھ جاری رکھیں", createAccount = "اکاؤنٹ بنائیں",
        noAccountPrompt = "اکاؤنٹ نہیں ہے؟", fullName = "پورا نام",
        roleStudent = "طالب علم", roleTeacher = "استاد", roleParent = "والدین", roleAdmin = "ایڈمن",
        classes = "کلاسز", calendar = "کیلنڈر", timetable = "ٹائم ٹیبل", notifications = "اطلاعات",
        settings = "ترتیبات", signOut = "سائن آؤٹ", adminConsole = "ایڈمن کنسول",
        permissions = "اجازتیں", search = "تلاش", accessibilityLanguage = "زبان اور رسائی",
        financialRecords = "مالیاتی ریکارڈز", teachersRecords = "اساتذہ کے ریکارڈز",
        studentRecords = "طلباء کے ریکارڈز", officeStaffRecords = "دفتری عملے کے ریکارڈز",
        managementRecords = "ادارہ جاتی انتظامی ریکارڈز", collected = "وصول شدہ", pending = "زیر التوا",
        payrollExpenses = "تنخواہ اور اخراجات", netBalance = "خالص بیلنس", addRecord = "ریکارڈ شامل کریں",
        students = "طلباء", teachers = "اساتذہ", parents = "والدین", attendance = "حاضری",
        upcomingExams = "آنے والے امتحانات", assignments = "اسائنمنٹس", all = "سب", marks = "نمبر",
        financials = "مالیات", save = "محفوظ کریں", cancel = "منسوخ", delete = "حذف کریں", close = "بند"
    )
    "es" -> AppStrings(
        languageLabel = "Idioma", selectLanguage = "Seleccionar idioma", searchLanguages = "Buscar idioma...",
        welcomeBack = "Bienvenido de nuevo", signInSubtitle = "Inicia sesión para acceder a tus clases, tareas y calificaciones.",
        passwordTab = "Contraseña", phoneTab = "Teléfono", signInAs = "Iniciar sesión como",
        selectRolePrompt = "Por favor selecciona tu rol para continuar.",
        emailAddress = "Correo electrónico", password = "Contraseña", forgotPassword = "¿Olvidaste tu contraseña?",
        signIn = "Iniciar sesión", continueWithGoogle = "Continuar con Google", createAccount = "Crear cuenta",
        noAccountPrompt = "¿No tienes cuenta?", fullName = "Nombre completo", selectYourRole = "Selecciona tu rol",
        sendEmailOtp = "Enviar OTP por correo", roleStudent = "Estudiante", roleTeacher = "Profesor",
        roleParent = "Padre", roleAdmin = "Admin", classes = "Clases", calendar = "Calendario",
        timetable = "Horario", notifications = "Notificaciones", todo = "Pendientes", toReview = "Por revisar",
        offlineFiles = "Archivos sin conexión", archivedClasses = "Clases archivadas",
        classroomFolders = "Carpetas de clase", analytics = "Notas y análisis",
        parentPortal = "Portal de padres", adminConsole = "Consola de admin", permissions = "Permisos",
        settings = "Configuración", help = "Ayuda y comentarios", signOut = "Cerrar sesión",
        switchTheme = "Cambiar tema claro / oscuro", search = "Buscar", accessibilityLanguage = "Accesibilidad e idioma",
        financialRecords = "Registros financieros", teachersRecords = "Registros de profesores",
        studentRecords = "Registros de estudiantes", officeStaffRecords = "Registros de personal de oficina",
        managementRecords = "Registros de gestión institucional", collected = "Recaudado", pending = "Pendiente",
        overdue = "Vencido", payrollExpenses = "Nómina y gastos", netBalance = "Saldo neto",
        addRecord = "Agregar registro", students = "Estudiantes", teachers = "Profesores", parents = "Padres",
        classrooms = "Aulas", attendance = "Asistencia", missing = "Faltante",
        upcomingExams = "Próximos exámenes", assignments = "Tareas", markPaid = "Marcar pagado",
        delete = "Eliminar", save = "Guardar", cancel = "Cancelar", close = "Cerrar",
        searchTeacherPlaceholder = "Buscar estudiante, tarea o nota...",
        searchAdminPlaceholder = "Buscar estudiante, profesor, clase o finanza...",
        all = "Todo", marks = "Notas", financials = "Finanzas",
        studentHub = "CENTRO ESTUDIANTIL", teacherWorkspace = "ESPACIO DOCENTE", parentCorner = "ESPACIO FAMILIAR",
        administration = "ADMINISTRACIÓN", institutionOverview = "Resumen institucional",
        assignmentCompletion = "Finalización de tareas", submissionsToReview = "Entregas por revisar",
        recentAuditActivity = "Actividad reciente", teacherNotesFeedback = "Comentarios del profesor", completion = "Progreso"
    )
    "fr" -> AppStrings(
        languageLabel = "Langue", selectLanguage = "Choisir la langue", searchLanguages = "Rechercher une langue...",
        welcomeBack = "Bon retour", signInSubtitle = "Connectez-vous pour accéder à vos cours, devoirs et notes.",
        passwordTab = "Mot de passe", phoneTab = "Téléphone", signInAs = "Se connecter en tant que",
        selectRolePrompt = "Veuillez sélectionner votre rôle pour continuer.",
        emailAddress = "Adresse e-mail", password = "Mot de passe", forgotPassword = "Mot de passe oublié ?",
        signIn = "Se connecter", continueWithGoogle = "Continuer avec Google", createAccount = "Créer un compte",
        noAccountPrompt = "Pas de compte ?", fullName = "Nom complet", selectYourRole = "Choisissez votre rôle",
        roleStudent = "Élève", roleTeacher = "Enseignant", roleParent = "Parent", roleAdmin = "Admin",
        classes = "Cours", calendar = "Calendrier", timetable = "Emploi du temps", notifications = "Notifications",
        todo = "À faire", toReview = "À corriger", settings = "Paramètres", signOut = "Déconnexion",
        adminConsole = "Console Admin", permissions = "Autorisations", search = "Rechercher",
        accessibilityLanguage = "Accessibilité et langue", financialRecords = "Dossiers financiers",
        teachersRecords = "Dossiers enseignants", studentRecords = "Dossiers élèves",
        officeStaffRecords = "Dossiers personnel administratif", managementRecords = "Dossiers de direction",
        collected = "Collecté", pending = "En attente", payrollExpenses = "Paie et dépenses", netBalance = "Solde net",
        addRecord = "Ajouter", students = "Élèves", teachers = "Enseignants", parents = "Parents",
        attendance = "Présence", upcomingExams = "Examens à venir", assignments = "Devoirs",
        all = "Tout", marks = "Notes", financials = "Finances", save = "Enregistrer", cancel = "Annuler",
        delete = "Supprimer", close = "Fermer"
    )
    "de" -> AppStrings(
        languageLabel = "Sprache", selectLanguage = "Sprache auswählen", searchLanguages = "Sprache suchen...",
        welcomeBack = "Willkommen zurück", signInSubtitle = "Melden Sie sich an, um auf Kurse, Aufgaben und Noten zuzugreifen.",
        passwordTab = "Passwort", phoneTab = "Telefon", signInAs = "Anmelden als",
        selectRolePrompt = "Bitte wählen Sie Ihre Rolle, um fortzufahren.",
        emailAddress = "E-Mail-Adresse", password = "Passwort", forgotPassword = "Passwort vergessen?",
        signIn = "Anmelden", continueWithGoogle = "Mit Google fortfahren", createAccount = "Konto erstellen",
        noAccountPrompt = "Kein Konto?", fullName = "Vollständiger Name",
        roleStudent = "Schüler", roleTeacher = "Lehrer", roleParent = "Elternteil", roleAdmin = "Admin",
        classes = "Kurse", calendar = "Kalender", timetable = "Stundenplan", notifications = "Benachrichtigungen",
        settings = "Einstellungen", signOut = "Abmelden", adminConsole = "Admin-Konsole",
        permissions = "Berechtigungen", search = "Suchen", accessibilityLanguage = "Barrierefreiheit & Sprache",
        financialRecords = "Finanzunterlagen", teachersRecords = "Lehrer-Unterlagen",
        studentRecords = "Schüler-Unterlagen", officeStaffRecords = "Büropersonal-Unterlagen",
        managementRecords = "Verwaltungsunterlagen", collected = "Eingenommen", pending = "Ausstehend",
        payrollExpenses = "Gehälter & Ausgaben", netBalance = "Nettosaldo", addRecord = "Hinzufügen",
        students = "Schüler", teachers = "Lehrer", parents = "Eltern", attendance = "Anwesenheit",
        upcomingExams = "Bevorstehende Prüfungen", assignments = "Aufgaben", all = "Alle", marks = "Noten",
        financials = "Finanzen", save = "Speichern", cancel = "Abbrechen", delete = "Löschen", close = "Schließen"
    )
    "pt" -> AppStrings(
        languageLabel = "Idioma", selectLanguage = "Selecionar idioma", searchLanguages = "Buscar idioma...",
        welcomeBack = "Bem-vindo de volta", signInSubtitle = "Entre para acessar suas turmas, tarefas e notas.",
        passwordTab = "Senha", phoneTab = "Telefone", signInAs = "Entrar como",
        selectRolePrompt = "Selecione sua função para continuar.",
        emailAddress = "E-mail", password = "Senha", forgotPassword = "Esqueceu a senha?",
        signIn = "Entrar", continueWithGoogle = "Continuar com Google", createAccount = "Criar conta",
        noAccountPrompt = "Não tem conta?", fullName = "Nome completo",
        roleStudent = "Aluno", roleTeacher = "Professor", roleParent = "Responsável", roleAdmin = "Admin",
        classes = "Turmas", calendar = "Calendário", timetable = "Horário", notifications = "Notificações",
        settings = "Configurações", signOut = "Sair", adminConsole = "Console Admin",
        permissions = "Permissões", search = "Pesquisar", accessibilityLanguage = "Acessibilidade e idioma",
        financialRecords = "Registros financeiros", teachersRecords = "Registros de professores",
        studentRecords = "Registros de alunos", officeStaffRecords = "Registros administrativos",
        managementRecords = "Registros da gestão", collected = "Arrecadado", pending = "Pendente",
        payrollExpenses = "Folha e despesas", netBalance = "Saldo líquido", addRecord = "Adicionar",
        students = "Alunos", teachers = "Professores", parents = "Pais", attendance = "Presença",
        upcomingExams = "Próximas provas", assignments = "Tarefas", all = "Tudo", marks = "Notas",
        financials = "Finanças", save = "Salvar", cancel = "Cancelar", delete = "Excluir", close = "Fechar"
    )
    "it" -> AppStrings(
        languageLabel = "Lingua", selectLanguage = "Seleziona lingua", searchLanguages = "Cerca lingua...",
        welcomeBack = "Bentornato", signInSubtitle = "Accedi per vedere le tue classi, compiti e voti.",
        passwordTab = "Password", phoneTab = "Telefono", signInAs = "Accedi come",
        selectRolePrompt = "Seleziona il tuo ruolo per continuare.",
        emailAddress = "Email", password = "Password", forgotPassword = "Password dimenticata?",
        signIn = "Accedi", continueWithGoogle = "Continua con Google", createAccount = "Crea account",
        roleStudent = "Studente", roleTeacher = "Docente", roleParent = "Genitore", roleAdmin = "Admin",
        classes = "Classi", settings = "Impostazioni", signOut = "Esci", adminConsole = "Console Admin",
        permissions = "Permessi", search = "Cerca", accessibilityLanguage = "Accessibilità e lingua",
        financialRecords = "Registri finanziari", teachersRecords = "Registri docenti",
        studentRecords = "Registri studenti", officeStaffRecords = "Registri personale ufficio",
        managementRecords = "Registri direzione", collected = "Incassato", pending = "In sospeso",
        payrollExpenses = "Stipendi e spese", netBalance = "Saldo netto", addRecord = "Aggiungi",
        students = "Studenti", teachers = "Docenti", parents = "Genitori", attendance = "Presenze",
        all = "Tutto", marks = "Voti", financials = "Finanze", save = "Salva", cancel = "Annulla",
        delete = "Elimina", close = "Chiudi"
    )
    "ar" -> AppStrings(
        languageLabel = "اللغة", selectLanguage = "اختر اللغة", searchLanguages = "ابحث عن لغة...",
        welcomeBack = "مرحباً بعودتك", signInSubtitle = "سجّل الدخول للوصول إلى فصولك وواجباتك ودرجاتك.",
        passwordTab = "كلمة المرور", phoneTab = "الهاتف", signInAs = "تسجيل الدخول كـ",
        selectRolePrompt = "يرجى اختيار دورك للمتابعة.",
        emailAddress = "البريد الإلكتروني", password = "كلمة المرور", forgotPassword = "نسيت كلمة المرور؟",
        signIn = "تسجيل الدخول", continueWithGoogle = "المتابعة باستخدام Google", createAccount = "إنشاء حساب",
        noAccountPrompt = "ليس لديك حساب؟", fullName = "الاسم الكامل",
        roleStudent = "طالب", roleTeacher = "معلم", roleParent = "ولي أمر", roleAdmin = "مسؤول",
        classes = "الفصول", calendar = "التقويم", timetable = "الجدول", notifications = "الإشعارات",
        settings = "الإعدادات", signOut = "تسجيل الخروج", adminConsole = "لوحة الإدارة",
        permissions = "الصلاحيات", search = "بحث", accessibilityLanguage = "إمكانية الوصول واللغة",
        financialRecords = "السجلات المالية", teachersRecords = "سجلات المعلمين",
        studentRecords = "سجلات الطلاب", officeStaffRecords = "سجلات موظفي المكتب",
        managementRecords = "سجلات إدارة المؤسسة", collected = "المحصل", pending = "قيد الانتظار",
        payrollExpenses = "الرواتب والمصاريف", netBalance = "الرصيد الصافي", addRecord = "إضافة سجل",
        students = "الطلاب", teachers = "المعلمون", parents = "أولياء الأمور", attendance = "الحضور",
        upcomingExams = "الاختبارات القادمة", assignments = "الواجبات", all = "الكل", marks = "الدرجات",
        financials = "المالية", save = "حفظ", cancel = "إلغاء", delete = "حذف", close = "إغلاق"
    )
    "zh" -> AppStrings(
        languageLabel = "语言", selectLanguage = "选择语言", searchLanguages = "搜索语言...",
        welcomeBack = "欢迎回来", signInSubtitle = "登录以查看您的课程、作业和成绩。",
        passwordTab = "密码", phoneTab = "手机", signInAs = "登录身份",
        selectRolePrompt = "请选择您的角色以继续。",
        emailAddress = "电子邮箱", password = "密码", forgotPassword = "忘记密码？",
        signIn = "登录", continueWithGoogle = "使用 Google 继续", createAccount = "创建账户",
        noAccountPrompt = "没有账户？", fullName = "全名",
        roleStudent = "学生", roleTeacher = "教师", roleParent = "家长", roleAdmin = "管理员",
        classes = "课程", calendar = "日历", timetable = "课表", notifications = "通知",
        settings = "设置", signOut = "退出登录", adminConsole = "管理控制台",
        permissions = "权限", search = "搜索", accessibilityLanguage = "无障碍与语言",
        financialRecords = "财务记录", teachersRecords = "教师记录",
        studentRecords = "学生记录", officeStaffRecords = "行政人员记录",
        managementRecords = "机构管理记录", collected = "已收", pending = "待处理",
        payrollExpenses = "薪资与支出", netBalance = "净余额", addRecord = "添加记录",
        students = "学生", teachers = "教师", parents = "家长", attendance = "出勤",
        upcomingExams = "即将考试", assignments = "作业", all = "全部", marks = "成绩",
        financials = "财务", save = "保存", cancel = "取消", delete = "删除", close = "关闭"
    )
    "ja" -> AppStrings(
        languageLabel = "言語", selectLanguage = "言語を選択", searchLanguages = "言語を検索...",
        welcomeBack = "おかえりなさい", signInSubtitle = "クラス・課題・成績にアクセスするためログインしてください。",
        passwordTab = "パスワード", phoneTab = "電話", signInAs = "ログイン区分",
        selectRolePrompt = "続行するには役割を選択してください。",
        emailAddress = "メールアドレス", password = "パスワード", forgotPassword = "パスワードをお忘れですか？",
        signIn = "ログイン", continueWithGoogle = "Google で続行", createAccount = "アカウント作成",
        roleStudent = "生徒", roleTeacher = "教師", roleParent = "保護者", roleAdmin = "管理者",
        classes = "クラス", calendar = "カレンダー", timetable = "時間割", notifications = "通知",
        settings = "設定", signOut = "ログアウト", adminConsole = "管理コンソール",
        permissions = "権限", search = "検索", accessibilityLanguage = "アクセシビリティと言語",
        financialRecords = "財務記録", teachersRecords = "教師記録",
        studentRecords = "生徒記録", officeStaffRecords = "事務スタッフ記録",
        managementRecords = "運営管理記録", collected = "回収済み", pending = "保留中",
        payrollExpenses = "給与・経費", netBalance = "純残高", addRecord = "記録を追加",
        students = "生徒", teachers = "教師", parents = "保護者", attendance = "出席",
        upcomingExams = "今後の試験", assignments = "課題", all = "すべて", marks = "成績",
        financials = "財務", save = "保存", cancel = "キャンセル", delete = "削除", close = "閉じる"
    )
    "ko" -> AppStrings(
        languageLabel = "언어", selectLanguage = "언어 선택", searchLanguages = "언어 검색...",
        welcomeBack = "다시 오신 것을 환영합니다", signInSubtitle = "수업, 과제 및 성적을 보려면 로그인하세요.",
        passwordTab = "비밀번호", phoneTab = "전화번호", signInAs = "로그인 역할",
        selectRolePrompt = "계속하려면 역할을 선택하세요.",
        emailAddress = "이메일 주소", password = "비밀번호", forgotPassword = "비밀번호 찾기",
        signIn = "로그인", continueWithGoogle = "Google로 계속", createAccount = "계정 만들기",
        roleStudent = "학생", roleTeacher = "교사", roleParent = "학부모", roleAdmin = "관리자",
        classes = "수업", calendar = "캘린더", timetable = "시간표", notifications = "알림",
        settings = "설정", signOut = "로그아웃", adminConsole = "관리 콘솔",
        permissions = "권한", search = "검색", accessibilityLanguage = "접근성 및 언어",
        financialRecords = "재무 기록", teachersRecords = "교사 기록",
        studentRecords = "학생 기록", officeStaffRecords = "행정 직원 기록",
        managementRecords = "기관 관리 기록", collected = "수납액", pending = "대기",
        payrollExpenses = "급여 및 지출", netBalance = "순 잔액", addRecord = "기록 추가",
        students = "학생", teachers = "교사", parents = "학부모", attendance = "출석",
        all = "전체", marks = "점수", financials = "재무", save = "저장", cancel = "취소", delete = "삭제", close = "닫기"
    )
    "ru" -> AppStrings(
        languageLabel = "Язык", selectLanguage = "Выбрать язык", searchLanguages = "Поиск языка...",
        welcomeBack = "С возвращением", signInSubtitle = "Войдите, чтобы открыть классы, задания и оценки.",
        passwordTab = "Пароль", phoneTab = "Телефон", signInAs = "Войти как",
        selectRolePrompt = "Пожалуйста, выберите вашу роль.",
        emailAddress = "Электронная почта", password = "Пароль", forgotPassword = "Забыли пароль?",
        signIn = "Войти", continueWithGoogle = "Продолжить с Google", createAccount = "Создать аккаунт",
        roleStudent = "Ученик", roleTeacher = "Учитель", roleParent = "Родитель", roleAdmin = "Админ",
        classes = "Классы", settings = "Настройки", signOut = "Выйти", adminConsole = "Панель админа",
        permissions = "Права доступа", search = "Поиск", accessibilityLanguage = "Язык и доступность",
        financialRecords = "Финансовые записи", teachersRecords = "Записи учителей",
        studentRecords = "Записи учеников", officeStaffRecords = "Записи персонала офиса",
        managementRecords = "Записи управления", collected = "Собрано", pending = "Ожидает",
        payrollExpenses = "Зарплата и расходы", netBalance = "Чистый баланс", addRecord = "Добавить",
        students = "Ученики", teachers = "Учителя", parents = "Родители", attendance = "Посещаемость",
        all = "Все", marks = "Оценки", financials = "Финансы", save = "Сохранить", cancel = "Отмена",
        delete = "Удалить", close = "Закрыть"
    )
    "id" -> AppStrings(
        languageLabel = "Bahasa", selectLanguage = "Pilih Bahasa", searchLanguages = "Cari bahasa...",
        welcomeBack = "Selamat datang kembali", signInSubtitle = "Masuk untuk mengakses kelas, tugas, dan nilai Anda.",
        passwordTab = "Kata sandi", phoneTab = "Telepon", signInAs = "Masuk sebagai",
        selectRolePrompt = "Silakan pilih peran Anda untuk melanjutkan.",
        emailAddress = "Alamat email", password = "Kata sandi", forgotPassword = "Lupa kata sandi?",
        signIn = "Masuk", continueWithGoogle = "Lanjutkan dengan Google", createAccount = "Buat akun",
        roleStudent = "Siswa", roleTeacher = "Guru", roleParent = "Orang tua", roleAdmin = "Admin",
        classes = "Kelas", settings = "Pengaturan", signOut = "Keluar", adminConsole = "Konsol Admin",
        permissions = "Izin", search = "Cari", accessibilityLanguage = "Aksesibilitas & Bahasa",
        financialRecords = "Catatan Keuangan", teachersRecords = "Catatan Guru",
        studentRecords = "Catatan Siswa", officeStaffRecords = "Catatan Staf Kantor",
        managementRecords = "Catatan Manajemen Institusi", collected = "Terkumpul", pending = "Tertunda",
        payrollExpenses = "Gaji & Biaya", netBalance = "Saldo Bersih", addRecord = "Tambah",
        students = "Siswa", teachers = "Guru", parents = "Orang tua", attendance = "Kehadiran",
        all = "Semua", marks = "Nilai", financials = "Keuangan", save = "Simpan", cancel = "Batal",
        delete = "Hapus", close = "Tutup"
    )
    "ms" -> AppStrings(
        languageLabel = "Bahasa", selectLanguage = "Pilih Bahasa", searchLanguages = "Cari bahasa...",
        welcomeBack = "Selamat kembali", signInSubtitle = "Log masuk untuk akses kelas, tugasan dan markah anda.",
        passwordTab = "Kata laluan", phoneTab = "Telefon", signInAs = "Log masuk sebagai",
        selectRolePrompt = "Sila pilih peranan anda untuk meneruskan.",
        emailAddress = "Alamat e-mel", password = "Kata laluan", forgotPassword = "Lupa kata laluan?",
        signIn = "Log masuk", continueWithGoogle = "Teruskan dengan Google", createAccount = "Daftar akaun",
        roleStudent = "Pelajar", roleTeacher = "Guru", roleParent = "Ibu bapa", roleAdmin = "Admin",
        classes = "Kelas", settings = "Tetapan", signOut = "Log keluar", adminConsole = "Konsol Admin",
        permissions = "Kebenaran", search = "Cari", accessibilityLanguage = "Kebolehcapaian & Bahasa",
        financialRecords = "Rekod Kewangan", teachersRecords = "Rekod Guru",
        studentRecords = "Rekod Pelajar", officeStaffRecords = "Rekod Staf Pejabat",
        managementRecords = "Rekod Pengurusan Institusi", collected = "Dikutip", pending = "Belum selesai",
        payrollExpenses = "Gaji & Perbelanjaan", netBalance = "Baki Bersih", addRecord = "Tambah",
        students = "Pelajar", teachers = "Guru", parents = "Ibu bapa", attendance = "Kehadiran",
        all = "Semua", marks = "Markah", financials = "Kewangan", save = "Simpan", cancel = "Batal",
        delete = "Padam", close = "Tutup"
    )
    "tr" -> AppStrings(
        languageLabel = "Dil", selectLanguage = "Dil Seçin", searchLanguages = "Dil ara...",
        welcomeBack = "Tekrar hoş geldiniz", signInSubtitle = "Sınıflarınıza, ödevlerinize ve notlarınıza erişmek için giriş yapın.",
        passwordTab = "Şifre", phoneTab = "Telefon", signInAs = "Giriş rolü",
        selectRolePrompt = "Devam etmek için lütfen rolünüzü seçin.",
        emailAddress = "E-posta adresi", password = "Şifre", forgotPassword = "Şifremi unuttum?",
        signIn = "Giriş yap", continueWithGoogle = "Google ile devam et", createAccount = "Hesap oluştur",
        roleStudent = "Öğrenci", roleTeacher = "Öğretmen", roleParent = "Veli", roleAdmin = "Yönetici",
        classes = "Sınıflar", settings = "Ayarlar", signOut = "Çıkış yap", adminConsole = "Yönetici Paneli",
        permissions = "İzinler", search = "Ara", accessibilityLanguage = "Erişilebilirlik ve Dil",
        financialRecords = "Mali Kayıtlar", teachersRecords = "Öğretmen Kayıtları",
        studentRecords = "Öğrenci Kayıtları", officeStaffRecords = "Ofis Personeli Kayıtları",
        managementRecords = "Kurum Yönetimi Kayıtları", collected = "Tahsil edilen", pending = "Bekleyen",
        payrollExpenses = "Maaş ve Giderler", netBalance = "Net Bakiye", addRecord = "Kayıt ekle",
        students = "Öğrenciler", teachers = "Öğretmenler", parents = "Veliler", attendance = "Katılım",
        all = "Tümü", marks = "Notlar", financials = "Mali", save = "Kaydet", cancel = "İptal",
        delete = "Sil", close = "Kapat"
    )
    else -> AppStrings()
}

@Composable
fun LanguagePickerButton(
    currentLanguageCode: String,
    onSelectLanguage: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var showDialog by remember { mutableStateOf(false) }
    val current = findLanguageOption(currentLanguageCode)

    OutlinedButton(
        onClick = { showDialog = true },
        shape = CircleShape,
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.height(34.dp)
    ) {
        Icon(Icons.Default.Language, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(5.dp))
        Text(
            text = current.code.uppercase(Locale.ROOT),
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1
        )
    }

    if (showDialog) {
        LanguagePickerDialog(
            currentLanguageCode = currentLanguageCode,
            onSelectLanguage = { code ->
                onSelectLanguage(code)
                showDialog = false
            },
            onDismiss = { showDialog = false }
        )
    }
}

@Composable
fun LanguagePickerDialog(
    currentLanguageCode: String,
    onSelectLanguage: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val s = LocalAppStrings.current
    var search by remember { mutableStateOf("") }
    val needle = search.trim().lowercase(Locale.ROOT)
    val filtered = remember(needle) {
        if (needle.isEmpty()) SUPPORTED_APP_LANGUAGES
        else SUPPORTED_APP_LANGUAGES.filter {
            it.nativeName.lowercase(Locale.ROOT).contains(needle) ||
                it.englishName.lowercase(Locale.ROOT).contains(needle) ||
                it.code.lowercase(Locale.ROOT).contains(needle) ||
                it.region.lowercase(Locale.ROOT).contains(needle)
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("${s.selectLanguage} (${SUPPORTED_APP_LANGUAGES.size})", style = MaterialTheme.typography.titleMedium)
                IconButton(onClick = onDismiss, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Default.Close, contentDescription = s.close)
                }
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.heightIn(max = 420.dp)) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text(s.searchLanguages) },
                    leadingIcon = { Icon(Icons.Default.Search, null, modifier = Modifier.size(18.dp)) },
                    trailingIcon = {
                        if (search.isNotEmpty()) {
                            IconButton(onClick = { search = "" }) {
                                Icon(Icons.Default.Close, null, modifier = Modifier.size(18.dp))
                            }
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    items(filtered, key = { it.code }) { lang ->
                        val selected = lang.code.equals(currentLanguageCode, ignoreCase = true)
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (selected) MaterialTheme.colorScheme.secondaryContainer
                            else MaterialTheme.colorScheme.surfaceContainerLow,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { onSelectLanguage(lang.code) }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        lang.nativeName,
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        "${lang.englishName} · ${lang.region}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                if (selected) {
                                    Icon(Icons.Default.Check, null, tint = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text(s.close) }
        }
    )
}
