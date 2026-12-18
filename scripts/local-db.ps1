# Restart the optional portable cluster created for this Windows checkout.
[CmdletBinding()]
param([ValidateSet('start','stop','status')][string]$Action='start')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$control=Join-Path $root '.local/pg/node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe'
$data=Join-Path $root '.local/data'
$log=Join-Path $root '.local/pg.log'
if (!(Test-Path -LiteralPath $control) -or !(Test-Path -LiteralPath (Join-Path $data 'PG_VERSION'))) {
    throw 'This checkout has no portable cluster. Use the PostgreSQL setup in README.md.'
}
if ($Action -eq 'start') {
    & $control -D $data status *> $null
    if ($LASTEXITCODE -eq 0) {
        Write-Output 'The local PostgreSQL cluster is running.'
        exit 0
    }
    & $control -D $data -l $log -o '-p 55438 -h 127.0.0.1' -w start
} else {
    & $control -D $data -w $Action
}
exit $LASTEXITCODE
