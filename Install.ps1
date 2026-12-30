# ============================================================
#  Atletron — One-time installer
#  Creates Desktop + Start Menu shortcuts that launch the app
#  as a borderless standalone window via Edge/Chrome --app mode.
#
#  Run once from PowerShell:
#     powershell -ExecutionPolicy Bypass -File .\Install.ps1
#  ...or right-click → "Run with PowerShell".
# ============================================================

$ErrorActionPreference = "Stop"

$Root = $PSScriptRoot

# The app is hosted on Vercel and updates automatically on every
# release — shortcuts open the live site, never a stale local copy.
$Url = "https://periodization-planner-rust.vercel.app/"

# Find a Chromium-based browser
$browser = $null
$candidates = @(
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Google\Chrome\Application\chrome.exe",
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
)
foreach ($c in $candidates) {
    if (Test-Path $c) { $browser = $c; break }
}
if (-not $browser) {
    try { $browser = (Get-Command msedge.exe -ErrorAction Stop).Source } catch {}
}
if (-not $browser) {
    try { $browser = (Get-Command chrome.exe -ErrorAction Stop).Source } catch {}
}
if (-not $browser) {
    Write-Host "Could not locate Microsoft Edge or Google Chrome." -ForegroundColor Red
    Write-Host "Please install one of them, then re-run this script." -ForegroundColor Yellow
    Read-Host "Press Enter to close"; exit 1
}

Write-Host "Found browser: $browser" -ForegroundColor Green

$Arguments = "--app=`"$Url`" --window-size=1400,900"

function New-Shortcut($Path, $Description) {
    $WshShell = New-Object -ComObject WScript.Shell
    $sc = $WshShell.CreateShortcut($Path)
    $sc.TargetPath = $browser
    $sc.Arguments = $Arguments
    $sc.WorkingDirectory = $Root
    $sc.IconLocation = "$browser,0"
    $sc.Description = $Description
    $sc.Save()
}

$DesktopLink   = Join-Path ([Environment]::GetFolderPath("Desktop"))   "Atletron.lnk"
$StartMenuDir  = Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs"
$StartMenuLink = Join-Path $StartMenuDir "Atletron.lnk"

# Remove shortcuts created under the previous app name.
foreach ($old in @((Join-Path ([Environment]::GetFolderPath("Desktop")) "Periodization Planner.lnk"), (Join-Path $StartMenuDir "Periodization Planner.lnk"))) {
    if (Test-Path $old) { Remove-Item $old -Force }
}

New-Shortcut $DesktopLink   "Atletron — Sport Science Tool"
New-Shortcut $StartMenuLink "Atletron — Sport Science Tool"

Write-Host ""
Write-Host "Installed successfully." -ForegroundColor Green
Write-Host "Desktop shortcut    : $DesktopLink"
Write-Host "Start Menu shortcut : $StartMenuLink"
Write-Host ""
Write-Host "Double-click the desktop icon (or search 'Atletron' in Start) to launch."
Write-Host ""
Read-Host "Press Enter to close"
