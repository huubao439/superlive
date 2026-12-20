<#
.SYNOPSIS
  Builds the unsigned SuperLive IPA on GitHub Actions and downloads it to .\dist.

.EXAMPLE
  .\scripts\build-ios.ps1              # release (standalone)
  .\scripts\build-ios.ps1 devclient    # Debug dev client (loads JS from Metro)
  npm run build:ios -- devclient

.NOTES
  Needs the GitHub CLI: winget install --id GitHub.cli ; gh auth login
  Works in Windows PowerShell 5.1 and PowerShell 7. Keep this file ASCII-only (5.1 reads it as ANSI).
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet('release', 'devclient')]
  [string]$Variant = 'release'
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Assert-LastExit([string]$What) {
  if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)." }
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

# A shell started before gh was installed may not have it on PATH yet: try its install folder.
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  $ghDir = Join-Path $env:ProgramFiles 'GitHub CLI'
  if (Test-Path (Join-Path $ghDir 'gh.exe')) { $env:Path = "$ghDir;$env:Path" }
}
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  throw 'GitHub CLI (gh) not found. Install it with: winget install --id GitHub.cli   then run: gh auth login'
}
$null = gh auth status
Assert-LastExit 'gh auth status (run: gh auth login)'

# 1. Clean tree, then push so the runner builds exactly this commit.
$dirty = git status --porcelain
if ($dirty) {
  throw "Working tree is not clean. Commit or stash first:`n$($dirty -join "`n")"
}
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
$sha = (git rev-parse HEAD).Trim()

$upstreamRemote = git config --get "branch.$branch.remote"
if ($upstreamRemote) {
  git push
} else {
  git push -u origin $branch
}
Assert-LastExit 'git push'

# 2. Trigger the workflow.
$triggeredAt = (Get-Date).ToUniversalTime()
Write-Host "Triggering ios-build.yml (variant=$Variant) on $branch @ $($sha.Substring(0, 7))..." -ForegroundColor Cyan
gh workflow run ios-build.yml --ref $branch -f "variant=$Variant"
Assert-LastExit 'gh workflow run'

# 3. Find the run we just started (same commit, created after the trigger).
$runId = $null
for ($i = 0; ($i -lt 40) -and (-not $runId); $i++) {
  Start-Sleep -Seconds 3
  $json = gh run list --workflow ios-build.yml --branch $branch --event workflow_dispatch --limit 10 --json 'databaseId,headSha,createdAt'
  Assert-LastExit 'gh run list'
  $runs = ($json -join "`n") | ConvertFrom-Json
  $match = $runs | Where-Object {
    $_.headSha -eq $sha -and ([datetime]$_.createdAt).ToUniversalTime() -ge $triggeredAt.AddSeconds(-30)
  } | Select-Object -First 1
  if ($match) { $runId = $match.databaseId }
}
if (-not $runId) { throw 'Could not find the workflow run. Check the Actions tab on GitHub.' }

$runUrl = gh run view $runId --json url --jq '.url'
Write-Host "Run: $runUrl" -ForegroundColor Cyan

# Poll instead of `gh run watch --exit-status`, which once exited 1 while the run was still going.
$conclusion = ''
while ($true) {
  $json = gh run view $runId --json 'status,conclusion'
  if ($LASTEXITCODE -eq 0) {
    $run = ($json -join "`n") | ConvertFrom-Json
    if ($run.status -eq 'completed') { $conclusion = $run.conclusion; break }
    Write-Host "$(Get-Date -Format HH:mm) $($run.status)"
  }
  Start-Sleep -Seconds 45
}
if ($conclusion -ne 'success') { throw "iOS build ended with '$conclusion' (see $runUrl)." }

# 4. Download the IPA into .\dist
$dist = Join-Path $repoRoot 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$artifact = "SuperLive-$Variant-unsigned"
$ipa = Join-Path $dist "$artifact.ipa"
if (Test-Path $ipa) { Remove-Item $ipa -Force -Confirm:$false }

gh run download $runId -n $artifact -D $dist
Assert-LastExit 'gh run download'
if (-not (Test-Path $ipa)) { throw "Download finished but $ipa is missing." }

# 5. The licensed scoreboard font is not in the repo: add the local copy to the IPA.
& (Join-Path $PSScriptRoot 'add-board-font.ps1') $ipa

Write-Host ''
Write-Host "IPA ready: $ipa" -ForegroundColor Green
Write-Host ''
Write-Host 'Install with Sideloadly:' -ForegroundColor Yellow
Write-Host '  1. Plug the iPhone in via USB and tap "Trust This Computer" on the phone.'
Write-Host '  2. Open Sideloadly, drag the .ipa onto it, pick your iPhone, enter your Apple ID, click Start.'
Write-Host '  3. First install only: iPhone Settings > General > VPN & Device Management > trust your Apple ID.'
Write-Host '  4. iOS 16+: Settings > Privacy & Security > Developer Mode > On (the phone restarts).'
Write-Host '  5. The app expires after 7 days. Run Sideloadly again (or use its auto-refresh) to re-sign.'
if ($Variant -eq 'devclient') {
  Write-Host ''
  Write-Host 'Dev client: run "npm run start:dev-client" on this PC (same Wi-Fi), then open SuperLive' -ForegroundColor Yellow
  Write-Host 'on the iPhone and pick the server it finds (or enter http://<PC-IP>:8081).'
}
