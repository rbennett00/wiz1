param(
    [Parameter(Mandatory, Position=0)]
    [ValidatePattern('^[a-z0-9]+(-[a-z0-9]+)*$')]
    [string]$Fix,
    [Parameter(Mandatory, Position=1)]
    [ValidatePattern('^[0-9]+(\.[0-9]+){1,2}$')]
    [string]$Version
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root "patches/$Fix"
$files = @(
    (Join-Path $source "patch-$Fix.mjs")
    (Join-Path $source "$Fix-readme.txt")
)
foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "Missing player file $file"
    }
}
$build = Join-Path $root 'build'
$archive = Join-Path $build "wiz1-$Fix-v$Version.zip"
if (Test-Path -LiteralPath $archive) {
    throw "Archive already exists at $archive"
}
New-Item -ItemType Directory -Path $build -Force | Out-Null
Compress-Archive -LiteralPath $files -DestinationPath $archive
Write-Output $archive
