#!/usr/bin/env bash
# ==============================================================================
# SONYRA — Android Offline WebView Build & Packaging Script
# Outputs (into SONYRA-RELEASE/Android/):
#   - SONYRA.apk          (Debug APK for direct device & emulator verification)
#   - SONYRA-release.apk  (Release APK, signed when keystore env vars are set)
#   - SONYRA-release.aab  (Google Play Android App Bundle)
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RELEASE_ROOT="$(cd "${SOURCE_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${RELEASE_ROOT}/.." && pwd)"
ANDROID_PROJECT="${SOURCE_DIR}/platforms/android"
WEB_ASSETS_DIR="${ANDROID_PROJECT}/app/src/main/assets/web"
JNILIBS_DIR="${ANDROID_PROJECT}/app/src/main/jniLibs"
OUT_DIR="${RELEASE_ROOT}/Android"

echo "==> [SONYRA Android] Checking toolchain prerequisites..."

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: Required tool '$1' is not installed or not in PATH." >&2
    exit 1
  fi
}

require_cmd node
require_cmd npm
require_cmd java
require_cmd javac

SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "${SDK_DIR}" || ! -d "${SDK_DIR}" ]]; then
  echo "ERROR: ANDROID_HOME / ANDROID_SDK_ROOT is not set or directory does not exist (${SDK_DIR:-<unset>})." >&2
  exit 1
fi
export ANDROID_HOME="${SDK_DIR}"
export ANDROID_SDK_ROOT="${SDK_DIR}"

GRADLE_CMD="gradle"
if [[ -x "${ANDROID_PROJECT}/gradlew" ]]; then
  GRADLE_CMD="${ANDROID_PROJECT}/gradlew"
else
  require_cmd gradle
fi

echo "==> [SONYRA Android] Environment summary:"
echo "    REPO_ROOT=${REPO_ROOT}"
echo "    ANDROID_HOME=${ANDROID_HOME}"
echo "    JAVA_HOME=${JAVA_HOME:-<default>}"
echo "    NODE_VERSION=$(node -v)"
echo "    SONYRA_GITHUB_REPO=${SONYRA_GITHUB_REPO:-${GITHUB_REPOSITORY:-<unset>}}"

echo "==> [SONYRA Android] Building offline React + Vite Android WebView bundle..."
(
  cd "${REPO_ROOT}"
  if [[ ! -d "${REPO_ROOT}/node_modules" ]]; then
    npm ci
  fi
  VITE_TARGET=android npm run build
)

echo "==> [SONYRA Android] Auditing bundled offline web assets (${WEB_ASSETS_DIR})..."
if [[ ! -f "${WEB_ASSETS_DIR}/index.html" ]]; then
  echo "ERROR: Missing ${WEB_ASSETS_DIR}/index.html after VITE_TARGET=android build." >&2
  exit 1
fi

WOFF2_COUNT="$(find "${WEB_ASSETS_DIR}" -type f -name '*.woff2' | wc -l | tr -d ' ')"
if [[ "${WOFF2_COUNT}" -lt 3 ]]; then
  echo "ERROR: Expected self-hosted .woff2 fonts in ${WEB_ASSETS_DIR}, found only ${WOFF2_COUNT}." >&2
  exit 1
fi
echo "    Verified ${WOFF2_COUNT} self-hosted .woff2 font files bundled locally."

for forbidden_sw in "sw.js" "registerSW.js" "manifest.webmanifest"; do
  if [[ -f "${WEB_ASSETS_DIR}/${forbidden_sw}" ]]; then
    echo "ERROR: Unexpected PWA service-worker artifact '${forbidden_sw}' found in Android assets/web/." >&2
    exit 1
  fi
done

if grep -RInE 'fonts\.googleapis\.com|fonts\.gstatic\.com|audix-sage\.vercel\.app|vercel\.app' "${WEB_ASSETS_DIR}"; then
  echo "ERROR: External CDN or Vercel URL detected in Android offline web bundle!" >&2
  exit 1
fi
echo "    Verified zero external font CDNs, zero Vercel URLs, and zero PWA service worker files."

# Ensure no stale Slint native binaries are carried over into Phase 1 WebView APKs
if [[ -d "${JNILIBS_DIR}" ]]; then
  rm -rf "${JNILIBS_DIR}"
fi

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

EXTRA_CHECKSUM_FILES=()
if [[ -f "${RELEASE_APK_SIGNED}" ]]; then
  cp "${RELEASE_APK_SIGNED}" "${OUT_DIR}/SONYRA-release.apk"
  echo "    Copied -> ${OUT_DIR}/SONYRA-release.apk"
elif [[ -f "${RELEASE_APK_UNSIGNED}" ]]; then
  cp "${RELEASE_APK_UNSIGNED}" "${OUT_DIR}/SONYRA-release.apk"
  echo "WARNING: Keystore env vars were not provided; SONYRA-release.apk is UNSIGNED." >&2

  # Produce an installable test APK from the exact Release build configuration (R8 + release bundle)
  # using Android's standard debug.keystore so release builds can be verified on real devices.
  DEBUG_KEYSTORE="${HOME}/.android/debug.keystore"
  if [[ ! -f "${DEBUG_KEYSTORE}" ]] && command -v keytool >/dev/null 2>&1; then
    mkdir -p "${HOME}/.android"
    keytool -genkeypair -v \
      -keystore "${DEBUG_KEYSTORE}" \
      -storepass android \
      -alias androiddebugkey \
      -keypass android \
      -keyalg RSA \
      -keysize 2048 \
      -validity 10000 \
      -dname "CN=Android Debug,O=Android,C=US"
  fi
  if [[ -f "${DEBUG_KEYSTORE}" ]] && command -v zipalign >/dev/null 2>&1 && command -v apksigner >/dev/null 2>&1; then
    ALIGNED_RELEASE_APK="${OUT_DIR}/SONYRA-release-aligned.apk"
    TEST_RELEASE_APK="${OUT_DIR}/SONYRA-release-debugsigned.apk"
    rm -f "${ALIGNED_RELEASE_APK}" "${TEST_RELEASE_APK}"
    zipalign -f -p 4 "${RELEASE_APK_UNSIGNED}" "${ALIGNED_RELEASE_APK}"
    apksigner sign \
      --ks "${DEBUG_KEYSTORE}" \
      --ks-pass pass:android \
      --key-pass pass:android \
      --ks-key-alias androiddebugkey \
      --out "${TEST_RELEASE_APK}" \
      "${ALIGNED_RELEASE_APK}"
    rm -f "${ALIGNED_RELEASE_APK}"
    apksigner verify --verbose "${TEST_RELEASE_APK}"
    EXTRA_CHECKSUM_FILES+=("SONYRA-release-debugsigned.apk")
    echo "    Signed release test APK -> ${TEST_RELEASE_APK}"
  else
    echo "ERROR: Could not produce SONYRA-release-debugsigned.apk (missing debug.keystore, zipalign, or apksigner)." >&2
    exit 1
  fi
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

if command -v unzip >/dev/null 2>&1; then
  echo "==> [SONYRA Android] Verifying bundled offline web assets inside APK & AAB..."
  for apk in "${OUT_DIR}/SONYRA.apk" "${OUT_DIR}/SONYRA-release.apk"; do
    unzip -l "${apk}" | grep -q "assets/web/index.html" || { echo "ERROR: ${apk} missing assets/web/index.html" >&2; exit 1; }
    unzip -l "${apk}" | grep -q "assets/web/assets/.*\.woff2" || { echo "ERROR: ${apk} missing self-hosted .woff2 fonts" >&2; exit 1; }
  done
  unzip -l "${OUT_DIR}/SONYRA-release.aab" | grep -q "base/assets/web/index.html" || { echo "ERROR: SONYRA-release.aab missing base/assets/web/index.html" >&2; exit 1; }
  echo "    Verified assets/web/index.html and self-hosted fonts inside APK & AAB."
fi

if [[ -n "${SONYRA_KEYSTORE_PATH:-}" ]] && command -v apksigner >/dev/null 2>&1; then
  echo "==> [SONYRA Android] Verifying APK v2/v3 signature..."
  apksigner verify --verbose "${OUT_DIR}/SONYRA-release.apk"
fi

echo "==> [SONYRA Android] Generating SHA-256 checksums..."
(cd "${OUT_DIR}" && sha256sum SONYRA.apk SONYRA-release.apk SONYRA-release.aab ${EXTRA_CHECKSUM_FILES[@]+"${EXTRA_CHECKSUM_FILES[@]}"} > SHA256SUMS.txt)

echo "==> [SONYRA Android] Build complete."
