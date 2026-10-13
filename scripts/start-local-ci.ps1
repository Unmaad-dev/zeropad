param([string]$RunnerRoot = (Join-Path $env:LOCALAPPDATA 'ZeroPad/ci'))
$ErrorActionPreference = 'Stop'
$taskRunnerRoot = [IO.Path]::GetFullPath($RunnerRoot)
$taskBinary = Join-Path $taskRunnerRoot 'gitea-runner.exe'
if (!(Test-Path -LiteralPath (Join-Path $taskRunnerRoot '.runner'))) { throw 'Run scripts/setup-local-ci.ps1 first.' }
if ((Get-FileHash -LiteralPath $taskBinary -Algorithm SHA256).Hash -ne '5e9c90bd0b2f7c6c25008cb81cbf12b39a72da0eaaf0271a47ef9f65fa7c4ed0') { throw 'Runner checksum mismatch.' }
$taskSecrets = @('ZEROPAD_FORGE_TOKEN','TAURI_SIGNING_PRIVATE_KEY','TAURI_SIGNING_PRIVATE_KEY_PASSWORD','CLOUDFLARE_API_TOKEN','GH_TOKEN','GITHUB_TOKEN','AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_SESSION_TOKEN','SSH_AUTH_SOCK','SSH_AGENT_PID')
$taskSavedEnvironment = @{}
foreach ($taskName in $taskSecrets) {
    $taskSavedEnvironment[$taskName] = [Environment]::GetEnvironmentVariable($taskName, 'Process')
    [Environment]::SetEnvironmentVariable($taskName, $null, 'Process')
}
$taskPreviousPath = $env:PATH
try {
    $taskPwsh = Get-Command pwsh -ErrorAction SilentlyContinue
    if ($taskPwsh) { $env:PATH = (Split-Path $taskPwsh.Source) + ';' + $env:PATH }
    elseif (Test-Path (Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe')) {
        $env:PATH = (Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell') + ';' + $env:PATH
    } else { throw 'PowerShell 7 (pwsh) is required for Windows workflow steps.' }
    foreach ($taskTool in @('node','npm','git','cargo')) { if (!(Get-Command $taskTool -ErrorAction SilentlyContinue)) { throw "Missing build tool: $taskTool" } }
    Write-Host 'Running one owner-triggered verification job. Ctrl+C stops waiting; the runner exits after the job. No release secrets are loaded.'
    Push-Location $taskRunnerRoot
    try { & $taskBinary --config config.yaml daemon --once }
    finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'The runner failed. Read the run in Forge Actions for the result.' }
} finally {
    $env:PATH = $taskPreviousPath
    foreach ($taskName in $taskSecrets) { [Environment]::SetEnvironmentVariable($taskName, $taskSavedEnvironment[$taskName], 'Process') }
}
