param (
    [string]$DbPath = ".\production-data\production.db",
    [string]$BackupDir = ".\backups",
    [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

if (-not (Test-Path -Path $DbPath)) {
    Write-Error "Error: Database file not found at $DbPath"
    exit 1
}

$Timestamp = (Get-Date).ToString("yyyyMMdd_HHmmss")
$BackupFile = Join-Path $BackupDir "ess_os_$Timestamp.db"

$sqliteCmd = Get-Command sqlite3 -ErrorAction SilentlyContinue
if ($sqliteCmd) {
    Write-Host "Creating online SQLite backup via sqlite3..."
    & sqlite3 $DbPath ".timeout 5000" ".backup '$BackupFile'"
    if ($LASTEXITCODE -ne 0) {
        throw "sqlite3 .backup failed with exit code $LASTEXITCODE"
    }

    $integrity = (& sqlite3 $BackupFile "PRAGMA integrity_check;") | Out-String
    if ($integrity.Trim() -ne "ok") {
        Remove-Item $BackupFile -Force -ErrorAction SilentlyContinue
        throw "Backup failed PRAGMA integrity_check: $integrity"
    }
    Write-Host "Integrity check passed: ok" -ForegroundColor Green
} else {
    Write-Warning "sqlite3 CLI not found in PATH; copying database file (ensure app container is stopped for consistency)."
    Copy-Item -Path $DbPath -Destination $BackupFile -Force
}

$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "ess_os_*.db" |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    Remove-Item -Force

Write-Host "Backup stored at $BackupFile" -ForegroundColor Green
