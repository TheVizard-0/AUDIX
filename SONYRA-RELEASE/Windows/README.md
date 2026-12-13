# SONYRA — Windows 10/11 Release Deliverables

**Build Status in This Sandbox:** Not compiled (Windows MSVC toolchain, Windows SDK, NSIS, and Rust are not installed in this Linux container). No fabricated `.exe` or `.msix` files are included.

## Target Outputs (Populated on Windows Host / CI)
- `SONYRA.exe` — Standalone native x64 Windows executable (uses WASAPI audio + `libmpv-2.dll` video)
- `SONYRA-Setup.exe` — NSIS native Windows installer (Start Menu shortcut, optional Desktop shortcut, optional audio/video file associations, clean Uninstaller)
- `SONYRA.msix` — Modern Windows MSIX package (when Windows SDK `makeappx.exe` is available)
- `SHA256SUMS.txt` — Verified SHA-256 digests of all generated installers and binaries

## How to Generate
Run in PowerShell on Windows 10/11 with Visual Studio Build Tools (MSVC), Rust (`x86_64-pc-windows-msvc`), NSIS, and `libmpv-2.dll`:
```powershell
$env:SONYRA_LIBMPV_DLL = "C:\deps\libmpv\libmpv-2.dll"
.\SONYRA-RELEASE\Source\scripts\build-windows.ps1
```
Or trigger the `build-windows` job in `SONYRA-RELEASE/Source/.github/workflows/release.yml`. See `SONYRA-RELEASE/Documentation/BUILD-GUIDE.md`.
