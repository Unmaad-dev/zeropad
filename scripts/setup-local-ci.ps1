param([string]$RunnerRoot = (Join-Path $env:LOCALAPPDATA 'ZeroPad/ci'))
$ErrorActionPreference = 'Stop'
$taskRunnerVersion = '5.0.0'
$taskRunnerHash = '5e9c90bd0b2f7c6c25008cb81cbf12b39a72da0eaaf0271a47ef9f65fa7c4ed0'
$taskRunnerRoot = [IO.Path]::GetFullPath($RunnerRoot)
$taskJobRoot = Join-Path ([IO.Path]::GetPathRoot($PSScriptRoot)) 'ZeroPadCI'
function Protect-Directory([string]$Path) {
    New-Item -ItemType Directory -Force -Path $Path | Out-Null
    $taskAcl = New-Object System.Security.AccessControl.DirectorySecurity
    $taskAcl.SetAccessRuleProtection($true, $false)
    foreach ($taskSid in @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544')) {
        $taskRule = New-Object System.Security.AccessControl.FileSystemAccessRule(
            (New-Object System.Security.Principal.SecurityIdentifier($taskSid)), 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
        $taskAcl.AddAccessRule($taskRule)
    }
    Set-Acl -LiteralPath $Path -AclObject $taskAcl
}
Protect-Directory $taskRunnerRoot
Protect-Directory $taskJobRoot
$taskBinary = Join-Path $taskRunnerRoot 'gitea-runner.exe'
if (!(Test-Path -LiteralPath $taskBinary)) {
    Invoke-WebRequest "https://gitea.com/gitea/runner/releases/download/v$taskRunnerVersion/gitea-runner-$taskRunnerVersion-windows-amd64.exe" -OutFile $taskBinary -UseBasicParsing
}
if ((Get-FileHash -LiteralPath $taskBinary -Algorithm SHA256).Hash -ne $taskRunnerHash) {
    throw 'Runner checksum mismatch. Do not start it.'
}
$taskConfig = @"
log:
  level: info
runner:
  file: .runner
  capacity: 1
  timeout: 1h
  shutdown_timeout: 30s
  insecure: false
  env_file: ''
  labels: [zeropad-local-windows:host]
  envs:
    CARGO_TARGET_DIR: '$($taskJobRoot.Replace('\','/'))/cargo-target'
    CARGO_INCREMENTAL: '0'
    CARGO_PROFILE_DEV_DEBUG: '0'
    CARGO_PROFILE_TEST_DEBUG: '0'
cache:
  enabled: false
host:
  workdir_parent: '$($taskJobRoot.Replace('\','/'))/workspaces'
health_check:
  enabled: true
  min_free_disk_space_mb: 8192
"@
[IO.File]::WriteAllText((Join-Path $taskRunnerRoot 'config.yaml'), $taskConfig)
$taskRegistrationPath = Join-Path $taskRunnerRoot '.runner'
if (Test-Path -LiteralPath $taskRegistrationPath) {
    Write-Host 'Runner files already exist; no duplicate registration created.'
    exit 0
}
$taskPreviousToken = $env:ZEROPAD_FORGE_TOKEN
try {
    . (Join-Path $PSScriptRoot 'use-local-release.ps1')
    $taskHeaders = @{ Authorization = 'token ' + $env:ZEROPAD_FORGE_TOKEN }
    $taskResponse = Invoke-RestMethod 'https://git.checkpointzero.net/api/v1/repos/coldweather/zeropad/actions/runners' -Method Post -Headers $taskHeaders -ContentType 'application/json' -Body '{"name":"zeropad-pc-on-demand","description":"Owner-only Windows verification; manual start, one job, no release credentials","ephemeral":false}'
    $taskRegistration = @{
        id = $taskResponse.id; uuid = $taskResponse.uuid; name = 'zeropad-pc-on-demand'
        token = $taskResponse.token; address = 'https://git.checkpointzero.net'
        labels = @('zeropad-local-windows:host'); ephemeral = $false
    }
    [IO.File]::WriteAllText($taskRegistrationPath, ($taskRegistration | ConvertTo-Json))
    Write-Host 'Repository-scoped Windows runner registered. It is stopped. No service or scheduled task was installed.'
} finally {
    $env:ZEROPAD_FORGE_TOKEN = $taskPreviousToken
    $taskResponse = $null; $taskRegistration = $null; $taskHeaders = $null
}
