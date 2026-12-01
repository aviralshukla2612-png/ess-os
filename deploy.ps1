param (
    [Parameter(Mandatory = $true)]
    [string]$ServerHost,
    [string]$RemotePath = "/vps",
    [string]$ZipFile = "ess-os-release.zip"
)

$ErrorActionPreference = "Stop"

Write-Host "Creating clean deployment archive (excluding secrets, databases, and build caches)..."
$tempDir = Join-Path $env:TEMP "ess-os-deploy-$(Get-Date -Format 'yyyyMMddHHmmss')"
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

try {
    robocopy . $tempDir /MIR `
        /XD node_modules .next .git production-data backups playwright-report test-results scratch `
        /XF .env ".env.*" "*.zip" "*.db" "*.db-wal" "*.db-shm" deploy.ps1 | Out-Null

    if ($LASTEXITCODE -ge 8) {
        throw "Robocopy failed with exit code $LASTEXITCODE"
    }

    if (Test-Path $ZipFile) { Remove-Item $ZipFile -Force }
    Compress-Archive -Path "$tempDir\*" -DestinationPath $ZipFile -Force

    Write-Host "Uploading release archive to ${ServerHost}:${RemotePath}/ ..."
    scp $ZipFile "${ServerHost}:${RemotePath}/"

    Write-Host ""
    Write-Host "Upload complete. Next steps on server:" -ForegroundColor Green
    Write-Host "  cd $RemotePath"
    Write-Host "  ./ess-os/scripts/backup.sh"
    Write-Host "  unzip -o $ZipFile -d ess-os"
    Write-Host "  cd ess-os && docker compose up -d --build"
} finally {
    if (Test-Path $ZipFile) { Remove-Item $ZipFile -Force }
    if (Test-Path $tempDir) { Remove-Item -Recurse -Force $tempDir }
}
