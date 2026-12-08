[CmdletBinding()]
param(
    [string]$OfflineNode,
    [string]$RuntimeRoot,
    [switch]$PrepareOnly
)
$ErrorActionPreference = 'Stop'
$studioRoot = Split-Path $PSScriptRoot -Parent
$asset = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'runtime-manifest.json') -Raw | ConvertFrom-Json).node
function Test-NodeVersion([string]$exe) {
    if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { return $false }
    try {
        $version = & $exe --version 2>$null
        return $LASTEXITCODE -eq 0 -and $version -match '^v(\d+\.\d+\.\d+)$' -and [version]$Matches[1] -ge [version]'22.12.0'
    } catch { return $false }
}
function Test-PinnedNode([string]$file) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { return $false }
    return (Get-Item -LiteralPath $file).Length -eq $asset.downloadBytes -and
        (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -eq $asset.sha256
}
function Find-Node {
    if (-not $OfflineNode) {
        $installed = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($installed -and (Test-NodeVersion $installed.Source)) { return $installed.Source }
    }
    if ([Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITECTURE') -ne 'AMD64' -and
        [Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITEW6432') -ne 'AMD64') {
        throw 'Automatic Node.js installation requires Windows x64. Supply a compatible Node.js on PATH.'
    }
    $dir = Join-Path $RuntimeRoot ('node\' + $asset.version)
    [IO.Directory]::CreateDirectory($dir) | Out-Null
    $file = Join-Path $dir 'node.exe'
    if (Test-PinnedNode $file) { return $file }
    $lock = [IO.File]::Open((Join-Path $dir 'install.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    $part = Join-Path $dir 'node.exe.part'
    try {
        if (Test-PinnedNode $file) { return $file }
        if ($OfflineNode) {
            Copy-Item -LiteralPath $OfflineNode -Destination $part -Force
        } else {
            Write-Host ("Downloading official Node.js {0} ({1:N1} MiB) to {2}" -f $asset.version, ($asset.downloadBytes / 1MB), $dir)
            [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
            $ProgressPreference = 'SilentlyContinue'
            Invoke-WebRequest -UseBasicParsing -Uri $asset.sourceUrl -OutFile $part
        }
        if (-not (Test-PinnedNode $part)) { throw 'Node.js size or SHA-256 mismatch. The downloaded file was not activated.' }
        if (Test-Path -LiteralPath $file) { [IO.File]::Replace($part, $file, $null) }
        else { [IO.File]::Move($part, $file) }
        return $file
    } finally {
        if (Test-Path -LiteralPath $part) { Remove-Item -LiteralPath $part -Force }
        $lock.Dispose()
    }
}
try {
    if (-not $RuntimeRoot) {
        $data = if ($env:TELA_STUDIO_DATA_ROOT) { $env:TELA_STUDIO_DATA_ROOT } else { $studioRoot }
        try {
            [IO.Directory]::CreateDirectory($data) | Out-Null
            $probe = Join-Path $data ([guid]::NewGuid().ToString() + '.tmp')
            $handle = [IO.File]::Open($probe, 'CreateNew', 'Write', 'None')
            $handle.Dispose()
            [IO.File]::Delete($probe)
        } catch [UnauthorizedAccessException] {
            if ($env:TELA_STUDIO_DATA_ROOT) { throw }
            $data = Join-Path $env:LOCALAPPDATA 'TelaStudio'
            $env:TELA_STUDIO_DATA_ROOT = $data
            Write-Host ('Studio data: ' + $data)
        }
        $RuntimeRoot = Join-Path $data 'runtime'
    }
    $node = Find-Node
    if ($PrepareOnly) { Write-Output $node; exit 0 }
    & $node (Join-Path $studioRoot 'studio\server.mjs') --open
    exit $LASTEXITCODE
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
