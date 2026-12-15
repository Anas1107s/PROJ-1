param(
    [switch]$Seed,
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$BackendDir = Join-Path $Root "backend"
$ApkPath = Join-Path $Root "android\SmartClass\app\build\outputs\apk\debug\app-debug.apk"
$Adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"

Write-Host "=== SmartClass Mobile Test Launcher ===" -ForegroundColor Cyan

# 1. Start PostgreSQL via Docker if Docker Desktop is available, else verify port 5432
$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
$pgUp = $false
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $tcp.Connect("127.0.0.1", 5432)
    $tcp.Close()
    $pgUp = $true
} catch {
    $pgUp = $false
}

if (-not $pgUp) {
    if ($dockerCmd) {
        Write-Host "Starting PostgreSQL via Docker Compose..." -ForegroundColor Yellow
        Push-Location $Root
        docker compose up -d postgres
        Pop-Location
        Write-Host "Waiting for PostgreSQL on localhost:5432..."
        for ($i = 0; $i -lt 30; $i++) {
            Start-Sleep -Seconds 2
            try {
                $t = New-Object System.Net.Sockets.TcpClient
                $t.Connect("127.0.0.1", 5432)
                $t.Close()
                $pgUp = $true
                break
            } catch {}
        }
    }
}

if (-not $pgUp) {
    Write-Error "PostgreSQL is NOT running on localhost:5432. Start Docker Desktop or PostgreSQL 16 first (see docs/SETUP_GUIDE.md)."
}
Write-Host "[OK] PostgreSQL reachable on localhost:5432" -ForegroundColor Green

# 2. Optional Demo Seed
if ($Seed) {
    Write-Host "Seeding demo institution, users, and sample course (DEMO101)..." -ForegroundColor Yellow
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
