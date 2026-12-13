# SONYRA — iOS Release Deliverables

**Build Status in This Sandbox:** Not compiled (iOS compilation and distribution require macOS, Xcode, the iOS SDK, and valid Apple signing credentials). No fabricated `.ipa` or `.xcarchive` artifacts are included.

## Target Outputs (Populated on macOS Host / CI)
- `SONYRA.xcarchive` — Release Xcode archive (`com.sonyra.player`, arm64)
- `SONYRA.ipa` — Signed installable iOS App Store / Ad-Hoc / TestFlight IPA (exported **only** when valid Apple signing credentials are provided)
- `SHA256SUMS.txt` — Verified SHA-256 digest of the signed IPA

## How to Generate
Run on macOS (Apple Silicon or Intel) with Xcode 15+, XcodeGen, Rust (`aarch64-apple-ios`), and an Apple Developer signing identity:
```bash
export SONYRA_APPLE_TEAM_ID="YOUR_TEAM_ID"
bash SONYRA-RELEASE/Source/scripts/build-ios.sh
```
Or trigger the `build-ios` job in `SONYRA-RELEASE/Source/.github/workflows/release.yml`. See `SONYRA-RELEASE/Documentation/BUILD-GUIDE.md` for provisioning profile details.
