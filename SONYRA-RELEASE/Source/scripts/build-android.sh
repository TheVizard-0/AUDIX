#!/usr/bin/env bash
# ==============================================================================
# SONYRA — Native Android Build & Packaging Script
# Outputs (into SONYRA-RELEASE/Android/):
#   - SONYRA.apk          (Debug APK for direct device verification)
#   - SONYRA-release.apk  (Release APK, signed when keystore env vars are set)
#   - SONYRA-release.aab  (Google Play Android App Bundle)
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RELEASE_ROOT="$(cd "${SOURCE_DIR}/.." && pwd)"
ANDROID_PROJECT="${SOURCE_DIR}/platforms/android"
JNILIBS_DIR="${ANDROID_PROJECT}/app/src/main/jniLibs"
OUT_DIR="${RELEASE_ROOT}/Android"

echo "==> [SONYRA Android] Checking toolchain prerequisites..."

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: Required tool '$1' is not installed or not in PATH." >&2
    exit 1
  fi
}

require_cmd rustup
require_cmd cargo
require_cmd java

if ! command -v cargo-ndk >/dev/null 2>&1; then
  echo "ERROR: 'cargo-ndk' is required. Install with: cargo install cargo-ndk" >&2
  exit 1
fi

if [[ -z "${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}" ]]; then
  echo "ERROR: ANDROID_SDK_ROOT (or ANDROID_HOME) is not set." >&2
  exit 1
fi

if [[ -z "${ANDROID_NDK_HOME:-}" ]]; then
  echo "ERROR: ANDROID_NDK_HOME is not set (expected NDK r26+)." >&2
  exit 1
fi

GRADLE_CMD="gradle"
if [[ -x "${ANDROID_PROJECT}/gradlew" ]]; then
  GRADLE_CMD="${ANDROID_PROJECT}/gradlew"
else
  require_cmd gradle
fi

echo "==> [SONYRA Android] Ensuring Rust Android targets are installed..."
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android

echo "==> [SONYRA Android] Running Rust workspace unit tests (DSP, storage, presets)..."
(cd "${SOURCE_DIR}" && cargo test --workspace --exclude sonyra-app)

echo "==> [SONYRA Android] Compiling native Rust + Slint libraries via cargo-ndk..."
mkdir -p "${JNILIBS_DIR}"
(
  cd "${SOURCE_DIR}"
  cargo ndk \
    -t arm64-v8a \
    -t armeabi-v7a \
    -t x86_64 \
    --platform 26 \
    -o "${JNILIBS_DIR}" \
    build --release -p sonyra-app --lib --features android-native
)

echo "==> [SONYRA Android] Building Debug APK, Release APK, and Release AAB via Gradle..."
(
  cd "${ANDROID_PROJECT}"
  "${GRADLE_CMD}" --no-daemon clean assembleDebug assembleRelease bundleRelease
)

mkdir -p "${OUT_DIR}"

DEBUG_APK="${ANDROID_PROJECT}/app/build/outputs/apk/debug/app-debug.apk"
RELEASE_APK_SIGNED="${ANDROID_PROJECT}/app/build/outputs/apk/release/app-release.apk"
RELEASE_APK_UNSIGNED="${ANDROID_PROJECT}/app/build/outputs/apk/release/app-release-unsigned.apk"
RELEASE_AAB="${ANDROID_PROJECT}/app/build/outputs/bundle/release/app-release.aab"

if [[ -f "${DEBUG_APK}" ]]; then
  cp "${DEBUG_APK}" "${OUT_DIR}/SONYRA.apk"
  echo "    Copied -> ${OUT_DIR}/SONYRA.apk"
else
  echo "ERROR: Expected debug APK not found at ${DEBUG_APK}" >&2
  exit 1
fi

if [[ -f "${RELEASE_APK_SIGNED}" ]]; then
  cp "${RELEASE_APK_SIGNED}" "${OUT_DIR}/SONYRA-release.apk"
  echo "    Copied -> ${OUT_DIR}/SONYRA-release.apk"
elif [[ -f "${RELEASE_APK_UNSIGNED}" ]]; then
  cp "${RELEASE_APK_UNSIGNED}" "${OUT_DIR}/SONYRA-release.apk"
  echo "WARNING: Keystore env vars were not provided; SONYRA-release.apk is UNSIGNED." >&2
else
  echo "ERROR: Expected release APK not found." >&2
  exit 1
fi

if [[ -f "${RELEASE_AAB}" ]]; then
  cp "${RELEASE_AAB}" "${OUT_DIR}/SONYRA-release.aab"
  echo "    Copied -> ${OUT_DIR}/SONYRA-release.aab"
else
  echo "ERROR: Expected release AAB not found at ${RELEASE_AAB}" >&2
  exit 1
fi

if [[ -n "${SONYRA_KEYSTORE_PATH:-}" ]] && command -v apksigner >/dev/null 2>&1; then
  echo "==> [SONYRA Android] Verifying APK v2/v3 signature..."
  apksigner verify --verbose "${OUT_DIR}/SONYRA-release.apk"
fi

echo "==> [SONYRA Android] Generating SHA-256 checksums..."
(cd "${OUT_DIR}" && sha256sum SONYRA.apk SONYRA-release.apk SONYRA-release.aab > SHA256SUMS.txt)

echo "==> [SONYRA Android] Build complete."
