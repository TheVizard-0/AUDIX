# SONYRA — Android Release Deliverables

**Build Status in This Sandbox:** Not compiled (Android SDK, Android NDK, Gradle, Java, and Rust toolchains are not installed in this Linux container). No fabricated or placeholder `.apk` or `.aab` files are included.

## Target Outputs (Populated on Build Host / CI)
- `SONYRA.apk` — Debug build for direct ADB installation and QA verification
- `SONYRA-release.apk` — Signed release APK (v2/v3 APK Signature Scheme)
- `SONYRA-release.aab` — Signed Google Play Android App Bundle
- `SHA256SUMS.txt` — Verified SHA-256 digests of all generated packages

## How to Generate
Run on Linux, macOS, or Windows with Rust + `cargo-ndk` + Android SDK/NDK r26+ + JDK 17:
```bash
bash SONYRA-RELEASE/Source/scripts/build-android.sh
```
Or trigger the `build-android` job in `SONYRA-RELEASE/Source/.github/workflows/release.yml`. See `SONYRA-RELEASE/Documentation/BUILD-GUIDE.md` for signing keystore variables.
