# SmartClass LMS — Master Product, UI/UX & Security Engineering Prompt

Use this specification as the single canonical prompt for UI generation (Stitch / Figma / Compose), engineering updates, visual assets, and copywriting so **every image, prompt, screen layout, adaptive breakpoint, and cryptographic control** remains 100% consistent with **Google Classroom** and the **SmartClass** Android + NestJS architecture.

---

## 1. Brand Identity & Iconography Contract (Exact Visual Match)

- **Product Name**: **SmartClass** (`**Smart**` in bold foreground text + `Class` in Classroom Emerald `#137333` / Light or `#81C995` / Dark). Never use legacy names (`Scholaris`, `EduPulse`) in any user-facing screen, prompt, notification, or documentation.
- **Approved App Emblem (`ic_launcher_foreground.xml` / `smartclass_board_students_v1`)**:
  - **Outer Badge**: Smooth squircle (`22dp–24dp` corner radius) filled with Deep Slate Navy (`#1E293B`).
  - **White Smartboard**: Crisp matte-white outer frame (`#FFFFFF`), inner recessed shadow (`#E2E8F0`), centered interactive board surface.
  - **Board Lesson Glyph**: Dual-tone Google Blue (`#1A73E8` / `#1D4ED8`) open book containing a sharp white play icon (`▶`), plus a warm Amber (`#FBBC04`) marker bar on the lower-right tray.
  - **Mentor & Student Silhouettes**: Foreground blue (`#1A73E8`) mentor/lead student paired with emerald (`#137333`) learner silhouette on the lower-left, crisp `#1E293B` separation ring cutouts so silhouettes remain razor-sharp at `24dp` drawer size and `96dp` splash size.

---

## 2. Adaptive & Responsive Screen Architecture

All screens MUST adapt seamlessly across Material 3 Window Width Classes without clipping, horizontal overflow, or stretched single-column layouts:

1. **Compact Phones (`< 600dp`, Portrait)**:
   - Navigation: `ModalNavigationDrawer` triggered via hamburger icon (`☰`) + bottom `NavigationBar` (`Stream`, `Classwork`, `People`) inside Class Detail.
   - Home Feed: `1`-column `LazyVerticalGrid` with `14dp` horizontal gutters and `92dp` bottom clearance below the `16dp`-radius `+` FAB.
   - Welcome & Auth: Full-width vertical card stack (`verticalScroll` enabled so `heightDp < 480dp` never clips).

2. **Medium Viewports (`600dp–839dp`, Foldables / Landscape Phones / Portrait Tablets)**:
   - Navigation: Compact left `NavigationRail` (`Classes`, `Calendar`, `To-do`/`To review`, `Offline`, `Settings` + menu button for enrolled class shortcuts) + top `PrimaryTabRow` inside Class Detail (`Stream`, `Classwork`, `People`, `Grades`).
   - Home Feed: `2`-column `LazyVerticalGrid` with `20dp` horizontal padding; full-width spans (`GridItemSpan(maxLineSpan)`) for Admin, Pending Invitations, and `"This week"` / `"To review"` summary banners.
   - Forms & Reading Screens: Centered `AdaptiveContentBox` (`widthIn(max = 760dp–840dp)`).

3. **Expanded Screens (`>= 840dp`, Landscape Tablets / Chromebooks / Desktop)**:
   - Navigation: Always-visible `PermanentNavigationDrawer` (`276dp` width) mirroring Google Classroom's tablet sidebar + top `PrimaryTabRow` inside Class Detail.
   - Home Feed: `2` columns (`840–1079dp`) expanding to `3` columns (`>= 1120dp`) with `28dp` outer padding.
   - Welcome Onboarding: Two-pane side-by-side split (`<= 920dp` max width): left column presents the emblem, wordmark, and tagline; right column houses the End-to-End Encrypted Workspace card, pill `"Get started"` CTA, and privacy links.

---

## 3. Google Classroom Reference Flow & Prompt Detailing

Every onboarding screen, permission prompt, modal dialog, and navigation surface follows this detailed professional tone matching original Google Classroom:

### Screen A — Cold Launch Splash (`SplashIntroScreen`)
- Background `#F0F4F9` (Light) / `#111315` (Dark). Subtle expanding Google Blue halo behind spring-animated SmartClass squircle icon, revealing `SmartClass` wordmark before crossfading to Onboarding or Home.

### Screen B — First-Time Welcome & Consent (`WelcomeOnboardingScreen`)
- **Tagline**: *"Helping educators and students communicate, save time, and stay organized."*
- **Security Assurance Card**:
  - Headline: **"End-to-End Encrypted Workspace"**
  - Detail: *"Protected by ECDH P-256 + AES-256-GCM transport encryption, hardware Keystore vaults, selective screen guard, and institutional role privacy."*
- **Primary Pill CTA**: **`Get started`** (`CircleShape`, Google Blue `#1A73E8`).
- **Legal Footer**: *"By continuing, you agree to share contact and course profile details only with authorized members of your classes and accept SmartClass workspace privacy & encryption policies."* with clickable underlined **`Privacy Policy`** and **`Terms & Conditions`** modals explaining E2EE envelopes, Keystore storage (`allowBackup=false`), PostgreSQL RLS isolation, JSON data export, and Selective Screen Guard.

### Screen C — Pre-Permission Notification Prompt (`HomeDashboardScreen`)
- Shown automatically on first dashboard arrival (Android 13+ when `POST_NOTIFICATIONS` is not yet granted) BEFORE triggering the OS permission prompt:
  - Icon: Bell outline (`Icons.Default.NotificationsNone`)
  - Title: **`Allow SmartClass to send you notifications?`**
  - Body: *"Stay updated on class announcements, upcoming assignment deadlines, returned grades, and timed exam alerts. You can customize categories or enable Quiet Hours anytime in Settings."*
  - Actions: **`Don't allow`** | **`Allow`** (only **`Allow`** triggers system permission launcher).

### Screen D — Account Switcher (`"Choose an account"`)
- Modal header **`Choose an account`** with close `×`.
- Saved multi-account rows featuring circular letter/photo avatars (active account ringed in Google's 4-color gradient + `Active` badge). Switching accounts preserves all signed-in sessions safely.
- Action rows: **`Add another account`**, **`Manage privacy & device security`** → opens Settings. Footer: **`Privacy Policy · Terms of Service`**.

### Screen E — Navigation Drawer & Class Cards (`HomeDashboardScreen`)
- **Drawer Structure**: Brand header (`SmartClass` + email) → `Classes` (blue active pill) · `Calendar` · `Timetable` · `Notifications` (unread badge) → `To-do` / `To review` (pending count badge) → `Enrolled` / `Teaching & Enrolled` classes (colored circular avatars) → `Offline files` (queued sync count badge) · `Archived classes` · `Grades & Analytics` · `Admin Console` (admin only) · `Settings` · `Help & feedback`.
- **Class Cards (`ClassroomCourseCard`)**: Rounded `16dp` elevated cards (`#FFFFFF` Light / `#1E2023` Dark) featuring deterministic theme gradients and clean right-aligned bespoke academic vector motifs (laptop & tablet coding workspace, twin gold award medals + scroll, open textbook + pencil, STEM orbital atom, drafting triangle + compass, globe + graduation cap), white header typography (`Class Name`, `Section · Subject`, `Owner/Room`), overflow menu (`Open class`, `Copy class code`, `Archive class` / `Unenroll`), and concise due-work footer (`No work due soon` or next 2 upcoming due labels).

### Screen F — Institutional Class Creation & Class Detail Tabs
- `+` FAB (`RoundedCornerShape(16.dp)`) → Bottom sheet (`Join class`, `Create class`) → Institutional disclosure dialog (**"Using SmartClass at a school with students?"** explaining institution-verified Teacher roles & privacy guarantees, gated by acknowledgement checkbox) → Full-screen `CreateClassScreen`.
- Inside `ClassDetailScreen`: `Stream` (announcement composer, filters, clickable attachments, live Socket.IO updates), `Classwork` (topic-grouped Assignments, Quizzes, Questions, Materials, Reuse Post, Content Version History diffs, Rubric builder), `People` (Teachers, Students, Co-teacher/Student invites, Mute/Unmute single or bulk all students, Remove), `Grades` (weighted/total-points Gradebook matrix, CSV export share sheet, Submission grading with rubric criteria, similarity check, and deadline extensions).

---

## 4. End-to-End Encrypted Communication & Security Specification

All server ↔ mobile interactions enforce defense-in-depth cryptography:
1. **Transport & Certificate Pinning**: Release/HTTPS endpoints mandate `ConnectionSpec.RESTRICTED_TLS` (TLS 1.3 / 1.2 strong suites), system-only trust anchors (`network_security_config.xml`), and `OkHttp CertificatePinner` configured via `SMARTCLASS_CERT_PIN_HOST` + `SMARTCLASS_CERT_PIN_SHA256` (cleartext restricted solely to `127.0.0.1`, `10.0.2.2`, `localhost` for local ADB dev tunnels).
2. **Application-Layer E2EE Key Exchange (`GET /api/v1/security/handshake`, `POST /api/v1/security/session-key`)**:
   - Ephemeral **ECDH `secp256r1` / `prime256v1`** key exchange producing a shared secret combined with a client CSPRNG `deviceNonce` via **RFC 5869 HKDF-SHA256** (`info = "SmartClass-E2EE-v1"`) into two distinct 256-bit keys: `K_enc` (AES-256-GCM encryption) and `K_mac` (HMAC-SHA256 request authentication).
3. **Encrypted JSON Envelopes & Anti-Replay Integrity (`SecureChannelInterceptor` ↔ `SecureEnvelopeMiddleware`)**:
   - Sensitive routes (`/auth/*`, `/users/me`, `/submissions/*`, `/exam-attempts/*`, `/guardian/*`) wrap request bodies in `{ encryptedPayload: { iv, tag, ciphertext } }` encrypted with `AES-256-GCM` (`12B` random IV, `128-bit` auth tag, AAD `sessionId:timestamp:nonce`), and request encrypted JSON responses (`X-SmartClass-Encrypt-Response: 1` → `X-SmartClass-Encrypted: 1`).
   - Every REST request carries `X-SmartClass-Session`, `X-SmartClass-Timestamp`, `X-SmartClass-Nonce`, and `X-SmartClass-Signature` (`HMAC-SHA256` over `METHOD\nORIGINAL_URL\nTIMESTAMP\nNONCE\nSHA256(RAW_BODY)`), validated with constant-time `timingSafeEqual`, ±5 minute clock window, and server-side nonce replay tracking.
4. **At-Rest & Device Isolation**: Argon2id password hashing, independent rotatable `MFA_ENCRYPTION_KEY`, SHA-256 hashed rotating refresh tokens with reuse-theft revocation, Android Keystore `EncryptedSharedPreferences` (`AES256_SIV` + `AES256_GCM`), and `ScreenGuardMode.SENSITIVE_ONLY` (`FLAG_SECURE` on auth, settings, admin, and exam routes).
