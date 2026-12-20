<#
.SYNOPSIS
  Adds the licensed OTSV scoreboard font to a downloaded IPA (it is not in the public repo).

.DESCRIPTION
  Copies public\fonts\otsv-board.otf into Payload\<App>.app\ of the IPA. The engine loads it from
  the app bundle at run time (OtsvBoard.swift); without it the board uses Avenir Next Bold.
  Sideloadly signs the whole bundle afterwards, so adding a file to the unsigned IPA is fine.
  Keep this file ASCII-only (Windows PowerShell 5.1 reads it as ANSI).

.EXAMPLE
  .\scripts\add-board-font.ps1 dist\SuperLive-release-unsigned.ipa
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [string]$Ipa = 'dist\SuperLive-release-unsigned.ipa'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$font = Join-Path $repoRoot 'public\fonts\otsv-board.otf'
if (-not [System.IO.Path]::IsPathRooted($Ipa)) { $Ipa = Join-Path $repoRoot $Ipa }

if (-not (Test-Path $font)) {
  Write-Host "No board font at $($font), so the OTSV scoreboard will use Avenir Next." -ForegroundColor Yellow
  return
}
if (-not (Test-Path $Ipa)) { throw "IPA not found: $Ipa" }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($Ipa, [System.IO.Compression.ZipArchiveMode]::Update)
try {
  $app = $zip.Entries | ForEach-Object { $_.FullName } |
    Where-Object { $_ -match '^Payload/[^/]+\.app/' } |
    ForEach-Object { ($_ -split '/')[0..1] -join '/' } | Select-Object -First 1
  if (-not $app) { throw 'No Payload/<App>.app folder in the IPA.' }
  $name = "$app/otsv-board.otf"
  $old = $zip.GetEntry($name)
  if ($old) { $old.Delete() }
  $null = [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $font, $name)
  Write-Host "Board font added: $name" -ForegroundColor Green
} finally {
  $zip.Dispose()
}
