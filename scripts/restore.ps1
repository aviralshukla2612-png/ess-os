param (
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,
    [string]$DbPath = ".\production-data\production.db",
    [string]$BackupDir = ".\backups",
    [string]$ContainerName = "ess-os-app"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -Path $BackupFile)) {
    Write-Error "Error: Backup file not found at $BackupFile"
    exit 1
}

$sqliteCmd = Get-Command sqlite3 -ErrorAction SilentlyContinue
if ($sqliteCmd) {
    $integrity = (& sqlite3 $BackupFile "PRAGMA integrity_check;") | Out-String
    if ($integrity.Trim() -ne "ok") {
        throw "CRITICAL: Refusing to restore corrupted backup: $integrity"
    }
}

Write-Host "WARNING: This will overwrite $DbPath." -ForegroundColor Yellow
$response = Read-Host "Are you sure you want to continue? (y/N)"
if ($response -notmatch "^[Yy]$") {
    Write-Host "Restore aborted."
    exit 1
}

Write-Host "Stopping $ContainerName container..."
docker stop $ContainerName 2>$null | Out-Null

if (Test-Path -Path $DbPath) {
    if (-not (Test-Path -Path $BackupDir)) { New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null }
    $preRestore = Join-Path $BackupDir "pre_restore_$(Get-Date -Format 'yyyyMMdd_HHmmss').db"
    Copy-Item -Path $DbPath -Destination $preRestore -Force
    Write-Host "Pre-restore safety snapshot saved to $preRestore"
}

Remove-Item "${DbPath}-wal" -Force -ErrorAction SilentlyContinue
Remove-Item "${DbPath}-shm" -Force -ErrorAction SilentlyContinue
Copy-Item -Path $BackupFile -Destination $DbPath -Force

Write-Host "Starting $ContainerName container..."
docker start $ContainerName 2>$null | Out-Null

Write-Host "Restore complete!" -ForegroundColor Green
