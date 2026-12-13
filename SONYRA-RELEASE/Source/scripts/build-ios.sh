#!/usr/bin/env bash
# ==============================================================================
# SONYRA — Native iOS Build, Archive & Signed IPA Script (macOS + Xcode Required)
# Outputs (into SONYRA-RELEASE/iOS/):
#   - SONYRA.xcarchive
#   - SONYRA.ipa  (ONLY produced when valid Apple signing credentials exist)
# ==============================================================================
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "ERROR: Building SONYRA for iOS requires macOS with Xcode installed." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RELEASE_ROOT="$(cd "${SOURCE_DIR}/.." && pwd)"
IOS_PROJECT="${SOURCE_DIR}/platforms/ios"
OUT_DIR="${RELEASE_ROOT}/iOS"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: Required tool '$1' is not installed or not in PATH." >&2
    exit 1
  fi
}

echo "==> [SONYRA iOS] Checking macOS & Xcode prerequisites..."
require_cmd rustup
require_cmd cargo
require_cmd xcodebuild
require_cmd xcodegen

echo "==> [SONYRA iOS] Ensuring Rust aarch64-apple-ios target is installed..."
rustup target add aarch64-apple-ios

echo "==> [SONYRA iOS] Running Rust workspace unit tests..."
(cd "${SOURCE_DIR}" && cargo test --workspace --exclude sonyra-app)

echo "==> [SONYRA iOS] Compiling static Rust + Slint library (aarch64-apple-ios)..."
(
  cd "${SOURCE_DIR}"
  IPHONEOS_DEPLOYMENT_TARGET=16.0 \
  cargo build --release --target aarch64-apple-ios -p sonyra-app --lib --features ios-native
)

LIB_OUT="${IOS_PROJECT}/Libs/aarch64-apple-ios"
mkdir -p "${LIB_OUT}"
cp "${SOURCE_DIR}/target/aarch64-apple-ios/release/libsonyra_app.a" "${LIB_OUT}/libsonyra_app.a"

echo "==> [SONYRA iOS] Generating Xcode project via XcodeGen..."
(cd "${IOS_PROJECT}" && xcodegen generate --spec project.yml)

mkdir -p "${OUT_DIR}"
ARCHIVE_PATH="${OUT_DIR}/SONYRA.xcarchive"
rm -rf "${ARCHIVE_PATH}"

TEAM_ID="${SONYRA_APPLE_TEAM_ID:-}"
SIGN_ARGS=()
if [[ -n "${TEAM_ID}" ]]; then
  SIGN_ARGS+=(DEVELOPMENT_TEAM="${TEAM_ID}" CODE_SIGN_STYLE=Manual)
else
  echo "WARNING: SONYRA_APPLE_TEAM_ID not set. Building unsigned archive for verification only." >&2
  SIGN_ARGS+=(CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO)
fi

echo "==> [SONYRA iOS] Archiving SONYRA.xcarchive..."
xcodebuild archive \
  -project "${IOS_PROJECT}/SONYRA.xcodeproj" \
  -scheme SONYRA \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath "${ARCHIVE_PATH}" \
  "${SIGN_ARGS[@]}"

if [[ -z "${TEAM_ID}" ]]; then
  echo "==> [SONYRA iOS] Unsigned archive generated at ${ARCHIVE_PATH}."
  echo "    Skipping IPA export: a signed, installable SONYRA.ipa requires Apple signing credentials"
  echo "    (SONYRA_APPLE_TEAM_ID + Distribution Certificate + Provisioning Profile)."
  exit 0
fi

EXPORT_DIR="${IOS_PROJECT}/build/export"
rm -rf "${EXPORT_DIR}"
mkdir -p "${EXPORT_DIR}"

echo "==> [SONYRA iOS] Exporting signed SONYRA.ipa..."
xcodebuild -exportArchive \
  -archivePath "${ARCHIVE_PATH}" \
  -exportPath "${EXPORT_DIR}" \
  -exportOptionsPlist "${IOS_PROJECT}/ExportOptions.plist"

if [[ -f "${EXPORT_DIR}/SONYRA.ipa" ]]; then
  cp "${EXPORT_DIR}/SONYRA.ipa" "${OUT_DIR}/SONYRA.ipa"
  echo "==> [SONYRA iOS] Verifying code signature inside archive..."
  codesign --verify --deep --strict --verbose=2 "${ARCHIVE_PATH}/Products/Applications/SONYRA.app"
  (cd "${OUT_DIR}" && shasum -a 256 SONYRA.ipa > SHA256SUMS.txt)
  echo "==> [SONYRA iOS] Signed IPA exported -> ${OUT_DIR}/SONYRA.ipa"
else
  echo "ERROR: xcodebuild -exportArchive did not produce SONYRA.ipa." >&2
  exit 1
fi
