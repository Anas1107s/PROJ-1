# SETUP_GUIDE.md — Installing, Running & Deploying SmartClass LMS

---

## 1. Prerequisites

- **Backend**: Node.js 22+ LTS (`v24.19.0` verified), npm 10+, PostgreSQL 16 (or Docker Desktop).
- **Optional Infrastructure**: Redis 7 (job queues), MinIO / S3-compatible private object storage, ClamAV (`clamd` on port 3310) for virus scanning, SMTP credentials for password recovery emails, Firebase project for FCM push notifications.
- **Android**: Android Studio Ladybug+ (JDK 17 or 21), Android SDK Platform 34 & Build Tools 34.0.0.

---

## 2. Backend Setup & Deployment

### Step 1: Start Infrastructure (PostgreSQL, Redis, MinIO, ClamAV)
```bash
cd SmartClass
docker compose up -d
```
If running PostgreSQL manually without Docker, create database `smartclass_db` and run:
```bash
psql -U smartclass_app -d smartclass_db -f backend/src/database/migrations/001_initial_schema.sql
```

### Step 2: Configure Environment Variables
```bash
cd SmartClass/backend
cp .env.example .env
```
Edit `.env` and set strong random secrets for `DB_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and optional SMTP/Firebase/ClamAV credentials. **Never commit `.env` to version control.**

### Step 3: Install, Build & Run
```bash
npm install
npm run build
npm test
npm run start:prod
```
- API Base URL: `http://localhost:3000/api/v1`
- Swagger UI (non-production): `http://localhost:3000/docs`

### Step 4: Optional Demo Seed Data
Demo seed records are strictly separated from runtime application code:
```bash
npx ts-node src/database/seed.ts
```

### Production Deployment Checklist
1. Terminate **TLS 1.3 / HTTPS** at reverse proxy (Nginx / Caddy / Cloud Load Balancer).
2. Set `NODE_ENV=production` and `DB_SYNCHRONIZE=false`.
3. Run least-privilege PostgreSQL user `smartclass_app` with `REVOKE UPDATE, DELETE ON audit_events FROM smartclass_app;`.
4. Enable encrypted automated PostgreSQL backups (`pg_dump | gpg`) and test periodic restoration drills.
5. Configure Firebase Admin SDK (`FIREBASE_SERVICE_ACCOUNT_PATH`) and SMTP credentials for live push/email delivery.

---

## 3. Android Application Setup

### Step 1: Open in Android Studio
1. Open Android Studio → **Open** → select `SmartClass/android/SmartClass`.
2. Ensure `local.properties` points to your Android SDK (`sdk.dir=...`).
3. To enable live Firebase Cloud Messaging push notifications, place your Firebase `google-services.json` inside `android/SmartClass/app/`. (The Gradle script builds cleanly without it for local/offline evaluation.)

### Step 2: Configure Backend URL
In `android/SmartClass/app/build.gradle.kts`:
- Physical Android phone via USB (`adb reverse tcp:3000 tcp:3000`) defaults to `http://127.0.0.1:3000/api/v1/`.
- Android Emulator override: pass `-PSMARTCLASS_HOST=10.0.2.2` to Gradle.
- Production: set `API_BASE_URL` and `WS_BASE_URL` to your HTTPS server domain.

### Step 3: Build & Install APK
```bash
cd SmartClass/android/SmartClass
.\gradlew.bat --no-daemon assembleDebug testDebugUnitTest
```
The compiled debug APK is generated at:
`android/SmartClass/app/build/outputs/apk/debug/app-debug.apk`

Install onto a USB-debugging phone (or run `SmartClass/start-mobile-test.ps1 -Seed` to start Postgres, tunnel USB port 3000, install APK, and launch the backend):
```bash
adb reverse tcp:3000 tcp:3000
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
