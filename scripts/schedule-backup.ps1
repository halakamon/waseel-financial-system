# Creates (or replaces) the daily Windows task that runs backup-db.ps1
param(
    [string]$At = '20:00',
    [string]$CopyTo = ''
)
$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'backup-db.ps1'
$arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$script`""
if ($CopyTo) { $arguments += " -CopyTo `"$($CopyTo.TrimEnd('\'))`"" }

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments
$trigger = New-ScheduledTaskTrigger -Daily -At $At
# StartWhenAvailable: if the computer was off at that time, run as soon as it is back
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'Waseel database backup' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "Daily backup scheduled at $At."
