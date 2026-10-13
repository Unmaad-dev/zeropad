param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$taskSource = Join-Path $PSScriptRoot '../docs/wiki'
$taskPages = @(Get-ChildItem -LiteralPath $taskSource -Filter '*.md' | Sort-Object @{Expression = { if ($_.BaseName -eq 'Home') { 0 } else { 1 } }}, Name)
if (!$Apply) {
    Write-Host ('Prepared {0} wiki pages from docs/wiki. Use -Apply to publish.' -f $taskPages.Count)
    exit 0
}
if (!$env:ZEROPAD_FORGE_TOKEN) { throw 'Load the repository-restricted token using scripts/use-local-release.ps1 first.' }
$taskHeaders = @{ Authorization = 'token ' + $env:ZEROPAD_FORGE_TOKEN }
$taskApi = 'https://git.checkpointzero.net/api/v1/repos/coldweather/zeropad/wiki'
$taskIndex = @()
try { $taskIndex = Invoke-RestMethod -Uri ($taskApi + '/pages?limit=100') -Headers $taskHeaders }
catch { if ([int]$_.Exception.Response.StatusCode -ne 404) { throw } }
foreach ($taskPage in $taskPages) {
    # Forgejo distinguishes literal hyphens from spaces in wiki slugs. Friendly
    # space-separated titles produce the matching Getting-started source URL.
    $taskTitle = $taskPage.BaseName.Replace('-', ' ')
    $taskEntry = $taskIndex | Where-Object { $_.title -ceq $taskTitle -or $_.title -ceq $taskPage.BaseName } | Select-Object -First 1
    $taskSlug = if ($taskEntry) { [Uri]::EscapeDataString($taskEntry.sub_url) } else { [Uri]::EscapeDataString($taskPage.BaseName) }
    $taskContent = [Convert]::ToBase64String([IO.File]::ReadAllBytes($taskPage.FullName))
    $taskExisting = $null
    try { $taskExisting = Invoke-RestMethod -Uri ($taskApi + '/page/' + $taskSlug) -Headers $taskHeaders }
    catch { if ([int]$_.Exception.Response.StatusCode -ne 404) { throw } }
    if ($taskExisting -and $taskExisting.title -ceq $taskTitle -and $taskExisting.content_base64 -eq $taskContent) {
        Write-Host ('Unchanged: ' + $taskPage.BaseName)
        continue
    }
    $taskBody = @{ title = $taskTitle; content_base64 = $taskContent; message = 'Improve ZeroPad user guide: ' + $taskPage.BaseName } | ConvertTo-Json
    $taskEndpoint = if ($taskExisting) { $taskApi + '/page/' + $taskSlug } else { $taskApi + '/new' }
    $taskMethod = if ($taskExisting) { 'Patch' } else { 'Post' }
    $null = Invoke-RestMethod -Uri $taskEndpoint -Method $taskMethod -Headers $taskHeaders -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($taskBody))
    Write-Host ('Published: ' + $taskPage.BaseName)
}
