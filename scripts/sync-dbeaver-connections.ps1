<#
.SYNOPSIS
    Safely pre-configures all 6 ESS Production VPS database connections inside local
    Windows DBeaver Desktop (data-sources.json) with SSH key tunneling and zero plaintext passwords.

.DESCRIPTION
    - Creates a timestamped backup of data-sources.json before making any edits.
    - Preserves all existing DBeaver connections.
    - Adds an "ESS Production VPS" folder with:
        1. VPS - ESS Chatbot (Prod)       [PostgreSQL via SSH -> 127.0.0.1:5434]
        2. VPS - Recruitment DB           [PostgreSQL via SSH -> 127.0.0.1:5433]
        3. VPS - Mandap Admin DB          [PostgreSQL via SSH -> 127.0.0.1:5435]
        4. VPS - ESS Chatbot (Staging)    [PostgreSQL via SSH -> 127.0.0.1:5499]
        5. VPS - RudraPG DB               [MySQL 8 via SSH   -> 127.0.0.1:3307]
        6. VPS - ESS OS (Read-Only)       [Local SQLite Snapshot]
    - Never writes any plaintext database passwords. DBeaver prompts once on first connect
      and stores your password encrypted in credentials-config.json.
#>

param(
    [switch]$CloseAndReopen,
    [string]$DataSourcesPath = "$env:APPDATA\DBeaverData\workspace6\General\.dbeaver\data-sources.json",
    [string]$SshKeyPath = "$env:USERPROFILE\.ssh\id_ed25519",
    [string]$SqliteSnapshotPath = "$env:USERPROFILE\Documents\ESS-DB-Snapshots\ess-os-latest.db",
    [string]$VpsHost = "187.127.131.178",
    [string]$SshUser = "root"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $DataSourcesPath)) {
    throw "DBeaver data-sources.json not found at $DataSourcesPath. Launch DBeaver once first."
}

$running = Get-Process -Name "dbeaver" -ErrorAction SilentlyContinue
if ($running) {
    if (-not $CloseAndReopen) {
        throw "DBeaver is currently running (PID $($running[0].Id)). Close DBeaver first or pass -CloseAndReopen so DBeaver does not overwrite data-sources.json on exit."
    }
    Write-Host "[1/4] Closing running DBeaver gracefully..." -ForegroundColor Yellow
    foreach ($proc in $running) {
        $null = $proc.CloseMainWindow()
    }
    $waited = 0
    while ((Get-Process -Name "dbeaver" -ErrorAction SilentlyContinue) -and $waited -lt 15) {
        Start-Sleep -Seconds 1
        $waited++
    }
    $stillRunning = Get-Process -Name "dbeaver" -ErrorAction SilentlyContinue
    if ($stillRunning) {
        $stillRunning | Stop-Process -Force
        Start-Sleep -Seconds 2
    }
}

# Backup existing data-sources.json
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupPath = "${DataSourcesPath}.${timestamp}.bak"
Copy-Item -Path $DataSourcesPath -Destination $backupPath -Force
Write-Host "[2/4] Backed up existing config -> $backupPath" -ForegroundColor Cyan

# Use Node.js for lossless JSON manipulation (preserves exact key casing & formatting)
$nodeScript = @'
const fs = require("fs");
const [dsPath, sshKey, sqlitePath, vpsHost, sshUser] = process.argv.slice(2);

const data = JSON.parse(fs.readFileSync(dsPath, "utf8"));
data.folders = data.folders || {};
data.connections = data.connections || {};
data["connection-types"] = data["connection-types"] || {};

const FOLDER = "ESS Production VPS";
data.folders[FOLDER] = data.folders[FOLDER] || {};

// Add Production safety connection-type (prompts before executing destructive SQL)
if (!data["connection-types"].prod) {
  data["connection-types"].prod = {
    name: "Production",
    color: "247,159,129",
    colorDark: "136,52,52",
    description: "Production database (confirmation enabled)",
    "auto-commit": true,
    "confirm-execute": false,
    "confirm-data-change": true,
    "smart-commit": false,
    "smart-commit-recover": true,
    "auto-close-transactions": true,
    "close-transactions-period": 600,
    "auto-close-connections": true,
    "close-connections-period": 3600,
    security: {
      "permission-restrictions": []
    }
  };
}

function makeSshHandler() {
  return {
    ssh_tunnel: {
      type: "TUNNEL",
      enabled: true,
      "save-password": true,
      user: sshUser,
      properties: {
        host: vpsHost,
        port: 22,
        authType: "PUBLIC_KEY",
        keyPath: sshKey,
        implementation: "sshj",
        bypassHostVerification: false,
        shareTunnels: false,
        aliveInterval: 30000
      }
    }
  };
}

const pgConnections = [
  {
    id: "ess-vps-chatbot-prod",
    name: "VPS - ESS Chatbot (Prod)",
    port: "5434",
    database: "ess_chatbot",
    user: "postgres",
    type: "prod"
  },
  {
    id: "ess-vps-recruitment",
    name: "VPS - Recruitment DB",
    port: "5433",
    database: "recruitment_db",
    user: "postgres",
    type: "prod"
  },
  {
    id: "ess-vps-mandap",
    name: "VPS - Mandap Admin DB",
    port: "5435",
    database: "mandap_db",
    user: "mandap",
    type: "prod"
  },
  {
    id: "ess-vps-chatbot-staging",
    name: "VPS - ESS Chatbot (Staging)",
    port: "5499",
    database: "ess_chatbot_staging",
    user: "postgres",
    type: "dev"
  }
];

for (const pg of pgConnections) {
  data.connections[pg.id] = {
    provider: "postgresql",
    driver: "postgres-jdbc",
    name: pg.name,
    folder: FOLDER,
    "save-password": true,
    configuration: {
      host: "127.0.0.1",
      port: pg.port,
      database: pg.database,
      url: `jdbc:postgresql://127.0.0.1:${pg.port}/${pg.database}`,
      configurationType: "MANUAL",
      type: pg.type,
      user: pg.user,
      "auth-model": "native",
      handlers: makeSshHandler()
    }
  };
}

// MySQL 8 (RudraPG DB)
data.connections["ess-vps-rudrapg-mysql"] = {
  provider: "mysql",
  driver: "mysql8",
  name: "VPS - RudraPG DB",
  folder: FOLDER,
  "save-password": true,
  configuration: {
    host: "127.0.0.1",
    port: "3307",
    database: "rudrapg_db",
    url: "jdbc:mysql://127.0.0.1:3307/rudrapg_db",
    configurationType: "MANUAL",
    type: "prod",
    user: "rudrapg_user",
    "auth-model": "native",
    properties: {
      allowPublicKeyRetrieval: "true",
      useSSL: "false"
    },
    handlers: makeSshHandler()
  }
};

// SQLite (ESS OS Read-Only Snapshot)
data.connections["ess-vps-ess-os-sqlite"] = {
  provider: "sqlite",
  driver: "sqlite_jdbc",
  name: "VPS - ESS OS (Read-Only Snapshot)",
  folder: FOLDER,
  "save-password": true,
  "read-only": true,
  configuration: {
    database: sqlitePath,
    url: `jdbc:sqlite:${sqlitePath}`,
    configurationType: "MANUAL",
    type: "prod",
    "auth-model": "native"
  }
};

fs.writeFileSync(dsPath, JSON.stringify(data, null, "\t") + "\n", "utf8");
console.log("CONNECTIONS_SAVED:", Object.keys(data.connections).join(", "));
'@

Write-Host "[3/4] Writing 6 pre-configured ESS Production VPS connections..." -ForegroundColor Cyan
$nodeScript | node - $DataSourcesPath $SshKeyPath $SqliteSnapshotPath $VpsHost $SshUser
if ($LASTEXITCODE -ne 0) {
    Copy-Item -Path $backupPath -Destination $DataSourcesPath -Force
    throw "Failed to update data-sources.json; restored backup from $backupPath"
}

if ($CloseAndReopen) {
    $dbeaverExe = "$env:LOCALAPPDATA\DBeaver\dbeaver.exe"
    if (Test-Path $dbeaverExe) {
        Write-Host "[4/4] Reopening Desktop DBeaver..." -ForegroundColor Green
        Start-Process -FilePath $dbeaverExe
    }
} else {
    Write-Host "[4/4] Done! Launch DBeaver to see the 'ESS Production VPS' folder." -ForegroundColor Green
}
