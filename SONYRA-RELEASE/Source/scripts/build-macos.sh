#!/usr/bin/env bash
# ==============================================================================
# SONYRA — Native macOS Universal Build, Bundle, Sign, Notarize & DMG Script
# Outputs (into SONYRA-RELEASE/macOS/):
#   - SONYRA.app  (Universal Apple Silicon + Intel .app bundle)
#   - SONYRA.dmg  (Compressed UDZO disk image with /Applications symlink)
#   - SONYRA.pkg  (Optional signed installer package)
# ==============================================================================
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "ERROR: Building SONYRA for macOS requires a macOS host with Xcode Command Line Tools." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RELEASE_ROOT="$(cd "${SOURCE_DIR}/.." && pwd)"
MACOS_PLATFORM="${SOURCE_DIR}/platforms/macos"
OUT_DIR="${RELEASE_ROOT}/macOS"
APP_BUNDLE="${OUT_DIR}/SONYRA.app"
DMG_STAGE="${SOURCE_DIR}/target/macos-dmg-stage"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: Required tool '$1' is not installed or not in PATH." >&2
    exit 1
  fi
}

echo "==> [SONYRA macOS] Checking macOS toolchain prerequisites..."
require_cmd rustup
require_cmd cargo
require_cmd lipo
require_cmd hdiutil
require_cmd codesign

echo "==> [SONYRA macOS] Installing Rust Universal targets (Apple Silicon + Intel)..."
rustup target add aarch64-apple-darwin x86_64-apple-darwin

echo "==> [SONYRA macOS] Running Rust workspace unit tests..."
(cd "${SOURCE_DIR}" && cargo test --workspace)

echo "==> [SONYRA macOS] Compiling SONYRA for Apple Silicon (aarch64-apple-darwin)..."
(
  cd "${SOURCE_DIR}"
  MACOSX_DEPLOYMENT_TARGET=13.0 \
  cargo build --release --target aarch64-apple-darwin -p sonyra-app --bin sonyra --features macos-avfoundation
)

echo "==> [SONYRA macOS] Compiling SONYRA for Intel (x86_64-apple-darwin)..."
(
  cd "${SOURCE_DIR}"
  MACOSX_DEPLOYMENT_TARGET=13.0 \
  cargo build --release --target x86_64-apple-darwin -p sonyra-app --bin sonyra --features macos-avfoundation
)

echo "==> [SONYRA macOS] Assembling Universal SONYRA.app bundle..."
mkdir -p "${OUT_DIR}"
rm -rf "${APP_BUNDLE}"
mkdir -p "${APP_BUNDLE}/Contents/MacOS" "${APP_BUNDLE}/Contents/Resources"

lipo -create \
  "${SOURCE_DIR}/target/aarch64-apple-darwin/release/sonyra" \
  "${SOURCE_DIR}/target/x86_64-apple-darwin/release/sonyra" \
  -output "${APP_BUNDLE}/Contents/MacOS/SONYRA"
chmod +x "${APP_BUNDLE}/Contents/MacOS/SONYRA"

cp "${MACOS_PLATFORM}/Info.plist" "${APP_BUNDLE}/Contents/Info.plist"
cp "${SOURCE_DIR}/assets/icons/sonyra-icon.svg" "${APP_BUNDLE}/Contents/Resources/sonyra-icon.svg"

if [[ -f "${MACOS_PLATFORM}/AppIcon-1024.png" ]] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  ICONSET_DIR="${SOURCE_DIR}/target/AppIcon.iconset"
  rm -rf "${ICONSET_DIR}"
  mkdir -p "${ICONSET_DIR}"
  for sz in 16 32 128 256 512; do
    sips -z "${sz}" "${sz}" "${MACOS_PLATFORM}/AppIcon-1024.png" --out "${ICONSET_DIR}/icon_${sz}x${sz}.png" >/dev/null
    sz2=$((sz * 2))
    sips -z "${sz2}" "${sz2}" "${MACOS_PLATFORM}/AppIcon-1024.png" --out "${ICONSET_DIR}/icon_${sz}x${sz}@2x.png" >/dev/null
  done
  iconutil -c icns "${ICONSET_DIR}" -o "${APP_BUNDLE}/Contents/Resources/AppIcon.icns"
elif [[ -f "${MACOS_PLATFORM}/AppIcon.icns" ]]; then
  cp "${MACOS_PLATFORM}/AppIcon.icns" "${APP_BUNDLE}/Contents/Resources/AppIcon.icns"
fi

SIGN_IDENTITY="${SONYRA_MACOS_SIGN_IDENTITY:-}"
if [[ -n "${SIGN_IDENTITY}" ]]; then
  echo "==> [SONYRA macOS] Signing SONYRA.app with Hardened Runtime & offline entitlements..."
  codesign --force --deep --options runtime --timestamp \
    --entitlements "${MACOS_PLATFORM}/SONYRA.entitlements" \
    --sign "${SIGN_IDENTITY}" \
    "${APP_BUNDLE}"
  codesign --verify --deep --strict --verbose=2 "${APP_BUNDLE}"
else
  echo "WARNING: SONYRA_MACOS_SIGN_IDENTITY not set; applying ad-hoc signature for local testing only." >&2
  codesign --force --deep --sign - --entitlements "${MACOS_PLATFORM}/SONYRA.entitlements" "${APP_BUNDLE}"
fi

echo "==> [SONYRA macOS] Building SONYRA.dmg..."
rm -rf "${DMG_STAGE}" "${OUT_DIR}/SONYRA.dmg"
mkdir -p "${DMG_STAGE}"
cp -R "${APP_BUNDLE}" "${DMG_STAGE}/SONYRA.app"
ln -s /Applications "${DMG_STAGE}/Applications"

hdiutil create \
  -volname "SONYRA" \
  -srcfolder "${DMG_STAGE}" \
  -ov -format UDZO \
  "${OUT_DIR}/SONYRA.dmg"

if [[ -n "${SIGN_IDENTITY}" ]]; then
  codesign --force --timestamp --sign "${SIGN_IDENTITY}" "${OUT_DIR}/SONYRA.dmg"
fi

if [[ ! -f "${OUT_DIR}/SONYRA.dmg" ]]; then
  echo "ERROR: Expected macOS disk image not found at ${OUT_DIR}/SONYRA.dmg" >&2
  exit 1
fi

if command -v pkgbuild >/dev/null 2>&1; then
  echo "==> [SONYRA macOS] Building optional SONYRA.pkg installer..."
  PKGBUILD_ARGS=(
    --component "${APP_BUNDLE}"
    --install-location /Applications
    --identifier "com.sonyra.player"
    --version "1.0.0"
  )
  if [[ -n "${SONYRA_MACOS_INSTALLER_IDENTITY:-}" ]]; then
    PKGBUILD_ARGS+=(--sign "${SONYRA_MACOS_INSTALLER_IDENTITY}")
  fi
  PKGBUILD_ARGS+=("${OUT_DIR}/SONYRA.pkg")
  pkgbuild "${PKGBUILD_ARGS[@]}"
  if [[ ! -f "${OUT_DIR}/SONYRA.pkg" ]]; then
    echo "ERROR: Expected macOS installer package not found at ${OUT_DIR}/SONYRA.pkg" >&2
    exit 1
  fi
fi

if [[ -n "${SONYRA_NOTARY_KEYCHAIN_PROFILE:-}" ]]; then
  echo "==> [SONYRA macOS] Submitting SONYRA.dmg for Apple notarization..."
  xcrun notarytool submit "${OUT_DIR}/SONYRA.dmg" \
    --keychain-profile "${SONYRA_NOTARY_KEYCHAIN_PROFILE}" \
    --wait
  xcrun stapler staple "${OUT_DIR}/SONYRA.dmg"
  xcrun stapler staple "${APP_BUNDLE}"
  spctl --assess --type execute --verbose=2 "${APP_BUNDLE}"
fi

echo "==> [SONYRA macOS] Writing SHA-256 checksums..."
if [[ -f "${OUT_DIR}/SONYRA.pkg" ]]; then
  (cd "${OUT_DIR}" && shasum -a 256 SONYRA.dmg SONYRA.pkg > SHA256SUMS.txt)
else
  (cd "${OUT_DIR}" && shasum -a 256 SONYRA.dmg > SHA256SUMS.txt)
fi

echo "==> [SONYRA macOS] Verified artifacts in ${OUT_DIR}:"
ls -lh "${OUT_DIR}/SONYRA.dmg" "${OUT_DIR}/SHA256SUMS.txt"
if [[ -f "${OUT_DIR}/SONYRA.pkg" ]]; then
  ls -lh "${OUT_DIR}/SONYRA.pkg"
fi

echo "==> [SONYRA macOS] Build complete."
