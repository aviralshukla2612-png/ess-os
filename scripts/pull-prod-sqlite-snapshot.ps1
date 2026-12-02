<#
.SYNOPSIS
    Safely downloads the latest verified daily SQLite backup of ESS OS (production.db)
    from the production VPS into a local snapshots folder for read-only inspection in DBeaver.

.DESCRIPTION
    Never opens or locks the live production.db file on the VPS. Instead, it locates the
    newest verified snapshot under /root/ess-os-backups/daily/ and copies it over SSH/SCP
    to C:\Users\<User>\Documents\ESS-DB-Snapshots\ess-os-latest.db.
#>

param(
    [string]$VpsHost = "root@187.127.131.178",
    [string]$IdentityFile = "$env:USERPROFILE\.ssh\id_ed25519",
    [string]$OutputDir = "$env:USERPROFILE\Documents\ESS-DB-Snapshots"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $IdentityFile)) {
    throw "SSH private key not found at $IdentityFile"
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

Write-Host "[1/3] Finding latest verified daily ESS OS snapshot on $VpsHost..." -ForegroundColor Cyan
$latestRemote = (& ssh -i $IdentityFile -o BatchMode=yes $VpsHost "ls -1t /root/ess-os-backups/daily/production_*.db | head -n 1").Trim()

if ([string]::IsNullOrWhiteSpace($latestRemote)) {
    throw "No daily SQLite backup found under /root/ess-os-backups/daily/ on $VpsHost"
}

$destFile = Join-Path $OutputDir "ess-os-latest.db"
$tempFile = Join-Path $OutputDir "ess-os-latest.db.tmp"

Write-Host "[2/3] Downloading $(Split-Path $latestRemote -Leaf) -> $destFile ..." -ForegroundColor Cyan
& scp -i $IdentityFile -o BatchMode=yes "${VpsHost}:${latestRemote}" $tempFile
if ($LASTEXITCODE -ne 0) {
    throw "SCP download failed with exit code $LASTEXITCODE"
}

# Verify SQLite magic header ("SQLite format 3\0")
$headerBytes = [System.IO.File]::ReadAllBytes($tempFile)[0..15]
$headerStr = [System.Text.Encoding]::ASCII.GetString($headerBytes)
if (-not $headerStr.StartsWith("SQLite format 3")) {
    Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
    throw "Downloaded file does not have a valid SQLite 3 header."
}

Move-Item -Path $tempFile -Destination $destFile -Force

$fileInfo = Get-Item $destFile
Write-Host "[3/3] Done! Snapshot ready ($('{0:N2}' -f ($fileInfo.Length / 1MB)) MB):" -ForegroundColor Green
Write-Host "      $destFile" -ForegroundColor White
Write-Host "      Open 'VPS - ESS OS (Read-Only Snapshot)' in DBeaver to browse safely." -ForegroundColor Gray
