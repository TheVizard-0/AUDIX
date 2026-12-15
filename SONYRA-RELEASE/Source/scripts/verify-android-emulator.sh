#!/usr/bin/env bash
# ==============================================================================
# SONYRA — Real Android Emulator WebView Launch, Offline & Rotation Verification
#
# Installs the built APK on a running Android emulator/device via adb, launches
# SonyraActivity (WebView + WebViewAssetLoader), verifies:
#   1. Process stays alive and foregrounded without crashes or WebView errors
#   2. WebViewAssetLoader, page finish, and React hydration milestones appear in Logcat
#   3. Portrait home screen renders real non-black UI pixels
#   4. Landscape orientation renders cleanly without crash
#   5. Cold relaunch in Airplane Mode (100% offline) renders cleanly
# ==============================================================================
set -euo pipefail

APK_PATH="${1:-SONYRA-RELEASE/Android/SONYRA.apk}"
OUT_DIR="$(cd "$(dirname "${APK_PATH}")" && pwd)"
LOGCAT_OUT="${OUT_DIR}/emulator-logcat.txt"
SCREENSHOT_OUT="${OUT_DIR}/emulator-launch-screenshot.png"
LANDSCAPE_SCREENSHOT_OUT="${OUT_DIR}/emulator-landscape-screenshot.png"
OFFLINE_SCREENSHOT_OUT="${OUT_DIR}/emulator-offline-screenshot.png"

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

analyze_screenshot() {
  local img_path="$1"
  local label="$2"
  if [[ ! -s "${img_path}" ]]; then
    echo "FAIL [${label}]: Screenshot file ${img_path} is missing or empty." >&2
    return 1
  fi
  python3 - "${img_path}" "${label}" <<'PY'
import struct, sys, zlib

path, label = sys.argv[1], sys.argv[2]
data = open(path, "rb").read()
if not data.startswith(b"\x89PNG\r\n\x1a\n"):
    raise SystemExit(f"FAIL [{label}]: Screenshot is not a valid PNG file")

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
    raise SystemExit(f"FAIL [{label}]: Invalid screenshot dimensions {width}x{height}")

bpp = 4 if color_type == 6 else (3 if color_type == 2 else 0)
if bit_depth != 8 or bpp == 0:
    raise SystemExit(f"FAIL [{label}]: Unexpected PNG format bit_depth={bit_depth} color_type={color_type}")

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
print(f"    [{label}] Screenshot {width}x{height}: non_black={ratio*100:.1f}%, color_buckets={len(distinct_buckets)}")
if ratio < 0.20 or len(distinct_buckets) < 3:
    raise SystemExit(
        f"FAIL [{label}]: Rendered screen appears black/blank (non_black={ratio*100:.1f}%, color_buckets={len(distinct_buckets)})"
    )
print(f"PASS [{label}]: Rendered non-black SONYRA UI pixels cleanly.")
PY
}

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

# Wait for WebView initialization, AssetLoader load, and React hydration
sleep 8

echo "==> [SONYRA Emulator Verify] Capturing Logcat and portrait screenshot..."
adb logcat -d -v time > "${LOGCAT_OUT}" || true
adb exec-out screencap -p > "${SCREENSHOT_OUT}" || true

echo "==> [SONYRA Emulator Verify] SONYRA logcat entries:"
grep -E 'SONYRA|AndroidRuntime|chromium|WebView' "${LOGCAT_OUT}" | tail -n 160 || true

FAIL=0
APP_ALIVE=0
APP_FOREGROUND=0
MILESTONES_OK=1
NO_CRASHES=1

# 1. Process must still be running
PID="$(adb shell pidof "${APP_ID}" 2>/dev/null | tr -d '\r' || true)"
if [[ -z "${PID}" ]]; then
  echo "FAIL: Process ${APP_ID} is NOT running 8 seconds after launch." >&2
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

# 3. No fatal Java/WebView crash markers or external requests in logcat
if grep -Eq 'FATAL EXCEPTION|Fatal signal|SONYRA WebView main-frame error|SONYRA WebView blocked external|\[WebConsole:ERROR\]' "${LOGCAT_OUT}"; then
  echo "FAIL: Fatal crash, WebView console error, or blocked external request detected in Logcat!" >&2
  grep -En 'FATAL EXCEPTION|Fatal signal|SONYRA WebView main-frame error|SONYRA WebView blocked external|\[WebConsole:ERROR\]' "${LOGCAT_OUT}" >&2
  FAIL=1
  NO_CRASHES=0
else
  echo "PASS: Zero fatal crash markers, zero JS console errors, and zero external requests in Logcat."
fi

# 4. Complete Android -> WebViewAssetLoader -> React hydration milestones
for marker in \
  "SonyraActivity.onCreate starting" \
  "SONYRA WebViewAssetLoader ready" \
  "SONYRA WebView page finished" \
  "SONYRA web app hydrated"; do
  if ! grep -q "${marker}" "${LOGCAT_OUT}"; then
    echo "FAIL: Missing expected startup milestone in Logcat: '${marker}'" >&2
    FAIL=1
    MILESTONES_OK=0
  else
    echo "PASS: Verified Logcat milestone: '${marker}'"
  fi
done

# 5. Verify portrait UI screenshot
if [[ "${APP_ALIVE}" -ne 1 || "${APP_FOREGROUND}" -ne 1 || "${NO_CRASHES}" -ne 1 || "${MILESTONES_OK}" -ne 1 ]]; then
  echo "FAIL: Rejecting screenshot check — SONYRA WebView did not reach verified hydrated state." >&2
  FAIL=1
else
  analyze_screenshot "${SCREENSHOT_OUT}" "Portrait" || FAIL=1
fi

# 6. Verify landscape orientation transition
if [[ "${FAIL}" -eq 0 ]]; then
  echo "==> [SONYRA Emulator Verify] Testing landscape rotation..."
  adb shell settings put system accelerometer_rotation 0 || true
  adb shell settings put system user_rotation 1 || true
  sleep 3
  adb exec-out screencap -p > "${LANDSCAPE_SCREENSHOT_OUT}" || true
  analyze_screenshot "${LANDSCAPE_SCREENSHOT_OUT}" "Landscape" || FAIL=1
  adb shell settings put system user_rotation 0 || true
  sleep 1
fi

# 7. Verify cold launch in Airplane Mode (100% offline guarantee)
if [[ "${FAIL}" -eq 0 ]]; then
  echo "==> [SONYRA Emulator Verify] Testing cold launch in Airplane Mode (offline)..."
  adb shell cmd connectivity airplane-mode enable || true
  sleep 2
  adb shell am force-stop "${APP_ID}" || true
  adb logcat -c || true
  adb shell am start -W -S -n "${COMPONENT}"
  sleep 6
  OFFLINE_PID="$(adb shell pidof "${APP_ID}" 2>/dev/null | tr -d '\r' || true)"
  if [[ -z "${OFFLINE_PID}" ]]; then
    echo "FAIL [Offline]: Process ${APP_ID} is not running after offline Airplane Mode launch." >&2
    FAIL=1
  else
    echo "PASS [Offline]: Process ${APP_ID} is alive in Airplane Mode (PID=${OFFLINE_PID})."
    adb exec-out screencap -p > "${OFFLINE_SCREENSHOT_OUT}" || true
    analyze_screenshot "${OFFLINE_SCREENSHOT_OUT}" "Offline-AirplaneMode" || FAIL=1
  fi
  adb shell cmd connectivity airplane-mode disable || true
fi

if [[ "${FAIL}" -ne 0 ]]; then
  echo "==> [SONYRA Emulator Verify] FAILED — inspect ${LOGCAT_OUT} and screenshots." >&2
  exit 1
fi

echo "==> [SONYRA Emulator Verify] ALL CHECKS PASSED (WebViewAssetLoader, React hydrated, portrait, landscape, offline airplane mode)."
