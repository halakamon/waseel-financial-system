# Shared helpers for the backup scripts. Keep this file ASCII (Windows PowerShell 5.1).
$ErrorActionPreference = 'Stop'

function Get-WaseelDb {
    param([string]$Container)
    $envFile = Join-Path $PSScriptRoot '../api/.env'
    if (-not (Test-Path $envFile)) { throw "Not found: $envFile" }
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
    if ($line -notmatch 'postgres(ql)?://([^:@/]+)(:[^@]*)?@([^:/]+)(:(\d+))?/([^?"''\s]+)') {
        throw 'Could not read DATABASE_URL from api/.env'
    }
    $user = [uri]::UnescapeDataString($Matches[2])
    $name = $Matches[7]
    $port = '5432'
    if ($Matches[6]) { $port = $Matches[6] }

    if (-not $Container) {
        $running = docker ps --format '{{.Names}}|{{.Ports}}'
        if ($LASTEXITCODE -ne 0) { throw 'Docker is not running. Start Docker Desktop and try again.' }
        $found = @($running | Where-Object { $_ -match (":" + $port + "->") })
        if ($found.Count -ne 1) {
            throw "Could not find one container publishing port $port. Pass -Container <name> (see: docker ps)."
        }
        $Container = $found[0].Split('|')[0]
    }
    return @{ Container = $Container; User = $user; Name = $name }
}

function Invoke-InDb {
    docker exec @args
    if ($LASTEXITCODE -ne 0) { throw "Command failed inside the database container: $($args -join ' ')" }
}
