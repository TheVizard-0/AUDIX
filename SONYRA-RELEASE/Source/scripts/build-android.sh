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
require_cmd javac

if ! command -v cargo-ndk >/dev/null 2>&1; then
  echo "ERROR: 'cargo-ndk' is required. Install with: cargo install cargo-ndk" >&2
  exit 1
fi

SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "${SDK_DIR}" || ! -d "${SDK_DIR}" ]]; then
  echo "ERROR: ANDROID_HOME / ANDROID_SDK_ROOT is not set or directory does not exist (${SDK_DIR:-<unset>})." >&2
  exit 1
fi
export ANDROID_HOME="${SDK_DIR}"
export ANDROID_SDK_ROOT="${SDK_DIR}"

if [[ -z "${ANDROID_NDK_HOME:-${ANDROID_NDK_ROOT:-}}" ]]; then
  echo "ERROR: ANDROID_NDK_HOME (or ANDROID_NDK_ROOT) is not set (expected NDK r30+ for Slint 1.19)." >&2
  exit 1
fi
export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-${ANDROID_NDK_ROOT}}"
export ANDROID_NDK_ROOT="${ANDROID_NDK_ROOT:-${ANDROID_NDK_HOME}}"
if [[ -f "${ANDROID_NDK_HOME}/source.properties" ]]; then
  echo "==> [SONYRA Android] Active NDK metadata (${ANDROID_NDK_HOME}):"
  cat "${ANDROID_NDK_HOME}/source.properties"
fi

# Resolve compileSdk Android platform (android.jar) and Build-Tools (d8.jar)
# explicitly for i-slint-backend-android-activity (android-build crate).
# Setting ANDROID_JAR and ANDROID_D8_JAR prevents cargo-ndk's --platform 26
# (native minSdk C/NDK target) from breaking Slint's Java helper SDK lookup.
if [[ -z "${ANDROID_JAR:-}" ]]; then
  if [[ -f "${SDK_DIR}/platforms/android-35/android.jar" ]]; then
    ANDROID_JAR="${SDK_DIR}/platforms/android-35/android.jar"
    ANDROID_PLATFORM="${ANDROID_PLATFORM:-android-35}"
  else
    LATEST_PLATFORM_DIR="$(find "${SDK_DIR}/platforms" -maxdepth 1 -mindepth 1 -type d -name 'android-*' 2>/dev/null | sort -V | tail -n 1 || true)"
    if [[ -n "${LATEST_PLATFORM_DIR}" && -f "${LATEST_PLATFORM_DIR}/android.jar" ]]; then
      ANDROID_JAR="${LATEST_PLATFORM_DIR}/android.jar"
      ANDROID_PLATFORM="${ANDROID_PLATFORM:-$(basename "${LATEST_PLATFORM_DIR}")}"
    fi
  fi
fi
if [[ -z "${ANDROID_JAR:-}" || ! -f "${ANDROID_JAR}" ]]; then
  echo "ERROR: Could not locate Android SDK platform android.jar under ${SDK_DIR}/platforms/." >&2
  ls -la "${SDK_DIR}/platforms" 2>&1 || true
  exit 1
fi
PLATFORM_DIR_NAME="$(basename "$(dirname "${ANDROID_JAR}")")"
PLATFORM_API_NUM="${PLATFORM_DIR_NAME#android-}"
PLATFORM_API_NUM="${PLATFORM_API_NUM%%-*}"
export ANDROID_JAR
export ANDROID_PLATFORM="${PLATFORM_DIR_NAME}"
export ANDROID_API_LEVEL="${PLATFORM_API_NUM}"
export ANDROID_SDK_VERSION="${PLATFORM_API_NUM}"
if [[ "${PLATFORM_DIR_NAME}" != *-ext* ]]; then
  unset ANDROID_SDK_EXTENSION || true
fi

if [[ -z "${ANDROID_D8_JAR:-}" ]]; then
  if [[ -f "${SDK_DIR}/build-tools/35.0.0/lib/d8.jar" ]]; then
    ANDROID_D8_JAR="${SDK_DIR}/build-tools/35.0.0/lib/d8.jar"
    ANDROID_BUILD_TOOLS_VERSION="${ANDROID_BUILD_TOOLS_VERSION:-35.0.0}"
  else
    LATEST_BT_DIR="$(find "${SDK_DIR}/build-tools" -maxdepth 1 -mindepth 1 -type d 2>/dev/null | sort -V | tail -n 1 || true)"
    if [[ -n "${LATEST_BT_DIR}" && -f "${LATEST_BT_DIR}/lib/d8.jar" ]]; then
      ANDROID_D8_JAR="${LATEST_BT_DIR}/lib/d8.jar"
      ANDROID_BUILD_TOOLS_VERSION="${ANDROID_BUILD_TOOLS_VERSION:-$(basename "${LATEST_BT_DIR}")}"
    fi
  fi
fi
if [[ -n "${ANDROID_D8_JAR:-}" && -f "${ANDROID_D8_JAR}" ]]; then
  export ANDROID_D8_JAR
  export ANDROID_BUILD_TOOLS_VERSION="${ANDROID_BUILD_TOOLS_VERSION:-$(basename "$(dirname "$(dirname "${ANDROID_D8_JAR}")")")}"
else
  echo "ERROR: Could not locate Android Build-Tools d8.jar under ${SDK_DIR}/build-tools/." >&2
  ls -la "${SDK_DIR}/build-tools" 2>&1 || true
  exit 1
fi

echo "==> [SONYRA Android] Verified Android SDK & Slint build environment:"
echo "    ANDROID_HOME=${ANDROID_HOME}"
echo "    ANDROID_SDK_ROOT=${ANDROID_SDK_ROOT}"
echo "    ANDROID_PLATFORM=${ANDROID_PLATFORM}"
echo "    ANDROID_JAR=${ANDROID_JAR}"
echo "    ANDROID_D8_JAR=${ANDROID_D8_JAR}"
echo "    ANDROID_BUILD_TOOLS_VERSION=${ANDROID_BUILD_TOOLS_VERSION}"
echo "    ANDROID_NDK_HOME=${ANDROID_NDK_HOME}"
echo "    ANDROID_NDK_ROOT=${ANDROID_NDK_ROOT}"
echo "    JAVA_HOME=${JAVA_HOME:-<default>}"
echo "    Installed SDK platforms: $(ls -1 "${SDK_DIR}/platforms" 2>/dev/null | tr '\n' ' ')"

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

echo "==> [SONYRA Android] Cleaning stale Android native artifacts and compiling via cargo-ndk..."
rm -rf "${JNILIBS_DIR}" \
  "${SOURCE_DIR}/target/aarch64-linux-android" \
  "${SOURCE_DIR}/target/armv7-linux-androideabi" \
  "${SOURCE_DIR}/target/x86_64-linux-android"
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

echo "==> [SONYRA Android] Bundling NDK libc++_shared.so & verifying native ELF entrypoints and symbol resolution..."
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
CXXFILT_TOOL="${NDK_LLVM_DIR}/bin/llvm-cxxfilt"
if [[ ! -x "${CXXFILT_TOOL}" ]]; then
  CXXFILT_TOOL="$(command -v c++filt || true)"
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

    # Verify every non-weak (GLOBAL) undefined dynamic symbol resolves against
    # bundled jniLibs (e.g. libc++_shared.so) or Android API 26 platform libs.
    python3 - "${so_path}" "${JNILIBS_DIR}/${abi}" "${NDK_LLVM_DIR}/sysroot/usr/lib/${triple}" "${READELF_TOOL}" "${CXXFILT_TOOL}" "${abi}" <<'PY'
import os, re, subprocess, sys

so_path, abi_dir, sysroot_base, readelf, cxxfilt, abi = sys.argv[1:7]

def run(cmd):
    return subprocess.check_output(cmd, text=True, errors="replace")

def get_needed(elf_path):
    out = run([readelf, "-d", elf_path])
    return re.findall(r"\(NEEDED\)\s+Shared library:\s+\[([^\]]+)\]", out)

def get_dynsyms(elf_path):
    out = run([readelf, "--dyn-syms", "--wide", elf_path])
    defined = set()
    global_undef = set()
    for line in out.splitlines():
        parts = line.split()
        if len(parts) < 8 or not parts[0].endswith(":") or not parts[0][:-1].isdigit():
            continue
        bind = parts[4]
        ndx = parts[6]
        raw_name = parts[7]
        base_name = raw_name.split("@", 1)[0]
        if ndx == "UND":
            if bind == "GLOBAL":
                global_undef.add(base_name)
        else:
            defined.add(base_name)
    return defined, global_undef

def find_lib(lib_name):
    for cand in (
        os.path.join(abi_dir, lib_name),
        os.path.join(sysroot_base, "26", lib_name),
        os.path.join(sysroot_base, lib_name),
    ):
        if os.path.isfile(cand):
            return cand
    return None

queue = get_needed(so_path)
visited = set()
resolved_paths = []
missing_libs = []

while queue:
    lib = queue.pop(0)
    if lib in visited:
        continue
    visited.add(lib)
    path = find_lib(lib)
    if not path:
        missing_libs.append(lib)
        continue
    resolved_paths.append(path)
    # Traverse transitive DT_NEEDED of bundled app libraries (e.g. libc++_shared.so)
    if os.path.dirname(path) == abi_dir:
        for dep in get_needed(path):
            if dep not in visited:
                queue.append(dep)

if missing_libs:
    raise SystemExit(
        f"ERROR [{abi}]: Missing DT_NEEDED libraries (not in jniLibs/{abi} or NDK API 26 sysroot): {missing_libs}"
    )

provided = set()
for dep_path in resolved_paths:
    defs, _ = get_dynsyms(dep_path)
    provided.update(defs)

_, global_undef = get_dynsyms(so_path)
unresolved = sorted(sym for sym in global_undef if sym not in provided)

if unresolved:
    demangled_map = {}
    if cxxfilt and os.path.isfile(cxxfilt):
        proc = subprocess.run([cxxfilt], input="\n".join(unresolved) + "\n", text=True, capture_output=True)
        if proc.returncode == 0:
            for orig, dem in zip(unresolved, proc.stdout.splitlines()):
                demangled_map[orig] = dem
    print(f"ERROR [{abi}]: {len(unresolved)} unresolved GLOBAL dynamic symbol(s) in {so_path}:", file=sys.stderr)
    for sym in unresolved[:50]:
        dem = demangled_map.get(sym, sym)
        if dem != sym:
            print(f"    MISSING: {sym}  ({dem})", file=sys.stderr)
        else:
            print(f"    MISSING: {sym}", file=sys.stderr)
    print(f"    Searched DT_NEEDED libraries: {[os.path.basename(p) for p in resolved_paths]}", file=sys.stderr)
    raise SystemExit(1)

print(f"    [{abi}] Verified all {len(global_undef)} GLOBAL undefined dynamic symbols resolve against {[os.path.basename(p) for p in resolved_paths]}.")
PY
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
