$ErrorActionPreference = 'Stop'
function Get-PayloadHash([string] $path) {
    $algorithm = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead($path)
    try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $stream.Dispose(); $algorithm.Dispose() }
}
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1')
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1') -Force
$taskRoot = Split-Path -Parent $PSScriptRoot
$vendor = Join-Path $taskRoot 'src-tauri/vendor'
New-Item -ItemType Directory -Path $vendor -Force | Out-Null
$downloads = @(
    @{
        Name = 'ViGEmBus_1.22.0_x64_x86_arm64.exe'
        Url = 'https://github.com/nefarius/ViGEmBus/releases/download/v1.22.0/ViGEmBus_1.22.0_x64_x86_arm64.exe'
        Sha256 = '89220a7865076b342892f98865f3499fb7c4cfd673159e89d352c360fd014c6a'
    },
    @{
        Name = 'ViGEmBus-LICENSE.txt'
        Url = 'https://raw.githubusercontent.com/nefarius/ViGEmBus/master/LICENSE'
        Sha256 = '3959f6ca50466675190590dfd024585744b6456ae7d39a3222e6550d62882586'
    }
)
foreach ($download in $downloads) {
    $destination = Join-Path $vendor $download.Name
    if (!(Test-Path -LiteralPath $destination)) {
        Write-Host "Downloading $($download.Name) from its official publisher..."
        Invoke-WebRequest -Uri $download.Url -OutFile ($destination + '.download')
        $actualHash = (Get-PayloadHash ($destination + '.download'))
        if ($actualHash -ne $download.Sha256) { throw "Checksum mismatch for $($download.Name)" }
        Move-Item -LiteralPath ($destination + '.download') -Destination $destination
    }
    if ((Get-PayloadHash $destination) -ne $download.Sha256) {
        throw "Checksum mismatch for $($download.Name). Refusing to package it."
    }
}
$driver = Join-Path $vendor $downloads[0].Name
$signature = Get-AuthenticodeSignature -LiteralPath $driver
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike '*Nefarius Software Solutions*') {
    throw "The driver must have a valid Nefarius Authenticode signature."
}
Write-Host 'Official ViGEmBus 1.22.0 signature and pinned checksums verified.'
& node (Join-Path $PSScriptRoot 'collect-licenses.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Dependency notice collection failed.' }
