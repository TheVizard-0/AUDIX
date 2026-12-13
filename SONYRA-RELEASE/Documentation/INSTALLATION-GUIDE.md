# SONYRA — Installation & Offline Operation Guide

**Application:** SONYRA (*Feel Every Beat.*)  
**Privacy Guarantee:** 100% offline. No accounts, no streaming, no telemetry, no advertisements, and zero network permissions.

---

## 1. Android (Android 8.0 / API 26+)

### Installing `SONYRA-release.apk` (Direct / Offline)
1. Transfer the verified `SONYRA-release.apk` (or debug `SONYRA.apk`) to your Android device and verify its hash against `SONYRA-RELEASE/Android/SHA256SUMS.txt`.
2. Open the APK from your device's Files app and approve **Install unknown apps** if prompted.
3. Launch **SONYRA** from the app drawer.
4. When prompted on first launch, grant **Music and audio** (`READ_MEDIA_AUDIO`) and **Photos and videos** (`READ_MEDIA_VIDEO`) permissions (or Storage permission on Android 8–12).
5. Grant **Notifications** permission on Android 13+ so the background playback lock-screen media controller appears while the screen is off.

### Installing via Google Play (`SONYRA-release.aab`)
Upload the signed `SONYRA-release.aab` to Google Play Console (Internal Testing, Closed Testing, or Production track).

### Uninstalling
Long-press the **SONYRA** icon -> **App info** -> **Uninstall**. All local app database files are removed cleanly without touching your music or video files on device storage.

---

## 2. iOS (iOS 16.0+)

### Installing Signed `SONYRA.ipa`
- **TestFlight / App Store:** Upload `SONYRA.xcarchive` via Xcode Organizer or Transporter and install via TestFlight or the App Store.
- **Ad-Hoc / Development:** Connect a provisioned iPhone/iPad to macOS, open **Xcode -> Window -> Devices and Simulators**, and drag the signed `SONYRA.ipa` onto the device.

### Importing Local Media Offline
1. Open the iOS **Files** app -> **On My iPhone -> SONYRA** (enabled via `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace`) and copy your local music (`.mp3`, `.flac`, `.wav`, `.m4a`, `.ogg`, `.opus`) and video (`.mp4`, `.mov`, `.mkv`) files, or
2. Inside SONYRA, tap **Scan Local Folders** to pick folders directly from On My iPhone or external USB-C drives.

### Background Audio & PiP
Background audio (`UIBackgroundModes: audio`) and Picture-in-Picture (`AVPictureInPictureController`) work completely offline—even in Airplane Mode.

### Uninstalling
Touch and hold the **SONYRA** app icon -> **Remove App** -> **Delete App**.

---

## 3. Windows 10 & Windows 11 (x64)

### Option A: Native NSIS Installer (`SONYRA-Setup.exe`) — Recommended
1. Verify `SONYRA-Setup.exe` against `SHA256SUMS.txt`.
2. Double-click `SONYRA-Setup.exe`.
3. Choose installation directory (default: `C:\Program Files\SONYRA`).
4. Select optional components:
   - **Start Menu Shortcut** (enabled by default)
   - **Desktop Shortcut** (optional checkbox)
   - **Audio & Video File Associations** (optional checkbox for `.mp3`, `.flac`, `.wav`, `.mp4`, `.mkv`)
5. Click **Install** and launch **SONYRA**.

### Option B: MSIX Package (`SONYRA.msix`)
Double-click `SONYRA.msix` and click **Install** via Windows App Installer (requires trusted code-signing certificate).

### Option C: Portable Standalone (`SONYRA.exe`)
Place `SONYRA.exe` and `libmpv-2.dll` in the same folder and launch `SONYRA.exe`.

### Uninstalling
Open **Windows Settings -> Apps -> Installed apps -> SONYRA -> Uninstall** (or run `Uninstall.exe` in the installation folder). Your personal media libraries on disk are never deleted.

---

## 4. macOS (macOS 13 Ventura+ — Apple Silicon & Intel Universal)

### Option A: Disk Image (`SONYRA.dmg`) — Recommended
1. Verify `SONYRA.dmg` against `SHA256SUMS.txt`.
2. Double-click `SONYRA.dmg` to mount the volume.
3. Drag **SONYRA.app** onto the **Applications** folder alias.
4. Eject the mounted disk image and launch **SONYRA** from Applications or Spotlight.
5. On first folder scan, approve macOS file access for the local Music/Movies folders you select.

### Option B: Package Installer (`SONYRA.pkg`)
Double-click `SONYRA.pkg` and follow the macOS Installer wizard to install into `/Applications/SONYRA.app`.

### Uninstalling
Quit SONYRA, drag `/Applications/SONYRA.app` to the Trash, and optionally remove `~/Library/Application Support/SONYRA/` to clear local database and EQ presets.

---

## 5. Exporting & Importing Equalizer Presets (`.sonyra.json`)

- **Export:** In **Equalizer Studio**, select any custom preset and click **Export `.sonyra.json`**. Save the file locally to back up or transfer between your Android, iOS, Windows, and macOS installations.
- **Import:** Click **Import Preset** and select any `.sonyra.json` file. Legacy preset JSON files are automatically normalized and migrated without losing band gain values.
