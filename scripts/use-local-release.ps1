# Dot-source in your current PowerShell: . ./scripts/use-local-release.ps1
$taskTokenPath = Join-Path $env:USERPROFILE '.zeropad/forge-release-token.xml'
if (!(Test-Path -LiteralPath $taskTokenPath)) {
    throw 'No local release token. Set ZEROPAD_FORGE_TOKEN from your secure secret store; see docs/RELEASING.md.'
}
$taskSecureToken = Import-Clixml -LiteralPath $taskTokenPath
$taskTokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskSecureToken)
try {
    $env:ZEROPAD_FORGE_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskTokenPointer)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskTokenPointer)
}
Write-Host 'Repository-restricted release token loaded for this PowerShell session. Its value has not been printed.'
