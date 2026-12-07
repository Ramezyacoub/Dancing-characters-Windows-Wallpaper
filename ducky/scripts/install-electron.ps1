# Resumable Electron runtime installer for Ducky (safe on slow/intermittent connections)
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$electronDir = Join-Path $root "node_modules\electron"
$distDir = Join-Path $electronDir "dist"
$pathTxt = Join-Path $electronDir "path.txt"

if (Test-Path (Join-Path $distDir "electron.exe")) {
  Write-Host "Electron runtime is already installed."
  exit 0
}

$pkg = Get-Content (Join-Path $electronDir "package.json") | ConvertFrom-Json
$ver = $pkg.version
$arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "ia32" }
$zipName = "electron-v$ver-win32-$arch.zip"
$url = "https://github.com/electron/electron/releases/download/v$ver/$zipName"
$cacheDir = Join-Path $env:LOCALAPPDATA "electron\Cache"
New-Item -ItemType Directory -Force -Path $cacheDir | Out-Null
$zipPath = Join-Path $cacheDir $zipName

Write-Host "Downloading $zipName (resumable)..."
& curl.exe -L -C - --retry 15 --retry-delay 3 -o $zipPath $url
if ($LASTEXITCODE -ne 0) {
  throw "Download failed (exit $LASTEXITCODE). Re-run this script to resume from where it left off."
}

Write-Host "Extracting Electron runtime to $distDir..."
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
Expand-Archive -Path $zipPath -DestinationPath $distDir -Force
Set-Content -Path $pathTxt -Value "electron.exe" -NoNewline

Write-Host "Electron v$ver is ready! Run 'npm start' or 'npm run package'."
