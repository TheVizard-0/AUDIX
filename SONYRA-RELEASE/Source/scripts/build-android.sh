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
rm -rf "${JNILIBS_DIR}"
mkdir -p "${JNILIBS_DIR}"
(
  cd "${SOURCE_DIR}"
  CARGO_PROFILE_RELEASE_LTO=false \
  CARGO_PROFILE_RELEASE_STRIP=debuginfo \
  CARGO_TARGET_AARCH64_LINUX_ANDROID_RUSTFLAGS="${CARGO_TARGET_AARCH64_LINUX_ANDROID_RUSTFLAGS:+${CARGO_TARGET_AARCH64_LINUX_ANDROID_RUSTFLAGS} }-C link-arg=-Wl,-u,ANativeActivity_onCreate -C link-arg=-Wl,-z,max-page-size=16384" \
  CARGO_TARGET_ARMV7_LINUX_ANDROIDEABI_RUSTFLAGS="${CARGO_TARGET_ARMV7_LINUX_ANDROIDEABI_RUSTFLAGS:+${CARGO_TARGET_ARMV7_LINUX_ANDROIDEABI_RUSTFLAGS} }-C link-arg=-Wl,-u,ANativeActivity_onCreate" \
  CARGO_TARGET_X86_64_LINUX_ANDROID_RUSTFLAGS="${CARGO_TARGET_X86_64_LINUX_ANDROID_RUSTFLAGS:+${CARGO_TARGET_X86_64_LINUX_ANDROID_RUSTFLAGS} }-C link-arg=-Wl,-u,ANativeActivity_onCreate -C link-arg=-Wl,-z,max-page-size=16384" \
  cargo ndk \
    -t arm64-v8a \
    -t armeabi-v7a \
    -t x86_64 \
    --platform 26 \
    -o "${JNILIBS_DIR}" \
    build --release -p sonyra-app --lib --features android-native
)

echo "==> [SONYRA Android] Bundling NDK libc++_shared.so & verifying native ELF entrypoints..."
NDK_LLVM_DIR=""
for cand in "${ANDROID_NDK_HOME}"/toolchains/llvm/prebuilt/*; do
  if [[ -d "${cand}/sysroot/usr/lib" ]]; then
    NDK_LLVM_DIR="${cand}"
    break
  fi
done

if [[ -z "${NDK_LLVM_DIR}" ]]; then
  echo "ERROR: Could not locate NDK LLVM sysroot under ${ANDROID_NDK_HOME}/toolchains/llvm/prebuilt/" >&2
  exit 1
fi

READELF_TOOL="${NDK_LLVM_DIR}/bin/llvm-readelf"
if [[ ! -x "${READELF_TOOL}" ]]; then
  READELF_TOOL="$(command -v readelf || true)"
fi

for pair in \
  "arm64-v8a:aarch64-linux-android" \
  "armeabi-v7a:arm-linux-androideabi" \
  "x86_64:x86_64-linux-android"; do
  abi="${pair%%:*}"
  triple="${pair#*:}"
  so_path="${JNILIBS_DIR}/${abi}/libsonyra_app.so"
  if [[ ! -f "${so_path}" ]]; then
    echo "ERROR: Missing compiled native library ${so_path}" >&2
    exit 1
  fi

  cpp_shared="${NDK_LLVM_DIR}/sysroot/usr/lib/${triple}/libc++_shared.so"
  if [[ -f "${cpp_shared}" ]]; then
    cp "${cpp_shared}" "${JNILIBS_DIR}/${abi}/libc++_shared.so"
    echo "    Bundled libc++_shared.so -> ${JNILIBS_DIR}/${abi}/libc++_shared.so"
  else
    echo "ERROR: Expected NDK libc++_shared.so not found at ${cpp_shared}" >&2
    exit 1
  fi

  if [[ -n "${READELF_TOOL}" && -x "${READELF_TOOL}" ]]; then
    echo "    [${abi}] DT_NEEDED dependencies:"
    "${READELF_TOOL}" -d "${so_path}" | grep NEEDED || true
    echo "    [${abi}] Exported NativeActivity & Rust entrypoints:"
    "${READELF_TOOL}" --dyn-syms --wide "${so_path}" | grep -E 'ANativeActivity_onCreate|android_main' || true
    if ! "${READELF_TOOL}" --dyn-syms --wide "${so_path}" | grep -Eq 'FUNC[[:space:]]+GLOBAL[[:space:]]+DEFAULT[[:space:]]+[0-9]+[[:space:]]+ANativeActivity_onCreate([[:space:]]|$)'; then
      echo "ERROR: ${so_path} does not export defined GLOBAL FUNC ANativeActivity_onCreate required by NativeActivity." >&2
      exit 1
    fi
    if ! "${READELF_TOOL}" --dyn-syms --wide "${so_path}" | grep -Eq 'FUNC[[:space:]]+GLOBAL[[:space:]]+DEFAULT[[:space:]]+[0-9]+[[:space:]]+android_main([[:space:]]|$)'; then
      echo "ERROR: ${so_path} does not export defined GLOBAL FUNC android_main required by android-activity." >&2
      exit 1
    fi
    echo "    [${abi}] Verified GLOBAL FUNC exports: ANativeActivity_onCreate & android_main."
  else
    echo "ERROR: llvm-readelf / readelf not found; cannot verify NativeActivity ELF exports." >&2
    exit 1
  fi
done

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

  # Produce an installable test APK from the exact Release build configuration (R8 + release Rust .so)
  # using Android's standard debug.keystore (no secrets required) so release builds can be tested on device.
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
    if command -v unzip >/dev/null 2>&1; then
      echo "    Verifying packaged native libraries in SONYRA-release-debugsigned.apk:"
      unzip -l "${TEST_RELEASE_APK}" | grep -E 'lib/.*\.so|classes.*\.dex' || true
    fi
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
  echo "==> [SONYRA Android] Verifying multi-ABI native libraries across packaged APK & AAB..."
  for abi in arm64-v8a armeabi-v7a x86_64; do
    unzip -l "${OUT_DIR}/SONYRA.apk" | grep -q "lib/${abi}/libsonyra_app.so" || { echo "ERROR: SONYRA.apk missing lib/${abi}/libsonyra_app.so" >&2; exit 1; }
    unzip -l "${OUT_DIR}/SONYRA.apk" | grep -q "lib/${abi}/libc++_shared.so" || { echo "ERROR: SONYRA.apk missing lib/${abi}/libc++_shared.so" >&2; exit 1; }
    unzip -l "${OUT_DIR}/SONYRA-release.apk" | grep -q "lib/${abi}/libsonyra_app.so" || { echo "ERROR: SONYRA-release.apk missing lib/${abi}/libsonyra_app.so" >&2; exit 1; }
    unzip -l "${OUT_DIR}/SONYRA-release.apk" | grep -q "lib/${abi}/libc++_shared.so" || { echo "ERROR: SONYRA-release.apk missing lib/${abi}/libc++_shared.so" >&2; exit 1; }
    unzip -l "${OUT_DIR}/SONYRA-release.aab" | grep -q "base/lib/${abi}/libsonyra_app.so" || { echo "ERROR: SONYRA-release.aab missing base/lib/${abi}/libsonyra_app.so" >&2; exit 1; }
    unzip -l "${OUT_DIR}/SONYRA-release.aab" | grep -q "base/lib/${abi}/libc++_shared.so" || { echo "ERROR: SONYRA-release.aab missing base/lib/${abi}/libc++_shared.so" >&2; exit 1; }
  done
  echo "    Verified arm64-v8a, armeabi-v7a, and x86_64 native libraries in APK and AAB."
fi

if [[ -n "${SONYRA_KEYSTORE_PATH:-}" ]] && command -v apksigner >/dev/null 2>&1; then
  echo "==> [SONYRA Android] Verifying APK v2/v3 signature..."
  apksigner verify --verbose "${OUT_DIR}/SONYRA-release.apk"
fi

echo "==> [SONYRA Android] Generating SHA-256 checksums..."
(cd "${OUT_DIR}" && sha256sum SONYRA.apk SONYRA-release.apk SONYRA-release.aab ${EXTRA_CHECKSUM_FILES[@]+"${EXTRA_CHECKSUM_FILES[@]}"} > SHA256SUMS.txt)

echo "==> [SONYRA Android] Build complete."
