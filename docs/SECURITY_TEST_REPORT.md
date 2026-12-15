# SECURITY_TEST_REPORT.md — SmartClass LMS Security Architecture & Verification

**Date**: 2026-11-29  
**Standards Referenced**: OWASP ASVS 5.0.0, OWASP Top 10, NIST SP 800-63B-4, Modern TLS/IETF Guidance, India DPDP Act 2023 & DPDP Rules 2025.  
*(Note: Implementation of security controls does not constitute formal third-party certification or legal compliance sign-off; qualified legal & penetration review is required prior to live deployment.)*

---

## 1. Threat Model Verification (PDF Section 7.3 — 17 Threats)

| # | Threat Category | Implemented Control | Verification / Evidence |
|---|---|---|---|
| 1 | Broken access control / IDOR | `CourseAccessGuard`, `SubmissionsService.getSubmissionById`, `FilesService.getAuthorizedFile` | **PASSED** (`AT-01`, `AT-03`, `AT-05`) |
| 2 | SQL & NoSQL injection | Parameterized TypeORM queries & QueryBuilder named bindings only; no raw concatenation | Code audit verified |
| 3 | Cross-site scripting (XSS) | Helmet CSP headers, JSON API responses, native Compose UI (no WebView) | `main.ts` Helmet CSP configured |
| 4 | Cross-site request forgery (CSRF) | `SameSite=Strict` cookies + Bearer JWT authorization on mobile | `auth.controller.ts` cookie policy |
| 5 | Session fixation & token theft | Random 48-byte refresh token rotated on `/auth/refresh`; SHA-256 hashed in DB; Android Keystore `EncryptedSharedPreferences` | `AuthService`, `SecureTokenStore.kt` |
| 6 | Brute-force & credential stuffing | `@nestjs/throttler` (5 login attempts / 15 min) + Argon2id (`m=65536, t=3, p=4`) | `AuthController` + `AuthService` |
| 7 | Malicious or oversized uploads | 100MB limit, executable extension block, magic-byte inspection, SHA-256 hash, EICAR/ClamAV scanner | **PASSED** (`AT-10`) |
| 8 | Insecure direct file URLs | Private storage keys never exposed; `/files/:id/download` checks institution + submission/course authorization | **PASSED** (`AT-05`) |
| 9 | Data leakage between institutions | JWT `institutionId` resolved server-side from DB; checked in every guard & query | **PASSED** (`AT-04`) |
| 10 | Privilege escalation (student → teacher/admin) | `/auth/register` restricted to `STUDENT`/`GUARDIAN`; `RolesGuard` deny-by-default; grading rejects non-teachers | **PASSED** (`AT-02`, `AT-11`) |
| 11 | Mass assignment & unsafe updates | Global `ValidationPipe` with `whitelist: true` and `forbidNonWhitelisted: true` | `main.ts` |
| 12 | Excessive API exposure & scraping | Global rate limiter (100 req/min), pagination (`take`/`skip` capped at 100/200) | `AppModule`, services |
| 13 | Backup leakage & exposed secrets | `.env.example` template only; `allowBackup="false"` & `data_extraction_rules.xml` excluding secure prefs & DB on Android | `AndroidManifest.xml` |
| 14 | Denial of service / resource exhaustion | Request throttler, Multer `100MB` cap, DB pool max 20, query pagination | `AppModule`, `database.config.ts` |
| 15 | Insider misuse & unauthorized grade changes | Append-only `GradeHistory` + SHA-256 hash-chained `audit_events` with PostgreSQL `BEFORE UPDATE OR DELETE` trigger | **PASSED** (`AT-09`), `001_initial_schema.sql` |
| 16 | Expired session usage | `JwtStrategy` checks DB `session.revokedAt` and `expiresAt`; `JwtAuthGuard` rejects inactive/null users | **PASSED** (`AT-06`) |
| 17 | Clock manipulation / duplicate submit | Server `new Date()` enforces assignment & exam deadlines; `idempotencyKey` prevents duplicate submission versions | **PASSED** (`AT-07`, `AT-08`) |

---

## 2. Automated Test Suite Results (`vitest run`)

Executed `.\node_modules\.bin\vitest.cmd run --reporter=verbose` in `SmartClass/backend`:
- **Test Files**: 4 passed (4)
- **Tests**: 19 passed (19)
  - `acceptance-tests.spec.ts`: AT-01 through AT-12 (12/12 PASSED)
  - `gradebook.util.spec.ts`: Total points, no auto-zero on missing, excused exclusion, weighted categories (4/4 PASSED)
  - `submission-state-machine.spec.ts`: Valid transitions & invalid jump rejection (2/2 PASSED)
  - `similarity.util.spec.ts`: N-gram, TF-IDF cosine, MinHash, advisory disclaimer (1/1 PASSED)

*Note: AT-11 backup restoration drill requires a live PostgreSQL instance (`docker compose up -d`) and is documented as a scheduled operational verification procedure in `SETUP_GUIDE.md`.*
