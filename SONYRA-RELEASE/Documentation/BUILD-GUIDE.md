# SONYRA — Native Build Guide

**Application:** SONYRA (*Feel Every Beat.*)  
**Category:** Premium Offline Music & Professional Video Player  
**Architecture:** Rust Workspace + Slint UI + Native Platform Media Bridges  
**Bundle / Package Identifier:** `com.sonyra.player`

---

## 1. Repository Layout

```text
SONYRA-RELEASE/
├── Android/                  # Compiled SONYRA.apk, SONYRA-release.apk, SONYRA-release.aab
├── iOS/                      # Compiled SONYRA.xcarchive, signed SONYRA.ipa
├── Windows/                  # Compiled SONYRA.exe, SONYRA-Setup.exe, SONYRA.msix
├── macOS/                    # Compiled SONYRA.app, SONYRA.dmg, SONYRA.pkg
├── Documentation/
│   ├── BUILD-GUIDE.md
│   ├── INSTALLATION-GUIDE.md
│   ├── PLATFORM-COMPATIBILITY.md
│   └── RELEASE-REPORT.md
└── Source/
    ├── Cargo.toml            # Rust workspace root
    ├── crates/
    │   ├── sonyra-core/      # Domain models, 10/15/31-band ISO EQ presets, LRC/SRT/VTT, 14 themes
    │   ├── sonyra-dsp/       # 64-bit biquad EQ, bass/treble, virtualizer, limiter, 2048-pt FFT
    │   ├── sonyra-storage/   # SQLite WAL offline library + non-destructive legacy migration
    │   ├── sonyra-media/     # Lofty scanner, Symphonia+CPAL audio engine, VideoBackend traits
    │   └── sonyra-app/       # Slint UI (app.slint, theme.slint, floating_player.slint) + entrypoints
    ├── platforms/
    │   ├── android/          # Gradle Kotlin DSL, offline AndroidManifest.xml, Media3VideoBridge.kt
    │   ├── ios/              # XcodeGen project.yml, Info.plist, ExportOptions.plist, AVFoundationVideoBridge.swift
    │   ├── windows/          # NSIS sonyra-installer.nsi, MSIX AppxManifest.xml
    │   └── macos/            # Info.plist, Hardened Runtime SONYRA.entitlements, AVFoundationMacBridge.swift
    ├── scripts/
    │   ├── build-android.sh
    │   ├── build-ios.sh
    │   ├── build-windows.ps1
    │   └── build-macos.sh
    └── .github/workflows/
        └── release.yml       # Automated 4-platform CI workflow
```

---

## 2. Common Rust Prerequisites (All Platforms)

Install Rust via `rustup` (Rust 1.85+ stable, required for `edition2024` dependency manifests):
```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Verify the core DSP, preset math, subtitle/lyrics parsers, and SQLite layer on any host:
```bash
cd SONYRA-RELEASE/Source
cargo test --workspace --exclude sonyra-app
```

---

## 3. Android Build (`SONYRA.apk`, `SONYRA-release.apk`, `SONYRA-release.aab`)

### Prerequisites
- Linux, macOS, or Windows host
- JDK 17 (Temurin or equivalent)
- Android SDK (`platforms;android-35`, `build-tools;35.0.0`)
- Android NDK r26+ (`ndk;26.3.11579264`)
- `cargo-ndk`: `cargo install cargo-ndk --locked`
- Rust targets:
  ```bash
  rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
  ```

### Release Signing Environment Variables
Generate a release keystore (one time):
```bash
keytool -genkeypair -v -keystore sonyra-release.jks -alias sonyra \
  -keyalg RSA -keysize 4096 -validity 10000
```

Export signing credentials before building:
```bash
export ANDROID_SDK_ROOT="$HOME/Android/Sdk"
export ANDROID_NDK_HOME="$ANDROID_SDK_ROOT/ndk/26.3.11579264"
export SONYRA_KEYSTORE_PATH="/secure/path/sonyra-release.jks"
export SONYRA_KEYSTORE_PASSWORD="..."
export SONYRA_KEY_ALIAS="sonyra"
export SONYRA_KEY_PASSWORD="..."
```

### Run Build
```bash
bash SONYRA-RELEASE/Source/scripts/build-android.sh
```
Verified artifacts are placed in `SONYRA-RELEASE/Android/` along with `SHA256SUMS.txt`.

---

## 4. iOS Build (`SONYRA.xcarchive`, `SONYRA.ipa`)

> **Important:** iOS binaries and installable `.ipa` files require **macOS**, **Xcode 15+**, and an active **Apple Developer Program** signing identity and provisioning profile. Never distribute an unsigned archive as an installable IPA.

### Prerequisites
- macOS 14+ with Xcode 15+ and iOS 17/18 SDK
- XcodeGen: `brew install xcodegen`
- Rust target: `rustup target add aarch64-apple-ios`
- Apple Distribution Certificate installed in macOS Keychain + matching provisioning profile for `com.sonyra.player`

### Run Build
1. Update `platforms/ios/ExportOptions.plist` with your `teamID` and provisioning profile name.
2. Export your Apple Team ID and run:
   ```bash
   export SONYRA_APPLE_TEAM_ID="YOUR_TEAM_ID"
   bash SONYRA-RELEASE/Source/scripts/build-ios.sh
   ```
   - Without `SONYRA_APPLE_TEAM_ID`, the script builds an unsigned `SONYRA.xcarchive` for compilation verification and explicitly skips IPA export.
   - With valid signing credentials, it exports and `codesign`-verifies `SONYRA-RELEASE/iOS/SONYRA.ipa`.

---

## 5. Windows 10/11 Build (`SONYRA.exe`, `SONYRA-Setup.exe`, `SONYRA.msix`)

### Prerequisites
- Windows 10 or Windows 11 (x64)
- Visual Studio 2022 Build Tools with "Desktop development with C++" (MSVC + Windows 10/11 SDK)
- Rust target: `rustup target add x86_64-pc-windows-msvc`
- NSIS 3.x (`choco install nsis` or `winget install NSIS.NSIS`)
- Prebuilt `libmpv-2.dll` (x64 Windows release from libmpv-winbuild)
- Optional: Windows Code Signing Certificate (`.pfx`) for Authenticode via `signtool.exe`

### Run Build (PowerShell)
```powershell
$env:SONYRA_LIBMPV_DLL = "C:\deps\libmpv\libmpv-2.dll"
# Optional Authenticode signing:
# $env:SONYRA_WIN_PFX_PATH = "C:\certs\sonyra-win.pfx"
# $env:SONYRA_WIN_PFX_PASSWORD = "..."

.\SONYRA-RELEASE\Source\scripts\build-windows.ps1
```
Outputs are copied into `SONYRA-RELEASE/Windows/` with `SHA256SUMS.txt`.

---

## 6. macOS Build (`SONYRA.app`, `SONYRA.dmg`, `SONYRA.pkg`)

### Prerequisites
- macOS 13+ with Xcode Command Line Tools (`xcode-select --install`)
- Rust Universal targets:
  ```bash
  rustup target add aarch64-apple-darwin x86_64-apple-darwin
  ```
- Optional Apple Developer ID Application certificate + App Store Connect notarization keychain profile:
  ```bash
  xcrun notarytool store-credentials "sonyra-notary" \
    --apple-id "you@domain.com" --team-id "YOUR_TEAM_ID" --password "app-specific-password"
  ```

### Run Build
```bash
export SONYRA_MACOS_SIGN_IDENTITY="Developer ID Application: Your Name (TEAMID)"
export SONYRA_NOTARY_KEYCHAIN_PROFILE="sonyra-notary"
bash SONYRA-RELEASE/Source/scripts/build-macos.sh
```
This compiles both Apple Silicon (`arm64`) and Intel (`x86_64`) binaries, merges them with `lipo`, signs `SONYRA.app` with Hardened Runtime and offline-only entitlements, notarizes and staples `SONYRA.dmg`, and builds optional `SONYRA.pkg`.

---

## 7. Automated 4-Platform CI (GitHub Actions)

`SONYRA-RELEASE/Source/.github/workflows/release.yml` automatically builds all four platforms on GitHub-hosted `ubuntu-latest`, `macos-14`, and `windows-latest` runners on every `v*` tag push or manual `workflow_dispatch`.

Configure these optional repository secrets to enable release signing in CI:
- **Android:** `SONYRA_ANDROID_KEYSTORE_BASE64`, `SONYRA_ANDROID_KEYSTORE_PASSWORD`, `SONYRA_ANDROID_KEY_ALIAS`, `SONYRA_ANDROID_KEY_PASSWORD`
- **iOS:** `SONYRA_APPLE_TEAM_ID` (plus certificate/profile keychain import step)
- **Windows:** `SONYRA_WIN_PFX_PATH`, `SONYRA_WIN_PFX_PASSWORD`, and repository variable `SONYRA_LIBMPV_DLL`
- **macOS:** `SONYRA_MACOS_SIGN_IDENTITY`, `SONYRA_MACOS_INSTALLER_IDENTITY`, `SONYRA_NOTARY_KEYCHAIN_PROFILE`
