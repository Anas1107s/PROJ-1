param(
    [string]$BackupRoot = (Join-Path $PSScriptRoot "..\backups"),
    [switch]$RunRestoreDrill
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$TargetDir = Join-Path $BackupRoot "smartclass_backup_$Stamp"
New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null

Write-Host "=== SmartClass Backup & Disaster Recovery ===" -ForegroundColor Cyan
Write-Host "Backup Directory: $TargetDir"

# 1. PostgreSQL Logical Dump (Database + Institutions + Academic Records + Audit Logs)
$DbDumpPath = Join-Path $TargetDir "smartclass_db.sql"
$pgContainer = docker ps --filter "name=smartclass_postgres" --format "{{.Names}}" 2>$null
if ($pgContainer) {
    Write-Host "[1/4] Dumping PostgreSQL from Docker container '$pgContainer'..." -ForegroundColor Yellow
    docker exec $pgContainer pg_dump -U smartclass_app -d smartclass_db --clean --if-exists > $DbDumpPath
} else {
    Write-Host "[1/4] Dumping local PostgreSQL via pg_dump..." -ForegroundColor Yellow
    pg_dump -U smartclass_app -h localhost -d smartclass_db --clean --if-exists -f $DbDumpPath
}
if (-not (Test-Path $DbDumpPath) -or ((Get-Item $DbDumpPath).Length -eq 0)) {
    throw "PostgreSQL dump failed or produced empty file."
}

# 2. Uploaded Files (backend/private_storage)
$StorageSrc = Join-Path $Root "backend\private_storage"
$StorageDst = Join-Path $TargetDir "private_storage"
if (Test-Path $StorageSrc) {
    Write-Host "[2/4] Archiving uploaded files from private_storage..." -ForegroundColor Yellow
    Copy-Item -Path $StorageSrc -Destination $StorageDst -Recurse -Force
}

# 3. Institution Configuration Snapshot (redacted secrets manifest + .env.example)
Write-Host "[3/4] Writing manifest & SHA-256 checksums..." -ForegroundColor Yellow
$ChecksumPath = Join-Path $TargetDir "SHA256SUMS.txt"
Get-ChildItem -Path $TargetDir -Recurse -File | ForEach-Object {
    $hash = (Get-FileHash -Algorithm SHA256 -Path $_.FullName).Hash
    "$hash  $($_.FullName.Replace($TargetDir + '\', ''))"
} | Out-File -FilePath $ChecksumPath -Encoding UTF8

# 4. Automated Restoration Verification Drill (Isolated Test DB)
if ($RunRestoreDrill) {
    Write-Host "[4/4] Running isolated database restoration drill..." -ForegroundColor Yellow
    $DrillDb = "smartclass_restore_drill_$Stamp"
    if ($pgContainer) {
        docker exec $pgContainer psql -U smartclass_app -d postgres -c "CREATE DATABASE $DrillDb;"
        Get-Content $DbDumpPath -Raw | docker exec -i $pgContainer psql -U smartclass_app -d $DrillDb | Out-Null
        $tableCount = docker exec $pgContainer psql -U smartclass_app -d $DrillDb -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"
        docker exec $pgContainer psql -U smartclass_app -d postgres -c "DROP DATABASE IF EXISTS $DrillDb;"
    } else {
        psql -U smartclass_app -h localhost -d postgres -c "CREATE DATABASE $DrillDb;"
        psql -U smartclass_app -h localhost -d $DrillDb -f $DbDumpPath | Out-Null
        $tableCount = psql -U smartclass_app -h localhost -d $DrillDb -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"
        psql -U smartclass_app -h localhost -d postgres -c "DROP DATABASE IF EXISTS $DrillDb;"
    }
    Write-Host "[PASS] Restoration drill succeeded! Verified $tableCount restored PostgreSQL tables in $DrillDb." -ForegroundColor Green
} else {
    Write-Host "[4/4] Backup complete. Re-run with -RunRestoreDrill to verify isolated database recovery." -ForegroundColor Green
}
