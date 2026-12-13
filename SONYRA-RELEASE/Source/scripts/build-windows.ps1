# ==============================================================================
# SONYRA — Native Windows 10/11 Build & Packaging Script
# Outputs (into SONYRA-RELEASE/Windows/):
#   - SONYRA.exe        (Standalone native executable)
#   - SONYRA-Setup.exe  (NSIS installer with Start Menu, Desktop shortcut, Uninstaller)
#   - SONYRA.msix       (Windows MSIX package when Windows SDK makeappx.exe is available)
# ==============================================================================
[CmdletBinding()]
param(
    [string]$LibMpvDllPath = $env:SONYRA_LIBMPV_DLL,
    [string]$CodeSignPfx = $env:SONYRA_WIN_PFX_PATH,
    [string]$CodeSignPassword = $env:SONYRA_WIN_PFX_PASSWORD
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SourceDir = (Resolve-Path (Join-Path $ScriptDir "..")).Path
$ReleaseRoot = (Resolve-Path (Join-Path $SourceDir "..")).Path
$WinPlatformDir = Join-Path $SourceDir "platforms\windows"
$OutDir = Join-Path $ReleaseRoot "Windows"
$StageDir = Join-Path $SourceDir "target\windows-stage"

function Assert-Tool($Name) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Required tool '$Name' was not found in PATH."
    }
}

Write-Host "==> [SONYRA Windows] Checking Rust MSVC toolchain prerequisites..."
Assert-Tool "rustup"
Assert-Tool "cargo"

rustup target add x86_64-pc-windows-msvc

Write-Host "==> [SONYRA Windows] Running Rust workspace unit tests..."
Push-Location $SourceDir
try {
    cargo test --workspace
    Write-Host "==> [SONYRA Windows] Compiling SONYRA native Windows binary (MSVC)..."
    cargo build --release --target x86_64-pc-windows-msvc -p sonyra-app --bin sonyra --features windows-libmpv
} finally {
    Pop-Location
}

$BuiltExe = Join-Path $SourceDir "target\x86_64-pc-windows-msvc\release\sonyra.exe"
if (-not (Test-Path $BuiltExe)) {
    throw "Expected compiled binary not found at $BuiltExe"
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null

Copy-Item $BuiltExe (Join-Path $OutDir "SONYRA.exe") -Force
Copy-Item $BuiltExe (Join-Path $StageDir "SONYRA.exe") -Force

if ($LibMpvDllPath -and (Test-Path $LibMpvDllPath)) {
    Copy-Item $LibMpvDllPath (Join-Path $StageDir "libmpv-2.dll") -Force
    Copy-Item $LibMpvDllPath (Join-Path $OutDir "libmpv-2.dll") -Force
    Write-Host "    Staged libmpv-2.dll from $LibMpvDllPath"
} else {
    Write-Warning "SONYRA_LIBMPV_DLL not set or file missing. libmpv-2.dll must be placed beside SONYRA.exe for hardware-accelerated video playback."
}

$WinKitBins = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64" -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending
if ($WinKitBins) {
    $env:PATH = "$($WinKitBins[0].FullName);$env:PATH"
}

$SignTool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if ($CodeSignPfx -and (Test-Path $CodeSignPfx) -and $SignTool) {
    Write-Host "==> [SONYRA Windows] Authenticode-signing SONYRA.exe..."
    & $SignTool.Source sign /fd SHA256 /f $CodeSignPfx /p $CodeSignPassword /tr http://timestamp.digicert.com /td SHA256 (Join-Path $StageDir "SONYRA.exe")
    Copy-Item (Join-Path $StageDir "SONYRA.exe") (Join-Path $OutDir "SONYRA.exe") -Force
}

$MakeNsis = Get-Command makensis -ErrorAction SilentlyContinue
if ($MakeNsis) {
    Write-Host "==> [SONYRA Windows] Building NSIS installer (SONYRA-Setup.exe)..."
    $NsisScript = Join-Path $WinPlatformDir "sonyra-installer.nsi"
    & $MakeNsis.Source "/DSTAGE_DIR=$StageDir" "/DOUT_DIR=$OutDir" $NsisScript
    $SetupExe = Join-Path $OutDir "SONYRA-Setup.exe"
    if ($CodeSignPfx -and (Test-Path $CodeSignPfx) -and $SignTool -and (Test-Path $SetupExe)) {
        & $SignTool.Source sign /fd SHA256 /f $CodeSignPfx /p $CodeSignPassword /tr http://timestamp.digicert.com /td SHA256 $SetupExe
    }
} else {
    Write-Warning "makensis not found in PATH; skipping SONYRA-Setup.exe installer packaging."
}

$MakeAppx = Get-Command makeappx.exe -ErrorAction SilentlyContinue
if ($MakeAppx) {
    Write-Host "==> [SONYRA Windows] Packaging SONYRA.msix..."
    $MsixStage = Join-Path $SourceDir "target\msix-stage"
    if (Test-Path $MsixStage) { Remove-Item -Recurse -Force $MsixStage }
    New-Item -ItemType Directory -Force -Path (Join-Path $MsixStage "Assets") | Out-Null
    Copy-Item (Join-Path $WinPlatformDir "AppxManifest.xml") (Join-Path $MsixStage "AppxManifest.xml") -Force
    Copy-Item (Join-Path $WinPlatformDir "Assets\*.png") (Join-Path $MsixStage "Assets") -Force
    Copy-Item (Join-Path $StageDir "SONYRA.exe") (Join-Path $MsixStage "SONYRA.exe") -Force
    if (Test-Path (Join-Path $StageDir "libmpv-2.dll")) {
        Copy-Item (Join-Path $StageDir "libmpv-2.dll") (Join-Path $MsixStage "libmpv-2.dll") -Force
    }
    $MsixOut = Join-Path $OutDir "SONYRA.msix"
    & $MakeAppx.Source pack /o /d $MsixStage /p $MsixOut
    if ($CodeSignPfx -and (Test-Path $CodeSignPfx) -and $SignTool -and (Test-Path $MsixOut)) {
        & $SignTool.Source sign /fd SHA256 /f $CodeSignPfx /p $CodeSignPassword /tr http://timestamp.digicert.com /td SHA256 $MsixOut
    }
} else {
    Write-Warning "Windows SDK makeappx.exe not found; skipping SONYRA.msix packaging."
}

Write-Host "==> [SONYRA Windows] Writing SHA-256 checksums..."
$Artifacts = Get-ChildItem -Path $OutDir -File | Where-Object { $_.Extension -in @(".exe", ".msix") }
$Checksums = $Artifacts | ForEach-Object {
    $Hash = (Get-FileHash -Algorithm SHA256 $_.FullName).Hash.ToLower()
    "$Hash  $($_.Name)"
}
Set-Content -Path (Join-Path $OutDir "SHA256SUMS.txt") -Value $Checksums

Write-Host "==> [SONYRA Windows] Build complete."
