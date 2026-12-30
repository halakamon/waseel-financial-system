# Restores the newest backup into a temporary database and compares row counts.
# The live database is only read.
param(
    [string]$BackupDir = (Join-Path $HOME 'WaseelBackups'),
    [string]$Container = ''
)
. (Join-Path $PSScriptRoot 'db-common.ps1')

$testDb = 'waseel_restore_test'
$inside = '/tmp/restore_test.dump'
$countSql = "SELECT table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"

$db = Get-WaseelDb -Container $Container
if ($db.Name -eq $testDb) { throw 'api/.env points at the test database; refusing to continue.' }

$latest = Get-ChildItem $BackupDir -Filter 'waseel_*.dump' | Sort-Object Name | Select-Object -Last 1
if (-not $latest) { throw "No backups in $BackupDir. Run backup-db.ps1 first." }
Write-Host "Testing $($latest.Name)"

try {
    docker cp $latest.FullName "$($db.Container):$inside"
    if ($LASTEXITCODE -ne 0) { throw 'docker cp failed' }
    Invoke-InDb $db.Container dropdb -U $db.User --if-exists $testDb
    Invoke-InDb $db.Container createdb -U $db.User -T template0 $testDb
    Invoke-InDb $db.Container pg_restore -U $db.User -d $testDb --exit-on-error --no-owner $inside

    $restored = @(Invoke-InDb $db.Container psql -U $db.User -d $testDb -At -c $countSql)
    $live = @(Invoke-InDb $db.Container psql -U $db.User -d $db.Name -At -c $countSql)
    if ($restored.Count -eq 0) { throw 'The restored database has no tables.' }

    $liveMap = @{}
    foreach ($row in $live) { $k, $v = $row.Split('='); $liveMap[$k] = $v }
    Write-Host ('{0,-28}{1,10}{2,10}' -f 'Table', 'Backup', 'Live now')
    foreach ($row in $restored) {
        $k, $v = $row.Split('=')
        Write-Host ('{0,-28}{1,10}{2,10}' -f $k, $v, $liveMap[$k])
    }

    Write-Host 'RESTORE TEST PASSED. Small differences are normal if work was recorded after the backup.' -ForegroundColor Green
}
finally {
    docker exec $db.Container dropdb -U $db.User --if-exists $testDb
    docker exec $db.Container rm -f $inside
}
