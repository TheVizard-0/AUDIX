#!/usr/bin/env bash
# ==============================================================================
# SONYRA — Real Android Emulator Launch & First-Screen Render Verification
#
# Installs the built APK on a running Android emulator/device via adb, launches
# SonyraActivity, verifies the process remains alive and foregrounded without
# fatal native/JNI/Rust crashes, verifies Slint reached its event loop, and
# captures + analyzes a real screenshot to prove the first screen rendered
# (rejecting all-black screens).
# ==============================================================================
set -euo pipefail

APK_PATH="${1:-SONYRA-RELEASE/Android/SONYRA.apk}"
OUT_DIR="$(cd "$(dirname "${APK_PATH}")" && pwd)"
LOGCAT_OUT="${OUT_DIR}/emulator-logcat.txt"
SCREENSHOT_OUT="${OUT_DIR}/emulator-launch-screenshot.png"

if [[ ! -f "${APK_PATH}" ]]; then
  echo "ERROR: APK not found at ${APK_PATH}" >&2
  exit 1
fi

if ! command -v adb >/dev/null 2>&1; then
  echo "ERROR: 'adb' is not installed or not in PATH." >&2
  exit 1
fi

APP_ID="com.sonyra.player.debug"
if [[ "$(basename "${APK_PATH}")" == *release* ]]; then
  APP_ID="com.sonyra.player"
fi
COMPONENT="${APP_ID}/com.sonyra.player.SonyraActivity"

echo "==> [SONYRA Emulator Verify] Waiting for Android device/emulator..."
adb wait-for-device
for _ in $(seq 1 60); do
  boot_done="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')"
  if [[ "${boot_done}" == "1" ]]; then
    break
  fi
  sleep 2
done

echo "==> [SONYRA Emulator Verify] Device info:"
echo "    ABI: $(adb shell getprop ro.product.cpu.abi | tr -d '\r')"
echo "    SDK: $(adb shell getprop ro.build.version.sdk | tr -d '\r')"

# Wake and unlock emulator screen so foreground rendering is visible
adb shell input keyevent 224 || true
adb shell wm dismiss-keyguard || true
adb shell input keyevent 82 || true

echo "==> [SONYRA Emulator Verify] Clearing logcat and installing ${APK_PATH} (${APP_ID})..."
adb logcat -c || true
adb uninstall "${APP_ID}" >/dev/null 2>&1 || true
adb install -r -g "${APK_PATH}"

echo "==> [SONYRA Emulator Verify] Launching ${COMPONENT}..."
adb shell am start -W -S -n "${COMPONENT}"

# Wait for initial native bootstrap, Slint UI first frame, and stability window
sleep 8

echo "==> [SONYRA Emulator Verify] Capturing Logcat and screenshot..."
adb logcat -d -v time > "${LOGCAT_OUT}" || true
adb exec-out screencap -p > "${SCREENSHOT_OUT}" || true

echo "==> [SONYRA Emulator Verify] SONYRA logcat entries:"
grep -E 'SONYRA|NativeActivity|AndroidRuntime|UnsatisfiedLinkError|dlopen|linker|DEBUG|libc|Slint|slint' "${LOGCAT_OUT}" | tail -n 160 || true

FAIL=0
APP_ALIVE=0
APP_FOREGROUND=0
MILESTONES_OK=1
NO_CRASHES=1

# 1. Process must still be running
PID="$(adb shell pidof "${APP_ID}" 2>/dev/null | tr -d '\r' || true)"
if [[ -z "${PID}" ]]; then
  echo "FAIL: Process ${APP_ID} is NOT running 8 seconds after launch (app crashed or closed)." >&2
  FAIL=1
else
  echo "PASS: Process ${APP_ID} is alive (PID=${PID})."
  APP_ALIVE=1
fi

# 2. SonyraActivity must still be foreground/resumed
TOP_ACTIVITY="$(adb shell dumpsys activity activities 2>/dev/null | grep -E 'mResumedActivity|topResumedActivity' || true)"
echo "    Foreground activity: ${TOP_ACTIVITY}"
if ! echo "${TOP_ACTIVITY}" | grep -Eq "${APP_ID}/(com\.sonyra\.player)?\.SonyraActivity"; then
  echo "FAIL: ${COMPONENT} is NOT the resumed foreground activity." >&2
  FAIL=1
else
  echo "PASS: ${COMPONENT} is foreground and resumed."
  APP_FOREGROUND=1
fi

# 3. No fatal Java/JNI/native/Rust crash markers in logcat
if grep -Eq 'FATAL EXCEPTION|Fatal signal|ANativeActivity_onCreate not found|UnsatisfiedLinkError|dlopen failed|SONYRA native library load failed|SONYRA Rust panic|Failed to initialize Slint Android backend|SONYRA Slint event loop failed' "${LOGCAT_OUT}"; then
  echo "FAIL: Fatal crash/error detected in Android Logcat!" >&2
  grep -En 'FATAL EXCEPTION|Fatal signal|ANativeActivity_onCreate not found|UnsatisfiedLinkError|dlopen failed|cannot locate symbol|SONYRA native library load failed|SONYRA Rust panic|Failed to initialize Slint Android backend|SONYRA Slint event loop failed' "${LOGCAT_OUT}" >&2
  FAIL=1
  NO_CRASHES=0
else
  echo "PASS: Zero fatal crash markers detected in Logcat."
fi

# 4. Complete Android -> Native -> Rust -> Slint startup milestones must have executed
for marker in \
  "SonyraActivity.onCreate starting" \
  "SONYRA native library loaded" \
  "SONYRA android_main starting" \
  "SONYRA SonyraWindow created successfully" \
  "SONYRA entering Slint UI event loop"; do
  if ! grep -q "${marker}" "${LOGCAT_OUT}"; then
    echo "FAIL: Missing expected startup milestone in Logcat: '${marker}'" >&2
    FAIL=1
    MILESTONES_OK=0
  else
    echo "PASS: Verified Logcat milestone: '${marker}'"
  fi
done

# 5. Verify captured screenshot ONLY when SONYRA is confirmed alive, foregrounded,
#    crash-free, and running its Slint UI event loop (never PASS on Android home screen)
if [[ "${APP_ALIVE}" -ne 1 || "${APP_FOREGROUND}" -ne 1 || "${NO_CRASHES}" -ne 1 || "${MILESTONES_OK}" -ne 1 ]]; then
  echo "FAIL: Rejecting screenshot check — SONYRA is not running in the foreground with verified startup milestones (non-black launcher pixels are not a valid pass)." >&2
  FAIL=1
elif [[ ! -s "${SCREENSHOT_OUT}" ]]; then
  echo "FAIL: Screenshot file ${SCREENSHOT_OUT} is missing or empty." >&2
  FAIL=1
else
  python3 - "${SCREENSHOT_OUT}" <<'PY' || FAIL=1
import struct, sys, zlib

path = sys.argv[1]
data = open(path, "rb").read()
if not data.startswith(b"\x89PNG\r\n\x1a\n"):
    raise SystemExit("FAIL: Screenshot is not a valid PNG file")

pos = 8
width = height = bit_depth = color_type = 0
idat = bytearray()
while pos + 8 <= len(data):
    length, ctype = struct.unpack(">I4s", data[pos:pos+8])
    chunk = data[pos+8:pos+8+length]
    pos += 12 + length
    if ctype == b"IHDR":
        width, height, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
    elif ctype == b"IDAT":
        idat.extend(chunk)
    elif ctype == b"IEND":
        break

if width <= 0 or height <= 0:
    raise SystemExit(f"FAIL: Invalid screenshot dimensions {width}x{height}")

bpp = 4 if color_type == 6 else (3 if color_type == 2 else 0)
if bit_depth != 8 or bpp == 0:
    raise SystemExit(f"FAIL: Unexpected PNG format bit_depth={bit_depth} color_type={color_type}")

raw = zlib.decompress(bytes(idat))
stride = width * bpp
prev = bytearray(stride)
idx = 0
non_black = 0
total_sampled = 0
distinct_buckets = set()

for y in range(height):
    ftype = raw[idx]
    idx += 1
    row = bytearray(raw[idx:idx+stride])
    idx += stride
    if ftype == 1:
        for i in range(bpp, stride):
            row[i] = (row[i] + row[i - bpp]) & 0xFF
    elif ftype == 2:
        for i in range(stride):
            row[i] = (row[i] + prev[i]) & 0xFF
    elif ftype == 3:
        for i in range(stride):
            left = row[i - bpp] if i >= bpp else 0
            row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
    elif ftype == 4:
        for i in range(stride):
            a = row[i - bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i - bpp] if i >= bpp else 0
            p = a + b - c
            pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
            pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
            row[i] = (row[i] + pr) & 0xFF
    prev = row

    if y % 8 == 0:
        for x in range(0, width, 8):
            off = x * bpp
            r, g, b = row[off], row[off+1], row[off+2]
            total_sampled += 1
            if max(r, g, b) > 24:
                non_black += 1
            distinct_buckets.add((r >> 4, g >> 4, b >> 4))

ratio = (non_black / total_sampled) if total_sampled else 0.0
print(f"    Screenshot {width}x{height}: non_black={ratio*100:.1f}%, color_buckets={len(distinct_buckets)}")
if ratio < 0.20 or len(distinct_buckets) < 3:
    raise SystemExit(
        f"FAIL: Rendered screen appears black/blank (non_black={ratio*100:.1f}%, color_buckets={len(distinct_buckets)})"
    )
print("PASS: Foreground SONYRA home screen rendered non-black UI pixels cleanly.")
PY
fi

if [[ "${FAIL}" -ne 0 ]]; then
  echo "==> [SONYRA Emulator Verify] FAILED — inspect ${LOGCAT_OUT} and ${SCREENSHOT_OUT}." >&2
  exit 1
fi

echo "==> [SONYRA Emulator Verify] ALL CHECKS PASSED (native lib loaded, Slint UI running, home screen rendered, app alive)."
