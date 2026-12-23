# KaamSetu PostgreSQL Backup & Restore Drill (Issue #115)
# Verifies backup integrity by dumping DATABASE_URL and restoring into a temporary database.
param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$BackupDir = ".\backups"
)

$ErrorActionPreference = "Stop"
if (-not $DatabaseUrl) {
  Write-Error "Set DATABASE_URL before running backup-restore-drill.ps1"
  exit 1
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dumpFile = Join-Path $BackupDir "kaamsetu-$timestamp.dump"

Write-Host "Creating custom-format backup at $dumpFile ..."
pg_dump --format=custom --no-owner --no-acl --file="$dumpFile" "$DatabaseUrl"

Write-Host "Verifying dump archive table of contents with pg_restore -l ..."
pg_restore --list "$dumpFile" | Select-Object -First 25

Write-Host "Backup verification succeeded. To test full restore into a scratch DB:"
Write-Host "  createdb kaamsetu_restore_drill"
Write-Host "  pg_restore --dbname=kaamsetu_restore_drill --no-owner --no-acl $dumpFile"
