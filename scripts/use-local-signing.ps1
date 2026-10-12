# Dot-source in your current PowerShell: . ./scripts/use-local-signing.ps1
$taskSigningFolder=Join-Path $env:USERPROFILE '.zeropad'
$taskKeyPath=Join-Path $taskSigningFolder 'updater.key'
$taskPasswordPath=Join-Path $taskSigningFolder 'updater-password.xml'
if (!(Test-Path -LiteralPath $taskKeyPath) -or !(Test-Path -LiteralPath $taskPasswordPath)) {
    throw 'No local signing key. Follow docs/RELEASING.md; never replace an existing production key.'
}
$taskSecurePassword=Import-Clixml -LiteralPath $taskPasswordPath
$taskPasswordPointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskSecurePassword)
try {
    $env:TAURI_SIGNING_PRIVATE_KEY=[IO.File]::ReadAllText($taskKeyPath).Trim()
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskPasswordPointer)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskPasswordPointer)
}
Write-Host 'Local signing key loaded for this PowerShell session. Key material has not been printed.'
