param(
    [string]$BackupDir = (Join-Path $HOME 'WaseelBackups'),
    [string]$CopyTo = '',
    [int]$KeepDays = 30,
    [string]$Container = ''
)
. (Join-Path $PSScriptRoot 'db-common.ps1')

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$log = Join-Path $BackupDir 'backup.log'

try {
    $db = Get-WaseelDb -Container $Container
    $stamp = Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'
    $fileName = "waseel_$stamp.dump"
    $inside = "/tmp/$fileName"
    $target = Join-Path $BackupDir $fileName

    # Dump inside the container, then copy: PowerShell redirection would corrupt a binary file
    Invoke-InDb $db.Container pg_dump -U $db.User -d $db.Name -Fc -f $inside
    Invoke-InDb $db.Container pg_restore --list $inside | Out-Null
    docker cp "$($db.Container):$inside" $target
    if ($LASTEXITCODE -ne 0) { throw 'docker cp failed' }
    Invoke-InDb $db.Container rm -f $inside

    $size = (Get-Item $target).Length
    if ($size -eq 0) { throw "Backup file is empty: $target" }

    if ($CopyTo) {
        New-Item -ItemType Directory -Force -Path $CopyTo | Out-Null
        Copy-Item $target $CopyTo
    }

    # Old files are removed only after today's backup succeeded
    Get-ChildItem $BackupDir -Filter 'waseel_*.dump' |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } |
        Remove-Item

    Add-Content $log "$(Get-Date -Format s) OK $fileName ($size bytes)"
    Write-Host "Backup saved: $target ($size bytes)"
}
catch {
    Add-Content $log "$(Get-Date -Format s) FAILED $($_.Exception.Message)"
    Write-Host "BACKUP FAILED: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
