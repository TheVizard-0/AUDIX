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
require_cmd xcrun
require_cmd lipo
require_cmd nm
require_cmd python3

echo "==> [SONYRA iOS] Ensuring Rust aarch64-apple-ios target is installed..."
rustup target add aarch64-apple-ios

echo "==> [SONYRA iOS] Running Rust workspace unit tests..."
(cd "${SOURCE_DIR}" && cargo test --workspace --exclude sonyra-app)

IOS_SDKROOT="$(xcrun --sdk iphoneos --show-sdk-path)"
CARGO_JSON_LOG="${SOURCE_DIR}/target/aarch64-apple-ios/cargo-ios-build.jsonl"
mkdir -p "$(dirname "${CARGO_JSON_LOG}")"

echo "==> [SONYRA iOS] Compiling static Rust + Slint + Skia library (aarch64-apple-ios)..."
echo "    SDKROOT=${IOS_SDKROOT}"
(
  cd "${SOURCE_DIR}"
  SDKROOT="${IOS_SDKROOT}" \
  IPHONEOS_DEPLOYMENT_TARGET=16.0 \
  CARGO_PROFILE_RELEASE_STRIP=none \
  cargo rustc --release --target aarch64-apple-ios -p sonyra-app --lib --features ios-native \
    --message-format=json-render-diagnostics \
    -- --print=native-static-libs > "${CARGO_JSON_LOG}"
)

LIB_OUT="${IOS_PROJECT}/Libs/aarch64-apple-ios"
rm -rf "${LIB_OUT}"
mkdir -p "${LIB_OUT}"
cp "${SOURCE_DIR}/target/aarch64-apple-ios/release/libsonyra_app.a" "${LIB_OUT}/libsonyra_app.a"

echo "==> [SONYRA iOS] Resolving native static libraries (Skia + C++ + Apple frameworks)..."
python3 - "${CARGO_JSON_LOG}" "${SOURCE_DIR}/target/aarch64-apple-ios/release" "${LIB_OUT}" "${IOS_PROJECT}/RustLinkFlags.xcconfig" <<'PYEOF'
import glob
import json
import os
import shlex
import shutil
import subprocess
import sys

json_log, target_release, lib_out, xcconfig_path = sys.argv[1:5]

native_static_tokens = []
linked_paths = []
skia_linked_paths = []

with open(json_log, "r", encoding="utf-8") as fh:
    for line in fh:
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            rec = json.loads(line)
        except json.JSONDecodeError:
            continue
        reason = rec.get("reason")
        if reason == "compiler-message":
            msg = rec.get("message", {}).get("message", "")
            if msg.startswith("native-static-libs:"):
                raw = msg.split("native-static-libs:", 1)[1].strip()
                native_static_tokens = shlex.split(raw)
        elif reason == "build-script-executed":
            pkg_id = rec.get("package_id", "")
            paths = []
            for p in rec.get("linked_paths", []):
                if "=" in p:
                    p = p.split("=", 1)[1]
                if os.path.isdir(p):
                    paths.append(p)
            out_dir = rec.get("out_dir", "")
            if out_dir and os.path.isdir(out_dir):
                paths.append(out_dir)
                skia_sub = os.path.join(out_dir, "skia")
                if os.path.isdir(skia_sub):
                    paths.append(skia_sub)
            linked_paths.extend(paths)
            if "skia-bindings" in pkg_id:
                skia_linked_paths.extend(paths)

# Deduplicate while preserving order
def dedup(seq):
    seen = set()
    out = []
    for item in seq:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out

search_dirs = dedup(skia_linked_paths + linked_paths)
# Fallback scan under target/aarch64-apple-ios/release/build if cached builds omitted paths
for pattern in (
    os.path.join(target_release, "build", "skia-bindings-*", "out", "skia"),
    os.path.join(target_release, "build", "skia-bindings-*", "out"),
    os.path.join(target_release, "build", "*", "out"),
):
    for d in sorted(glob.glob(pattern)):
        if os.path.isdir(d) and d not in search_dirs:
            search_dirs.append(d)

system_libs = {"c++", "System", "objc", "iconv", "z", "c", "m", "resolv", "bz2", "sqlite3"}
copied_archives = set()
final_flags = []

def append_flag_tokens(tokens):
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok == "-framework" and i + 1 < len(tokens):
            pair = f"-framework {tokens[i + 1]}"
            if pair not in final_flags:
                final_flags.append(pair)
            i += 2
            continue
        if tok not in final_flags:
            final_flags.append(tok)
        i += 1

append_flag_tokens(native_static_tokens)

# Copy every non-system static archive requested by rustc native-static-libs
for tok in native_static_tokens:
    if not tok.startswith("-l"):
        continue
    lib_name = tok[2:]
    if not lib_name or lib_name in system_libs or lib_name == "sonyra_app":
        continue
    archive_name = f"lib{lib_name}.a"
    for d in search_dirs:
        candidate = os.path.join(d, archive_name)
        if os.path.isfile(candidate):
            dst = os.path.join(lib_out, archive_name)
            shutil.copy2(candidate, dst)
            copied_archives.add(archive_name)
            break

# Verify whether libsonyra_app.a lacks definitions for Skia symbols (e.g. SkDevice::drawShadow, SkColorFilters)
nm_undef = subprocess.run(
    ["nm", "-u", os.path.join(lib_out, "libsonyra_app.a")],
    capture_output=True,
    text=True,
    check=False,
).stdout
has_undef_skia = ("SkDevice" in nm_undef) or ("SkColorFilters" in nm_undef) or ("SkCanvas" in nm_undef)
nm_def = subprocess.run(
    ["nm", "-gU", os.path.join(lib_out, "libsonyra_app.a")],
    capture_output=True,
    text=True,
    check=False,
).stdout
has_def_skia = ("SkDevice" in nm_def and "drawShadow" in nm_def) and ("SkColorFilters" in nm_def)
has_bundled_skia_bindings = "C_Sk" in nm_def

if has_undef_skia and not has_def_skia and "libskia.a" not in copied_archives:
    skia_dirs = dedup(skia_linked_paths) or [
        d for d in search_dirs if "skia-bindings-" in d
    ]
    for d in skia_dirs:
        for archive_path in sorted(glob.glob(os.path.join(d, "lib*.a"))):
            archive_name = os.path.basename(archive_path)
            if archive_name == "libskia-bindings.a" and has_bundled_skia_bindings:
                continue
            dst = os.path.join(lib_out, archive_name)
            shutil.copy2(archive_path, dst)
            copied_archives.add(archive_name)
            lib_stem = archive_name[3:-2]
            flag = f"-l{lib_stem}"
            if flag not in final_flags:
                final_flags.insert(0, flag)

# Ensure libskia.a (if present) is linked cleanly after libsonyra_app.a and before system libs
ordered_flags = []
skia_flags = [f for f in final_flags if f.startswith("-lsk") or f == "-lsvg"]
other_flags = [f for f in final_flags if f not in skia_flags]
ordered_flags.extend(skia_flags)
ordered_flags.extend(other_flags)

with open(xcconfig_path, "w", encoding="utf-8") as out:
    out.write("// Auto-generated by scripts/build-ios.sh — do not edit manually.\n")
    out.write(f"RUST_NATIVE_LDFLAGS = {' '.join(ordered_flags)}\n")

print(f"    native-static-libs: {' '.join(native_static_tokens)}")
print(f"    libsonyra_app.a defines Skia core: {has_def_skia}")
print(f"    staged native archives: {sorted(copied_archives)}")
print(f"    RUST_NATIVE_LDFLAGS: {' '.join(ordered_flags)}")
PYEOF

echo "==> [SONYRA iOS] Verifying arm64 slices across all staged static libraries..."
for archive in "${LIB_OUT}"/*.a; do
  ARCH_INFO="$(lipo -info "${archive}")"
  echo "    ${ARCH_INFO}"
  if [[ "${ARCH_INFO}" != *"arm64"* ]]; then
    echo "ERROR: Static library ${archive} does not contain an arm64 slice." >&2
    exit 1
  fi
done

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
  ${SIGN_ARGS[@]+"${SIGN_ARGS[@]}"}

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
