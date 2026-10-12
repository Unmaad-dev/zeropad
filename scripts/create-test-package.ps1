$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1') -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskRoot = Split-Path -Parent $PSScriptRoot
function Get-PayloadHash([string] $path) {
    $algorithm = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead($path)
    try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $stream.Dispose(); $algorithm.Dispose() }
}
$config = Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'src-tauri/tauri.conf.json') | ConvertFrom-Json
$installerName = "ZeroPad_$($config.version)_x64-setup.exe"
$installer = Join-Path $taskRoot "target/release/bundle/nsis/$installerName"
if (!(Test-Path -LiteralPath $installer)) { throw 'Build the offline installer before creating a test package.' }
# An old tiny installer must never be mistaken for the offline bundle.
if ((Get-Item -LiteralPath $installer).Length -lt 50000000) {
    throw 'This installer does not appear to contain the offline WebView2 payload. Use npm run package:windows.'
}
$packageName = "ZeroPad_$($config.version)_windows-x64_testing_$(Get-Date -Format 'yyyyMMdd-HHmmss')"
$releaseRoot = Join-Path $taskRoot 'releases'
$folder = Join-Path $releaseRoot $packageName
if (Test-Path -LiteralPath $folder) { throw 'Test package already exists; retry with a fresh timestamp.' }
New-Item -ItemType Directory -Path $folder -Force | Out-Null
Copy-Item -LiteralPath $installer -Destination (Join-Path $folder $installerName)
Copy-Item -LiteralPath (Join-Path $taskRoot 'docs/TESTING.md') -Destination (Join-Path $folder 'TESTING.md')
$sourceCommit = (& git -C $taskRoot rev-parse HEAD).Trim()
$metadata = @{
    product = 'ZeroPad'
    version = $config.version
    architecture = 'x64'
    channel = 'friend-testing'
    createdUtc = [DateTime]::UtcNow.ToString('o')
    sourceCommit = $sourceCommit
    workingTreeModified = [bool](& git -C $taskRoot status --porcelain)
    webview = 'Microsoft WebView2 Evergreen offline installer'
    outputDriver = 'ViGEmBus 1.22.0'
    driverSha256 = Get-PayloadHash (Join-Path $taskRoot 'src-tauri/vendor/ViGEmBus_1.22.0_x64_x86_arm64.exe')
    signed = $false
}
[IO.File]::WriteAllText((Join-Path $folder 'BUILD.json'), ($metadata | ConvertTo-Json) + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
$checksums = foreach ($name in @($installerName, 'TESTING.md', 'BUILD.json')) {
    (Get-PayloadHash (Join-Path $folder $name)) + '  ' + $name
}
[IO.File]::WriteAllText((Join-Path $folder 'SHA256SUMS.txt'), ($checksums -join [Environment]::NewLine) + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
$zipPath = Join-Path $releaseRoot ($packageName + '.zip')
[IO.Compression.ZipFile]::CreateFromDirectory($folder, $zipPath, [IO.Compression.CompressionLevel]::Optimal, $false)
[IO.File]::WriteAllText(($zipPath + '.sha256'), (Get-PayloadHash $zipPath) + '  ' + [IO.Path]::GetFileName($zipPath) + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
Write-Host "Share this file: $zipPath"
Write-Host ("Size: {0:N1} MB" -f ((Get-Item -LiteralPath $zipPath).Length / 1MB))
