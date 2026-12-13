# SONYRA — macOS Release Deliverables

**Build Status in This Sandbox:** Not compiled (macOS compilation, Universal `lipo` bundling, code signing, notarization, and DMG creation require macOS + Xcode Command Line Tools). No fabricated `.dmg`, `.app`, or `.pkg` files are included.

## Target Outputs (Populated on macOS Host / CI)
- `SONYRA.app` — Universal (`arm64` Apple Silicon + `x86_64` Intel) native macOS application bundle with Hardened Runtime and offline-only sandbox entitlements
- `SONYRA.dmg` — Compressed UDZO disk image with `/Applications` drag-install symlink
- `SONYRA.pkg` — Optional macOS installer package
- `SHA256SUMS.txt` — Verified SHA-256 digests of generated packages

## How to Generate
Run on macOS 13+ with Xcode Command Line Tools and Rust (`aarch64-apple-darwin`, `x86_64-apple-darwin`):
```bash
export SONYRA_MACOS_SIGN_IDENTITY="Developer ID Application: Your Name (TEAMID)"
export SONYRA_NOTARY_KEYCHAIN_PROFILE="sonyra-notary"
bash SONYRA-RELEASE/Source/scripts/build-macos.sh
```
Or trigger the `build-macos` job in `SONYRA-RELEASE/Source/.github/workflows/release.yml`. See `SONYRA-RELEASE/Documentation/BUILD-GUIDE.md`.
