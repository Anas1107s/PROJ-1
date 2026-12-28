param(
    [switch]$Seed,
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$BackendDir = Join-Path $Root "backend"
$ApkPath = Join-Path $Root "android\SmartClass\app\build\outputs\apk\debug\app-debug.apk"
$Adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"

Write-Host "=== SmartClass Mobile Test Launcher (Cloud Firestore Edition - No Docker) ===" -ForegroundColor Cyan

# 1. Verify .env and Cloud Firestore credentials
$EnvFile = Join-Path $BackendDir ".env"
if (-not (Test-Path $EnvFile)) {
    Write-Error "Missing backend\.env. Copy backend\.env.example to backend\.env and configure Firebase."
}
$ServiceAccount = Join-Path $BackendDir "firebase-service-account.json"
$HasB64 = Select-String -Path $EnvFile -Pattern "^FIREBASE_SERVICE_ACCOUNT_BASE64=.+" -Quiet
$HasEmulator = Select-String -Path $EnvFile -Pattern "^FIRESTORE_EMULATOR_HOST=.+" -Quiet
if (-not (Test-Path $ServiceAccount) -and -not $HasB64 -and -not $HasEmulator) {
    Write-Warning "Cloud Firestore credentials not found yet. Place firebase-service-account.json in backend\ or set FIREBASE_SERVICE_ACCOUNT_BASE64 in backend\.env."
} else {
    Write-Host "[OK] Cloud Firestore configuration detected (no Docker/PostgreSQL required)" -ForegroundColor Green
}

# 2. Optional Demo Seed into Cloud Firestore
if ($Seed) {
    Write-Host "Seeding demo institution, users, and sample course (DEMO101) into Cloud Firestore..." -ForegroundColor Yellow
    Push-Location $BackendDir
    npx ts-node src/database/seed.ts
    Pop-Location
}

# 3. Check ADB phone connection + forward port 3000 + install APK
if (Test-Path $Adb) {
    $devLines = (& $Adb devices) | Select-String "\tdevice$"
    if ($devLines.Count -gt 0) {
        Write-Host "[OK] Android phone connected via USB" -ForegroundColor Green
        & $Adb reverse tcp:3000 tcp:3000
        Write-Host "[OK] Tunneled phone 127.0.0.1:3000 -> PC localhost:3000" -ForegroundColor Green
        if (-not $SkipInstall) {
            if (Test-Path $ApkPath) {
                Write-Host "Installing debug APK to phone..." -ForegroundColor Yellow
                & $Adb install -r $ApkPath
            } else {
                Write-Warning "APK not found at $ApkPath. Run gradlew assembleDebug first."
            }
        }
    } else {
        Write-Warning "No USB-debugging Android phone detected yet. Enable USB Debugging on phone, plug in USB, accept prompt, and re-run."
    }
} else {
    Write-Warning "adb.exe not found at $Adb"
}

# 4. Start NestJS Backend
Write-Host "Starting SmartClass NestJS backend on http://localhost:3000 ..." -ForegroundColor Cyan
Push-Location $BackendDir
npm run start:dev
Pop-Location
