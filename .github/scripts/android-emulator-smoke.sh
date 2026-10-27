#!/usr/bin/env bash
# 冷启动观阅，在浅色、深色、浅色 + debug.hwui.force_dark 下截图。
# 每张图先用 uiautomator dump 核对当前屏幕，对不上就记失败并另存 FAIL-<名字>.png。
# logcat 全程写入文件，结束时按包名、AndroidRuntime 和 JavascriptException 过滤。
set -u

OUT="${OUT:-${GITHUB_WORKSPACE:-$PWD}/emu-out}"
ROOT="${GITHUB_WORKSPACE:-$PWD}"
PKG=com.leonxgp.guanyue
ACT="$PKG/.MainActivity"
UI="$ROOT/.github/scripts/ui_dump.py"
DUMP="$OUT/uidump.xml"
FAIL=0
mkdir -p "$OUT"
: >"$OUT/steps.log"
: >"$OUT/checks.txt"

log() { printf '%s\n' "$*" | tee -a "$OUT/steps.log"; }
mark_fail() { FAIL=1; log "FAIL: $*"; }

refresh_ui() {
  local try
  for try in 1 2 3 4 5; do
    # 必须 --windows。不带这个参数时，ANR 弹窗会盖住下面的窗口，dump 里只剩对话框。
    if adb shell uiautomator dump --windows /sdcard/uidump.xml >/dev/null 2>&1; then
      adb pull /sdcard/uidump.xml "$DUMP" >/dev/null 2>&1 && return 0
    fi
    sleep 0.4
  done
  return 1
}

find_xy() {
  refresh_ui || return 1
  python3 "$UI" "$DUMP" "$1"
}

find_desc() {
  refresh_ui || return 1
  python3 "$UI" desc "$DUMP" "$1"
}

screen_ok() {
  local quiet=0
  if [[ "${1:-}" == "-q" ]]; then
    quiet=1
    shift
  fi
  refresh_ui || return 1
  if [[ "$quiet" == 1 ]]; then
    python3 "$UI" contains "$DUMP" "$@" >/dev/null 2>&1
  else
    python3 "$UI" contains "$DUMP" "$@"
  fi
}

wait_screen() {
  local tries="$1"
  shift
  local i
  for i in $(seq 1 "$tries"); do
    if screen_ok -q "$@"; then
      return 0
    fi
    sleep 0.6
  done
  screen_ok "$@" || true
  return 1
}

wait_for() {
  local needle="$1" tries="${2:-40}" i
  for i in $(seq 1 "$tries"); do
    if find_xy "$needle" >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.6
  done
  return 1
}

tap_xy() {
  # shellcheck disable=SC2086
  adb shell input tap $1 >/dev/null
  sleep 0.5
}

tap() {
  local xy
  xy=$(find_xy "$1") || return 1
  tap_xy "$xy"
}

tap_desc() {
  local xy
  xy=$(find_desc "$1") || return 1
  tap_xy "$xy"
}

# 目录格子的名字在不可点的 TextView 上，要点外层卡片。
tap_row() {
  local xy
  refresh_ui || return 1
  xy=$(python3 "$UI" row "$DUMP" "$1" 2>/dev/null) || return 1
  tap_xy "$xy"
}

# 列表项在屏幕外时 uiautomator 看不到。每次只滑一小段，避免一步滑过目标。
scroll_until() {
  local tries="$1"
  shift
  local i
  for i in $(seq 1 "$tries"); do
    if screen_ok -q "$@"; then
      return 0
    fi
    adb shell input swipe 540 1600 540 1120 420 || true
    sleep 0.45
  done
  screen_ok -q "$@"
}

# 详情按记录时间倒序。10 月 15 日那条是拨快时钟存的，会压在后写的长正文上面。
# 不能点屏幕上第一颗「记录操作」。
tap_note_more() {
  local needle="$1" i xy y
  for i in $(seq 1 8); do
    refresh_ui || return 1
    xy=$(python3 "$ROOT/.github/scripts/entry_more.py" "$DUMP" "$needle" 2>/dev/null || true)
    if [[ -n "$xy" ]]; then
      y="${xy##* }"
      if [[ "$y" -ge 180 && "$y" -le 2200 ]]; then
        tap_xy "$xy"
        return 0
      fi
      if [[ "$y" -lt 180 ]]; then
        adb shell input swipe 540 800 540 1600 280 || true
      else
        adb shell input swipe 540 1700 540 800 280 || true
      fi
    else
      adb shell input swipe 540 1700 540 800 280 || true
    fi
    sleep 0.45
  done
  return 1
}

ime_shown() {
  local dump
  dump=$(adb shell dumpsys input_method 2>/dev/null | tr -d '\r' || true)
  printf '%s\n' "$dump" | grep -q 'mInputShown=true'
}

wait_keyboard() {
  local i
  for i in 1 2 3 4 5 6 7 8 9 10; do
    if ime_shown; then
      return 0
    fi
    sleep 0.3
  done
  return 1
}

hide_keyboard() {
  # 键盘没弹出来时不要发 ESC / Back，否则会把已经出现的确认框关掉。
  if ! ime_shown; then
    return 0
  fi
  adb shell input keyevent 111 >/dev/null || true
  sleep 0.35
  if ime_shown; then
    adb shell input keyevent 4 >/dev/null || true
    sleep 0.35
  fi
  if ime_shown; then
    tap "添加作品" || tap "给喜欢的故事，留一个位置。" || true
    sleep 0.35
  fi
}

# 按钮在无障碍树里还不够。底边和输入法上沿的间距应为 12dp（±1.5）。
# 上沿只读 dumpsys 里 InsetsSource type=ime 的 frame。量不到就记「无法测量」，不判失败。
note_button_gap() {
  local label="$1" tag="$2" slug="$3" density rc
  refresh_ui || true
  adb shell dumpsys window windows >"$OUT/ime-window.txt" 2>/dev/null || true
  adb shell dumpsys window displays >"$OUT/ime-displays.txt" 2>/dev/null || true
  adb shell dumpsys input_method >"$OUT/ime-method.txt" 2>/dev/null || true
  density=$(adb shell wm density 2>/dev/null | tr -d '\r' | grep -oE '[0-9]+' | tail -1 || true)
  python3 - "$DUMP" "$OUT/ime-window.txt" "$OUT/ime-displays.txt" "$OUT/ime-method.txt" "$label" "$tag" "${density:-420}" "$OUT/button-gaps.txt" "$OUT" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
from pathlib import Path

dump, win_path, disp_path, ime_path, label, tag, density_s, out_path, out_dir = sys.argv[1:10]
try:
    density = float(density_s)
except ValueError:
    density = 420.0
if density <= 0:
    density = 420.0

FRAME = r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]'

def valid_top(top, bottom):
    return bottom - top >= 80 and top > 80

def ime_tops(text):
    found = []
    # 只认 InsetsSource.dump 的 type=ime frame（API 34）：
    #   InsetsSource id=1b type=ime frame=[0,1517][1080,2400] visible=true
    for match in re.finditer(
        r'type=ime\s+frame=' + FRAME + r'(?:\s+visibleFrame=' + FRAME + r')?\s+visible=(true|false)',
        text,
    ):
        top, bottom = int(match.group(2)), int(match.group(4))
        visible = match.group(9) == 'true'
        if visible and valid_top(top, bottom):
            found.append(top)
    return found

parts = []
for path in (win_path, disp_path, ime_path):
    try:
        parts.append(Path(path).read_text(encoding="utf-8", errors="replace"))
    except OSError:
        parts.append("")
blob = "\n".join(parts)
tops = ime_tops(blob)
ime = min(tops) if tops else None

def box(raw):
    match = re.match(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', raw or "")
    if not match:
        return None
    return tuple(int(part) for part in match.groups())

bottom = None
try:
    root = ET.parse(dump).getroot()
except (ET.ParseError, OSError):
    root = None
best = None
if root is not None:
    for node in root.iter("node"):
        text = node.attrib.get("text") or ""
        desc = node.attrib.get("content-desc") or ""
        if label not in (text, desc):
            continue
        bounds = box(node.attrib.get("bounds"))
        if bounds is None:
            continue
        clickable = node.attrib.get("clickable") == "true"
        height = abs(bounds[3] - bounds[1])
        rank = (0 if clickable else 1, -height)
        if best is None or rank < best[0]:
            best = (rank, bounds[3])
if best is not None:
    bottom = best[1]

out = Path(out_path)
out.parent.mkdir(parents=True, exist_ok=True)

def save_raw():
    safe = re.sub(r'[^A-Za-z0-9._-]+', '_', tag) or "unknown"
    dest = Path(out_dir) / f"ime-unmeasured-{safe}.txt"
    chunks = []
    for title, body in (("window windows", parts[0]), ("window displays", parts[1]), ("input_method", parts[2])):
        chunks.append(f"===== dumpsys {title} =====\n{body}\n")
    dest.write_text("".join(chunks), encoding="utf-8")

if ime is None or bottom is None:
    line = f"GAP {label} {tag} 无法测量 ime={ime} buttonBottom={bottom}"
    with out.open("a", encoding="utf-8") as fh:
        fh.write(line + "\n")
    print(line)
    save_raw()
    sys.exit(0)
gap_px = ime - bottom
gap_dp = gap_px / (density / 160.0)
line = f"GAP {label} {tag} {gap_dp:.1f}dp px={gap_px} imeTop={ime} buttonBottom={bottom} density={density:.0f}"
with out.open("a", encoding="utf-8") as fh:
    fh.write(line + "\n")
print(line)
sys.exit(0 if abs(gap_dp - 12) <= 1.5 else 2)
PY
  rc=$?
  if [[ "$rc" -eq 2 ]]; then
    mark_fail "按钮「$label」距键盘不是 12dp ($tag)"
    capture "FAIL-gap-${tag}-${slug}" || true
  elif [[ "$rc" -ne 0 ]]; then
    log "按钮距键盘 $label $tag 无法测量"
  else
    if grep -q "无法测量" <<<"$(tail -1 "$OUT/button-gaps.txt" 2>/dev/null || true)"; then
      log "按钮距键盘 $label $tag 无法测量"
    else
      log "按钮距键盘 $label $tag $(tail -1 "$OUT/button-gaps.txt" 2>/dev/null || true)"
    fi
  fi
}

# 截图前把 ANR / 系统崩溃框点掉，否则画面和判定都会停在对话框上。
dismiss_anr() {
  [[ -f "$DUMP" ]] || return 0
  if ! grep -Eq "isn't responding|has stopped|keeps stopping" "$DUMP" 2>/dev/null; then
    return 0
  fi
  log "关掉 ANR 或系统对话框"
  tap "Wait" || tap "Close app" || tap "Close" || true
  sleep 0.4
}

capture() {
  local name="$1"
  refresh_ui || true
  dismiss_anr
  if ! adb exec-out screencap -p >"$OUT/$name.png.tmp"; then
    mark_fail "截图失败 $name"
    return 1
  fi
  if command -v convert >/dev/null 2>&1; then
    convert "$OUT/$name.png.tmp" -strip -define png:compression-level=9 "$OUT/$name.png" \
      || cp "$OUT/$name.png.tmp" "$OUT/$name.png"
  else
    cp "$OUT/$name.png.tmp" "$OUT/$name.png"
  fi
  rm -f "$OUT/$name.png.tmp"
  log "shot $name"
  if [[ "$name" == FAIL-* && -f "$DUMP" ]]; then
    cp "$DUMP" "$OUT/${name}-uidump.xml" || true
    log "dump ${name}-uidump.xml"
  fi
}

# 平均亮度低于 0.02 的帧是纯黑，不能当成对照画面。
frame_is_blank() {
  local path="$1" mean
  if ! command -v convert >/dev/null 2>&1 || [[ ! -f "$path" ]]; then
    return 1
  fi
  mean=$(convert "$path" -colorspace Gray -format '%[fx:mean]' info: 2>/dev/null || true)
  python3 - "$mean" <<'PY'
import sys
raw = (sys.argv[1] or "").strip()
if not raw:
    sys.exit(0)
try:
    sys.exit(0 if float(raw) < 0.02 else 1)
except ValueError:
    sys.exit(0)
PY
}

# zygote 刚起来时 am start 的 result code 会是 -92（类还解析不到），而且命令本身仍可能返回 0。
# 以 logcat 里的 result code >= 0 为准，没拉起就重试。logcat 还没接上时退回单次启动。
start_activity() {
  local comp="$1" i code mark
  # 开机没完成就 am start，返回码会是 -92，画面停在桌面。返回码重试仍保留。
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != "1" ]]; then
    log "开机还没完成，先等 sys.boot_completed"
    wait_boot || return 1
  fi
  if [[ ! -f "$OUT/logcat.pid" ]] || ! kill -0 "$(cat "$OUT/logcat.pid")" 2>/dev/null; then
    if [[ "$comp" == "$CONTROL_PKG/"* ]]; then
      reinstall_if_missing "$CONTROL_PKG" "$OUT/force-dark-control.apk" || true
    else
      reinstall_if_missing "$PKG" "$APP_APK" || true
    fi
    adb shell am start -n "$comp" >/dev/null
    return
  fi
  local repaired=0
  for i in $(seq 1 30); do
    mark=$(wc -c <"$OUT/logcat-full.txt" 2>/dev/null || echo 0)
    adb shell am start -n "$comp" >/dev/null 2>&1 || true
    sleep 0.7
    code=$(python3 - "$OUT/logcat-full.txt" "$mark" "$comp" <<'PY'
import sys
path, mark, comp = sys.argv[1], int(sys.argv[2] or "0"), sys.argv[3]
try:
    with open(path, "rb") as handle:
        handle.seek(max(0, mark))
        tail = handle.read().decode("utf-8", "replace")
except OSError:
    sys.exit(0)
code = None
# mark 来自 wc -c，是字节偏移。整文件按字符切片会在中文 logcat 上跳过刚写入的 result code。
for line in tail.splitlines():
    if comp not in line or "result code=" not in line:
        continue
    try:
        code = int(line.rsplit("result code=", 1)[1].split()[0])
    except ValueError:
        continue
if code is not None:
    print(code)
PY
)
    if [[ -n "${code:-}" && "$code" -ge 0 ]]; then
      return 0
    fi
    if [[ "${code:-}" == "-92" && "$repaired" == 0 ]]; then
      repaired=1
      if [[ "$comp" == "$CONTROL_PKG/"* ]]; then
        reinstall_if_missing "$CONTROL_PKG" "$OUT/force-dark-control.apk" || true
      else
        reinstall_if_missing "$PKG" "$APP_APK" || true
      fi
    fi
    if (( i % 4 == 0 )); then
      refresh_ui || true
      dismiss_anr
      log "还没拉起 $comp（result ${code:-无}）"
    fi
    sleep 0.8
  done
  return 1
}

wait_user_packages() {
  local i
  for i in $(seq 1 30); do
    if adb shell pm path "$PKG" >/dev/null 2>&1 && adb shell pm path "$CONTROL_PKG" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  mark_fail "zygote 重启后包还解析不到"
  return 1
}

splash_only() {
  refresh_ui || return 1
  python3 - "$DUMP" <<'PY'
import sys
import xml.etree.ElementTree as ET
try:
    root = ET.parse(sys.argv[1]).getroot()
except (ET.ParseError, OSError):
    sys.exit(1)
present = set()
for node in root.iter("node"):
    for key in ("text", "content-desc"):
        value = node.attrib.get(key) or ""
        if value:
            present.add(value)
page = {"我的作品", "添加作品", "作品名称", "保存记录", "时间线", "CONTROL", "放弃修改？"}
sys.exit(0 if "观阅" in present and present.isdisjoint(page) else 1)
PY
}

app_crashed() {
  [[ -f "$OUT/logcat-full.txt" ]] || return 1
  python3 - "$OUT/logcat-full.txt" "$OUT/logcat.offset" <<'PY'
import sys
from pathlib import Path
log_path, offset_path = sys.argv[1], sys.argv[2]
offset = 0
prev_ts = ""
try:
    parts = Path(offset_path).read_text().split()
    if parts:
        offset = int(parts[0])
    if len(parts) > 1:
        prev_ts = parts[1]
except (OSError, ValueError):
    offset = 0
    prev_ts = ""
data = Path(log_path).read_bytes()
chunk = data[offset:].decode("utf-8", "replace").splitlines()

def stamp(line):
    if len(line) >= 18 and line[2] == "-" and line[5] == " ":
        return line[:18]
    return ""

# -T 重连可能把边界上的同一毫秒再写一遍。已经扫过的时间戳不再算崩溃。
kept = []
for line in chunk:
    ts = stamp(line)
    if prev_ts and ts and ts <= prev_ts:
        continue
    kept.append(line)
last = prev_ts
tail = data[-6000:].decode("utf-8", "replace")
for line in tail.splitlines():
    ts = stamp(line)
    if ts:
        last = ts
Path(offset_path).write_text(f"{len(data)} {last}".rstrip() + "\n")
for i, line in enumerate(kept):
    if "AndroidRuntime" in line and "FATAL" in line:
        window = "\n".join(kept[i:i + 40])
        if "Process: com.leonxgp.guanyue" in window:
            sys.exit(0)
sys.exit(1)
PY
}

shot_if() {
  local name="$1" i
  shift
  for i in $(seq 1 12); do
    if app_crashed; then
      mark_fail "截图前观阅崩溃了 ($name)"
      capture "FAIL-$name" || true
      printf 'FAIL %s\n' "$name" >>"$OUT/checks.txt"
      return 1
    fi
    if splash_only; then
      sleep 0.45
      continue
    fi
    if screen_ok "$@"; then
      capture "$name" || return 1
      printf 'PASS %s\n' "$name" >>"$OUT/checks.txt"
      log "ok $name"
      return 0
    fi
    sleep 0.35
  done
  mark_fail "屏幕对不上 $name"
  capture "FAIL-$name" || true
  printf 'FAIL %s\n' "$name" >>"$OUT/checks.txt"
  return 1
}

press_shot() {
  local needle="$1" name="$2" xy x y
  shift 2
  xy=$(find_xy "$needle") || { mark_fail "按压找不到 $needle ($name)"; printf 'FAIL %s\n' "$name" >>"$OUT/checks.txt"; return 1; }
  read -r x y <<<"$xy"
  adb shell input motionevent DOWN "$x" "$y" >/dev/null || mark_fail "motionevent DOWN 失败 $name"
  sleep 0.45
  if screen_ok "$@"; then
    capture "$name" || true
    printf 'PASS %s\n' "$name" >>"$OUT/checks.txt"
    log "ok $name"
    adb shell input motionevent UP "$x" "$y" >/dev/null || true
    sleep 0.4
    return 0
  fi
  mark_fail "屏幕对不上 $name"
  capture "FAIL-$name" || true
  printf 'FAIL %s\n' "$name" >>"$OUT/checks.txt"
  adb shell input motionevent UP "$x" "$y" >/dev/null || true
  sleep 0.4
  return 1
}

theme_suffix() {
  case "$1" in
    light) printf 'light' ;;
    dark) printf 'dark' ;;
    forcedark) printf 'light-forcedark' ;;
    *) printf '%s' "$1" ;;
  esac
}

FORCE_DARK_STATE=0
ADB_ROOTED=0
CONTROL_PKG=com.leonxgp.forcedarkcontrol
APP_APK=""

# adb root 之后偶发「Invalid packageName」，am start 一直返回 -92。包不在就再装一次。
reinstall_if_missing() {
  local pkg="$1" apk="$2"
  if adb shell pm path "$pkg" >/dev/null 2>&1; then
    return 0
  fi
  if [[ -z "$apk" || ! -f "$apk" ]]; then
    return 1
  fi
  log "重新安装 $pkg"
  adb install -r -d "$apk" >>"$OUT/steps.log" 2>&1 || return 1
  adb shell pm path "$pkg" >/dev/null 2>&1
}

wait_boot() {
  adb wait-for-device
  local i ready
  for i in $(seq 1 40); do
    ready=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
    if [[ "$ready" == "1" ]]; then
      return 0
    fi
    sleep 2
  done
  return 1
}

ensure_root() {
  if adb shell id 2>/dev/null | tr -d '\r' | grep -q 'uid=0'; then
    ADB_ROOTED=1
    return 0
  fi
  adb root
  adb wait-for-device
  local i
  for i in $(seq 1 30); do
    if adb shell id 2>/dev/null | tr -d '\r' | grep -q 'uid=0'; then
      ADB_ROOTED=1
      return 0
    fi
    sleep 1
  done
  mark_fail "adb root 后没有拿到 root"
  return 1
}

restart_logcat() {
  if [[ -f "$OUT/logcat.pid" ]]; then
    kill "$(cat "$OUT/logcat.pid")" >/dev/null 2>&1 || true
    wait "$(cat "$OUT/logcat.pid")" 2>/dev/null || true
    rm -f "$OUT/logcat.pid"
  fi
  ensure_logcat
}

enter_demo() {
  # 只锁时钟、电量和通知。network / mobile（带 subscriptionId）会让 SystemUI 崩溃并弹出 ANR。
  adb shell settings put global sysui_demo_allowed 1
  adb shell am broadcast -a com.android.systemui.demo -e command enter >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 1200 >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command battery -e plugged false -e level 100 >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false >/dev/null
  sleep 0.4
}

shot_control() {
  local name="$1" i
  adb shell am force-stop "$CONTROL_PKG" || true
  if ! start_activity "$CONTROL_PKG/.MainActivity"; then
    mark_fail "对照应用没有打开 ($name)"
    capture "FAIL-$name" || true
    return 1
  fi
  for i in $(seq 1 20); do
    refresh_ui || true
    # 开机后 System UI 的 ANR 会盖住对照页。先关掉再认 CONTROL。
    dismiss_anr
    if splash_only; then
      sleep 0.4
      continue
    fi
    if screen_ok -q "CONTROL"; then
      capture "$name" || return 1
      if frame_is_blank "$OUT/$name.png"; then
        rm -f "$OUT/$name.png"
        log "对照画面近黑，继续等 ($name)"
        sleep 0.4
        continue
      fi
      adb shell am force-stop "$CONTROL_PKG" || true
      return 0
    fi
    sleep 0.4
  done
  mark_fail "对照应用没有出现 CONTROL ($name)"
  capture "FAIL-$name" || true
  return 1
}

set_night() {
  local want="$1" got
  if ! adb shell cmd uimode night "$want"; then
    return 1
  fi
  got=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' || true)
  printf '%s\n' "$got" | grep -qi "$want"
}

apply_font_scale() {
  local want="$1" group="$2" got cfg i ok=0
  if ! adb shell settings put system font_scale "$want"; then
    mark_fail "设置 font_scale=$want 失败"
    return 1
  fi
  got=$(adb shell settings get system font_scale 2>/dev/null | tr -d '\r' || true)
  if ! python3 - "$got" "$want" <<'PY'
import sys
try:
    sys.exit(0 if abs(float(sys.argv[1]) - float(sys.argv[2])) < 0.01 else 1)
except ValueError:
    sys.exit(1)
PY
  then
    mark_fail "font_scale 读回是 ${got:-空}，期望 $want"
    return 1
  fi
  for i in $(seq 1 20); do
    # API 34 没有 fontScale= 这个标签。字号是 mGlobalConfiguration={1.0 …} 里的第一个数。
    # settings get system font_scale 已经在上面交叉核对过。
    dump=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' || true)
    cfg=$(printf '%s\n' "$dump" | sed -n 's/.*mGlobalConfiguration={\([0-9.][0-9.]*\).*/\1/p' | head -1 || true)
    if [[ -z "$cfg" ]]; then
      cfg=$(printf '%s\n' "$dump" | sed -n 's/.*fontScale=\([0-9.][0-9.]*\).*/\1/p' | head -1 || true)
    fi
    if python3 - "$cfg" "$want" <<'PY'
import sys
try:
    sys.exit(0 if abs(float(sys.argv[1]) - float(sys.argv[2])) < 0.01 else 1)
except ValueError:
    sys.exit(1)
PY
    then
      ok=1
      break
    fi
    sleep 0.4
  done
  if [[ "$ok" != 1 ]]; then
    mark_fail "dumpsys fontScale 不是 $want（${cfg:-空}）"
    return 1
  fi
  printf 'font_scale_%s: settings=%s dumpsys=%s\n' "$group" "$got" "$cfg" >>"$OUT/font-scales.txt"
  log "font_scale $group settings=$got dumpsys=$cfg"
  adb shell am force-stop "$PKG" || true
}

# 日志里最后一条 threadtime 时间戳（MM-DD HH:MM:SS.mmm）。
logcat_last_stamp() {
  python3 - "$OUT/logcat-full.txt" <<'PY'
import sys
from pathlib import Path
path = Path(sys.argv[1])
if not path.exists() or path.stat().st_size == 0:
    sys.exit(0)
data = path.read_bytes()[-12000:].decode("utf-8", "replace")
last = ""
for line in data.splitlines():
    if len(line) >= 18 and line[2] == "-" and line[5] == " ":
        last = line[:18]
print(last)
PY
}

ensure_logcat() {
  if [[ -f "$OUT/logcat.pid" ]] && kill -0 "$(cat "$OUT/logcat.pid")" 2>/dev/null; then
    return 0
  fi
  local since bumped
  since=$(logcat_last_stamp || true)
  if [[ -n "${since:-}" ]]; then
    # -T 含该时刻，加 1 毫秒，避免把同一行再写进文件，冷启动次数被数成 3 倍。
    bumped=$(python3 - "$since" <<'PY'
import sys
from datetime import datetime, timedelta
raw = sys.argv[1].strip()
try:
    t = datetime.strptime(raw, "%m-%d %H:%M:%S.%f") + timedelta(milliseconds=1)
except ValueError:
    print(raw)
else:
    print(t.strftime("%m-%d %H:%M:%S.%f")[:-3])
PY
)
    log "logcat 从 $bumped 接着读"
    adb logcat -v threadtime -T "$bumped" >>"$OUT/logcat-full.txt" &
  else
    adb logcat -v threadtime >>"$OUT/logcat-full.txt" &
  fi
  echo $! >"$OUT/logcat.pid"
  log "logcat 流已重新接上"
}

# $1 旧的 system_server pid，$2 重启前设备时间（MM-DD HH:MM:SS.mmm）。
# 先等新进程，再等 sys.boot_completed=1，并且 logcat 里出现这次重启之后的 Boot is finished。
wait_system_server() {
  local old_pid="$1" since="${2:-}" i new_pid boot finished
  adb wait-for-device
  for i in $(seq 1 90); do
    new_pid=$(adb shell pidof system_server 2>/dev/null | tr -d '\r' || true)
    boot=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
    finished=0
    if [[ -n "$since" ]]; then
      # 只认重启之后的那一行。缓冲里更早的 Boot is finished 是上一次开机留下的。
      boot_line=$(timeout 8 adb logcat -d -t 4000 -v threadtime 2>/dev/null | tr -d '\r' | grep "Boot is finished" | tail -1 || true)
      boot_ts=${boot_line:0:18}
      if [[ -n "$boot_ts" && "$boot_ts" > "$since" ]]; then
        finished=1
      fi
    fi
    if [[ -n "$new_pid" && "$new_pid" != "$old_pid" && "$boot" == "1" && "$finished" == 1 ]] \
      && adb shell pm path android >/dev/null 2>&1; then
      log "开机完成 system_server=$new_pid boot_completed=1"
      return 0
    fi
    if (( i % 5 == 0 )); then
      log "还在等开机 pid=${new_pid:-无} boot=${boot:-空} finished=$finished"
    fi
    sleep 2
  done
  return 1
}

set_force_dark() {
  local want="$1" got expect old_pid since
  if [[ "$FORCE_DARK_STATE" == "$want" ]]; then
    return 0
  fi
  ensure_root || return 1
  if [[ "$want" == "1" ]]; then
    expect=true
  else
    expect=false
  fi
  if ! adb shell setprop debug.hwui.force_dark "$expect"; then
    mark_fail "设置 force_dark=$expect 失败"
    return 1
  fi
  old_pid=$(adb shell pidof system_server 2>/dev/null | tr -d '\r' || true)
  since=$(adb shell date '+%m-%d %H:%M:%S.000' 2>/dev/null | tr -d '\r' || true)
  log "重启 zygote 使 force_dark=$expect（设备时间 ${since:-未知}）"
  if ! adb shell setprop ctl.restart zygote; then
    mark_fail "重启 zygote 失败"
    return 1
  fi
  if ! wait_system_server "$old_pid" "$since"; then
    mark_fail "zygote 重启后开机没有完成"
    return 1
  fi
  ensure_root || return 1
  adb shell settings put global hide_error_dialogs 1 || true
  wait_user_packages || return 1
  got=$(adb shell getprop debug.hwui.force_dark | tr -d '\r')
  if [[ "$got" != "$expect" ]]; then
    mark_fail "force_dark 属性没有生效（期望 $expect，得到 ${got:-空}）"
    return 1
  fi
  log "force_dark=$got"
  adb shell wm size 1080x2400
  adb shell wm density 420
  enter_demo
  if [[ -f "$OUT/logcat.pid" ]]; then
    restart_logcat
  fi
  FORCE_DARK_STATE=$want
}

cold_start() {
  local mode="$1" i
  if [[ "$mode" == "forcedark" ]]; then
    # Android 14 只在系统已经是深色时才强制反色。属性生效之后再切，zygote 重启会把之前的模式冲掉。
    set_force_dark 1 || return 1
    if ! set_night yes; then
      mark_fail "强制深色需要系统深色，但没切过去"
      return 1
    fi
    shot_control "control-forcedark" || return 1
  else
    set_force_dark 0 || return 1
    if [[ "$mode" == "dark" ]]; then
      set_night yes || mark_fail "没切到深色模式"
    else
      set_night no || mark_fail "没切回浅色模式"
    fi
  fi
  printf '%s\n' "$mode" >>"$OUT/cold-start-order.txt"
  adb shell log -t GuanyueSmoke "COLD_START $mode" || true
  adb shell am force-stop "$PKG" || true
  sleep 0.4
  if ! start_activity "$ACT"; then
    mark_fail "冷启动没有拉起进程 ($mode)"
    capture "FAIL-boot-$(theme_suffix "$mode")" || true
    return 1
  fi
  # 慢的冷启动要到 30 秒才出首帧。这里用墙钟 60 秒，不按轮数折算。
  local start_ms now_ms waited
  start_ms=$(date +%s%3N)
  while true; do
    now_ms=$(date +%s%3N)
    waited=$(( now_ms - start_ms ))
    if (( waited >= 60000 )); then
      break
    fi
    if app_crashed; then
      mark_fail "冷启动日志里观阅崩溃了 ($mode)"
      capture "FAIL-boot-$(theme_suffix "$mode")" || true
      printf 'cold_start_wait_%s: %s ms crash\n' "$mode" "$waited" >>"$OUT/cold-start-waits.txt"
      return 1
    fi
    if splash_only; then
      sleep 0.45
      continue
    fi
    dismiss_anr
    if screen_ok -q "我的作品" || screen_ok -q "添加作品"; then
      printf 'cold_start_wait_%s: %s ms\n' "$mode" "$waited" >>"$OUT/cold-start-waits.txt"
      log "冷启动等到首页 $mode ${waited}ms"
      return 0
    fi
    sleep 0.45
  done
  printf 'cold_start_wait_%s: %s ms timeout\n' "$mode" "$waited" >>"$OUT/cold-start-waits.txt"
  mark_fail "冷启动后没等到首页 ($mode)"
  capture "FAIL-boot-$(theme_suffix "$mode")" || true
  return 1
}

back_key() {
  adb shell input keyevent 4 >/dev/null || true
  sleep 0.5
}

skip_step() {
  local name="$1"
  printf 'SKIP %s 跳过（前置失败）\n' "$name" >>"$OUT/checks.txt"
  log "跳过（前置失败） $name"
}

# 详情页的无障碍标识是「作品操作」。长按「添加记录」会打开记录页且键盘开着，
# 第一次返回只收键盘。先截键盘还在的记录页，再仅在 mInputShown 时收键盘，然后返回。
leave_record_to_detail() {
  local suffix="$1" shot_name="${2:-}" i
  for i in 1 2 3 4 5 6 7 8; do
    if screen_ok -q "保存记录"; then
      break
    fi
    if screen_ok -q "作品操作" "记录足迹" "!保存记录" "!放弃修改？"; then
      return 0
    fi
    sleep 0.25
  done
  if ! screen_ok -q "保存记录"; then
    mark_fail "不在记录页，也没在详情 ($suffix)"
    capture "FAIL-leave-record-${suffix}" || true
    return 1
  fi
  if [[ -n "$shot_name" ]]; then
    if ! wait_keyboard; then
      mark_fail "记录页键盘没有弹起 ($suffix)"
      capture "FAIL-${shot_name}-keyboard" || true
    fi
    shot_if "$shot_name" "保存记录" "写一句话" || true
    note_button_gap "保存记录" "$suffix" record
  fi
  # 和 leave_edit 一样：先按 mInputShown 收键盘，再发返回。键盘还在时第一次返回只收键盘。
  hide_keyboard
  if screen_ok -q "放弃修改？"; then
    shot_if "record-${suffix}-discard" "放弃修改？" "继续编辑" "放弃" || true
    tap "放弃" || { mark_fail "没能点放弃 ($suffix)"; capture "FAIL-record-${suffix}-discard" || true; return 1; }
    sleep 0.45
  elif screen_ok -q "保存记录"; then
    back_key
    if screen_ok -q "放弃修改？"; then
      shot_if "record-${suffix}-discard" "放弃修改？" "继续编辑" "放弃" || true
      tap "放弃" || { mark_fail "没能点放弃 ($suffix)"; capture "FAIL-record-${suffix}-discard" || true; return 1; }
      sleep 0.45
    fi
  fi
  if ! wait_screen 12 "作品操作" "记录足迹" "添加记录" "!保存记录" "!放弃修改？"; then
    mark_fail "返回后没有回到详情 ($suffix)"
    capture "FAIL-leave-record-${suffix}" || true
    return 1
  fi
  log "回到详情 $suffix"
}

fill_title() {
  tap_desc "作品名称，必填" || tap "例如：葬送的芙莉莲" || true
  adb shell input text 'Frieren' || { mark_fail "输入作品名失败"; return 1; }
  sleep 0.3
  hide_keyboard
  tap "给喜欢的故事，留一个位置。" || true
  sleep 0.3
}

open_type_menu() {
  hide_keyboard
  tap_desc "作品类型，必选" || { mark_fail "点不开作品类型字段"; return 1; }
  sleep 0.4
  wait_screen 8 "漫画" "电影" "剧集"
}

fail_open_add() {
  local tag="$1" why="$2"
  mark_fail "$why ($tag)"
  screen_ok "添加作品" "作品名称" "创建作品" || true
  capture "FAIL-open-add-$tag" || true
  return 1
}

# 添加页一打开就聚焦名称，键盘还在。不收键盘，直接等「创建作品」出现并可点。
open_add() {
  local tag="${1:-add}" i j
  for i in 1 2 3; do
    if screen_ok -q "添加作品" "作品名称"; then
      if ! wait_keyboard; then
        fail_open_add "$tag" "添加页键盘没有弹起"
        return 1
      fi
      for j in 1 2 3 4 5 6 7 8; do
        if screen_ok -q "创建作品"; then
          note_button_gap "创建作品" "$tag" create
          return 0
        fi
        sleep 0.4
      done
      fail_open_add "$tag" "键盘弹起后看不见创建作品"
      return 1
    fi
    tap "添加作品" || true
    sleep 0.8
  done
  fail_open_add "$tag" "打不开添加作品"
  return 1
}

# 下拉是 Modal，返回先关菜单；键盘还在时下一次返回只收键盘。
# 确认框已经在屏幕上之后不再发任何按键，否则 ESC 会把它关掉。
reach_discard() {
  local i
  if screen_ok -q "放弃修改？"; then
    return 0
  fi
  hide_keyboard
  for i in 1 2 3 4; do
    if screen_ok -q "放弃修改？"; then
      return 0
    fi
    back_key
    if screen_ok -q "放弃修改？"; then
      return 0
    fi
    hide_keyboard
  done
  return 1
}

shoot_form() {
  local suffix="$1"
  shot_if "add-${suffix}" "添加作品" "作品名称" "给喜欢的故事，留一个位置。" "创建作品" || return 1
  fill_title || return 1
  if ! wait_screen 8 "Frieren" "请选择类型"; then
    mark_fail "作品名没有写进输入框 ($suffix)"
    capture "FAIL-add-${suffix}-named" || true
    return 1
  fi
  if ! open_type_menu; then
    capture "FAIL-add-${suffix}-dropdown" || true
    printf 'FAIL %s\n' "add-${suffix}-dropdown" >>"$OUT/checks.txt"
    return 1
  fi
  shot_if "add-${suffix}-dropdown" "漫画" "电影" "剧集" || return 1
  tap "电影" || { mark_fail "选不了电影 ($suffix)"; return 1; }
  sleep 0.4
  if ! open_type_menu; then
    capture "FAIL-add-${suffix}-dropdown-selected" || true
    printf 'FAIL %s\n' "add-${suffix}-dropdown-selected" >>"$OUT/checks.txt"
    return 1
  fi
  shot_if "add-${suffix}-dropdown-selected" "漫画" "电影" "剧集" || return 1
  if ! reach_discard; then
    mark_fail "没有出现放弃修改 ($suffix)"
  fi
  shot_if "add-${suffix}-discard" "放弃修改？" "继续编辑" "放弃" || return 1
}

shoot_record() {
  local suffix="$1"
  if ! tap "添加记录"; then
    mark_fail "点不开添加记录 ($suffix)"
    return 1
  fi
  if ! wait_keyboard; then
    mark_fail "记录页键盘没有弹起 ($suffix)"
    capture "FAIL-record-${suffix}-keyboard" || true
    return 1
  fi
  if ! screen_ok -q "保存记录"; then
    mark_fail "记录页键盘弹起后看不见保存记录 ($suffix)"
    capture "FAIL-record-${suffix}-keyboard" || true
    return 1
  fi
  note_button_gap "保存记录" "$suffix-again" record
  shot_if "record-${suffix}" "保存记录" "写一句话" || return 1
  if [[ ! -f "$OUT/record-saved" ]]; then
    tap_desc "写一句话，选填" || true
    adb shell input text 'SmokeNote' || { mark_fail "输入记录失败 ($suffix)"; return 1; }
    sleep 0.2
    hide_keyboard
    tap "保存记录" || { mark_fail "没能保存记录 ($suffix)"; return 1; }
    if ! wait_screen 15 "Frieren" "记录足迹" "添加记录"; then
      mark_fail "保存后没有回到详情 ($suffix)"
      return 1
    fi
    : >"$OUT/record-saved"
    return 0
  fi
  leave_record_to_detail "$suffix" || return 1
}

leave_edit() {
  local i
  for i in 1 2 3 4; do
    if screen_ok -q "放弃修改？"; then
      tap "放弃" || true
      sleep 0.3
      continue
    fi
    if screen_ok -q "记录足迹" && ! screen_ok -q "保存"; then
      return 0
    fi
    hide_keyboard
    back_key
  done
}

# 编辑页不自动聚焦。点名称把键盘叫出来，再确认「保存」看得见，并截一张键盘还在的图。
shoot_edit_keyboard() {
  local suffix="$1"
  tap "作品操作" || { mark_fail "编辑前点不开作品操作 ($suffix)"; return 1; }
  sleep 0.3
  tap "编辑作品" || { mark_fail "点不开编辑作品 ($suffix)"; leave_edit; return 1; }
  sleep 0.4
  tap_desc "作品名称，必填" || tap "作品名称" || true
  sleep 0.3
  if ! wait_keyboard; then
    mark_fail "编辑页键盘没有弹起 ($suffix)"
    capture "FAIL-edit-${suffix}-keyboard" || true
    leave_edit
    return 1
  fi
  if ! screen_ok -q "保存"; then
    mark_fail "编辑页键盘弹起后看不见保存 ($suffix)"
    capture "FAIL-edit-${suffix}-keyboard" || true
    leave_edit
    return 1
  fi
  note_button_gap "保存" "$suffix" save
  shot_if "edit-${suffix}-keyboard" "编辑作品" "保存" || { leave_edit; return 1; }
  leave_edit
}

shoot_detail() {
  local suffix="$1"
  if ! wait_screen 16 "Frieren" "记录足迹" "添加记录" "作品操作"; then
    mark_fail "详情没打开 ($suffix)"
    capture "FAIL-detail-${suffix}" || true
    printf 'FAIL %s\n' "detail-${suffix}" >>"$OUT/checks.txt"
    return 1
  fi
  : >"$OUT/work-created"
  shot_if "detail-${suffix}" "Frieren" "记录足迹" "添加记录" "!给喜欢的故事，留一个位置。" || return 1
  shoot_edit_keyboard "$suffix" || mark_fail "编辑页键盘流程中断 ($suffix)"
  wait_screen 8 "Frieren" "记录足迹" "添加记录" || true
  press_shot "添加记录" "detail-${suffix}-pressed" "Frieren" "记录足迹" "添加记录" || mark_fail "没截到主按钮按压 ($suffix)"
  leave_record_to_detail "$suffix" "record-${suffix}" || true
  wait_screen 8 "作品操作" "记录足迹" "添加记录" || true
  tap "作品操作" || mark_fail "点不开作品操作 ($suffix)"
  shot_if "detail-${suffix}-actions" "编辑作品" "删除作品" || mark_fail "作品操作菜单不对 ($suffix)"
  tap "删除作品" || mark_fail "点不开删除作品 ($suffix)"
  # SPEC §6.3：N>0 时正文带「将同时删除这部作品的 N 条记录」，句号可有可无。
  shot_if "detail-${suffix}-delete" "substr:删除后无法恢复" "删除" "取消" "!放弃修改？" || mark_fail "删除确认框不对 ($suffix)"
  tap "取消" || true
  sleep 0.3
  shoot_record "$suffix" || mark_fail "记录页流程中断 ($suffix)"
  back_key
}

# 首页排序、时间线筛选都是单选面板。拍完用返回关掉，避免挡住后面的「更多」。
shoot_sort_sheet() {
  local suffix="$1"
  if ! screen_ok -q "我的作品"; then
    mark_fail "不在首页，拍不了排序 ($suffix)"
    return 1
  fi
  tap_desc "调整：排序" || { mark_fail "点不开排序 ($suffix)"; return 1; }
  shot_if "home-${suffix}-sort" "排序" "最近记录" "最近添加" "名称" || mark_fail "排序单选不对 ($suffix)"
  back_key
  wait_screen 8 "我的作品" "!排序" || true
}

shoot_filter_sheet() {
  local suffix="$1"
  if ! screen_ok -q "时间线"; then
    mark_fail "不在时间线，拍不了筛选 ($suffix)"
    return 1
  fi
  tap_desc "调整：类型筛选" || { mark_fail "点不开筛选 ($suffix)"; return 1; }
  shot_if "timeline-${suffix}-filter" "只看这类记录" "全部" "漫画" "电影" "剧集" || mark_fail "筛选单选不对 ($suffix)"
  back_key
  wait_screen 8 "时间线" "!只看这类记录" || true
}

shoot_rest() {
  local suffix="$1"
  if ! wait_screen 12 "我的作品" "Frieren" "!给喜欢的故事，留一个位置。"; then
    mark_fail "没回到首页 ($suffix)"
    capture "FAIL-home-${suffix}" || true
    printf 'FAIL %s\n' "home-${suffix}" >>"$OUT/checks.txt"
  else
    shot_if "home-${suffix}" "我的作品" "Frieren" "!给喜欢的故事，留一个位置。" || true
  fi
  press_shot "Frieren" "home-${suffix}-pressed" "我的作品" "Frieren" || mark_fail "没截到首页按压态 ($suffix)"
  if screen_ok -q "记录足迹"; then
    back_key
    wait_screen 8 "我的作品" "Frieren" || true
  fi
  shoot_sort_sheet "$suffix" || true
  tap "更多" || mark_fail "点不开更多 ($suffix)"
  shot_if "home-${suffix}-more" "数据与备份" || mark_fail "更多菜单不对 ($suffix)"
  press_shot "数据与备份" "home-${suffix}-more-pressed" "数据与备份" || mark_fail "没截到菜单按压 ($suffix)"
  if screen_ok -q "保存在这台手机"; then
    back_key
  else
    back_key
  fi
  wait_screen 8 "我的作品" || true
  tap "时间线" || mark_fail "点不开时间线 ($suffix)"
  # 插图记录更新，会排在 SmokeNote 前面，扁列表先看不见它。
  local try
  for try in 1 2 3 4 5 6 7 8; do
    if screen_ok -q "SmokeNote"; then
      break
    fi
    adb shell input swipe 540 1800 540 900 280 || true
    sleep 0.35
  done
  if ! screen_ok -q "SmokeNote"; then
    mark_fail "时间线没有刚保存的记录 ($suffix)"
    capture "FAIL-timeline-${suffix}" || true
    printf 'FAIL %s\n' "timeline-${suffix}" >>"$OUT/checks.txt"
  else
    shot_if "timeline-${suffix}" "时间线" "SmokeNote" "!把看过的日子" || true
  fi
  shoot_filter_sheet "$suffix" || true
  tap "更多" || mark_fail "时间线点不开更多 ($suffix)"
  # SPEC §3 / §11：P5「更多」菜单只有「数据与备份」。菜单窗口的 dump 不含页标题「时间线」。
  shot_if "timeline-${suffix}-more" "数据与备份" || mark_fail "时间线更多不对 ($suffix)"
  back_key
  tap "作品" || true
  wait_screen 8 "我的作品" || true
  tap "更多" || true
  if ! tap "数据与备份"; then
    mark_fail "进不了备份 ($suffix)"
  fi
  shot_if "backup-${suffix}" "保存在这台手机" || mark_fail "备份页没出现 ($suffix)"
  back_key
}

pass_create() {
  local suffix="$1"
  cold_start light || true
  open_add "$suffix" || return 1
  shoot_form "$suffix" || { mark_fail "添加页流程中断 ($suffix)"; return 1; }
  tap "继续编辑" || { mark_fail "没有继续编辑"; return 1; }
  sleep 0.4
  if ! wait_screen 8 "Frieren" "电影"; then
    mark_fail "继续编辑后类型没有选上"
    capture "FAIL-create-${suffix}" || true
    return 1
  fi
  tap_desc "作品名称，必填" || true
  sleep 0.3
  if ! wait_keyboard; then
    mark_fail "提交前键盘没有弹起"
    capture "FAIL-create-${suffix}" || true
    return 1
  fi
  if ! screen_ok -q "创建作品"; then
    mark_fail "键盘弹起后看不见创建作品"
    capture "FAIL-create-${suffix}" || true
    return 1
  fi
  note_button_gap "创建作品" "${suffix}-submit" create
  tap "创建作品" || { mark_fail "点不了创建作品"; capture "FAIL-create-${suffix}" || true; return 1; }
  shoot_detail "$suffix" || true
  shoot_rest "$suffix" || true
}

pass_existing() {
  local mode="$1" suffix="$2"
  if ! cold_start "$mode"; then
    if [[ "$mode" == "forcedark" ]]; then
      mark_fail "强制深色没有准备好，不再拍带 forcedark 的图"
      return 1
    fi
  fi
  open_add "$suffix" || return 1
  shoot_form "$suffix" || { mark_fail "添加页流程中断 ($suffix)"; return 1; }
  tap "放弃" || { mark_fail "没能放弃填写 ($suffix)"; return 1; }
  sleep 0.4
  if ! wait_screen 10 "我的作品" "Frieren"; then
    mark_fail "放弃后没回到有作品的首页 ($suffix)"
    return 1
  fi
  tap "Frieren" || { mark_fail "进不了详情 ($suffix)"; return 1; }
  shoot_detail "$suffix" || true
  shoot_rest "$suffix" || true
}

close_form() {
  local i
  for i in 1 2 3 4; do
    if screen_ok -q "我的作品" && ! screen_ok -q "创建作品" && ! screen_ok -q "放弃修改？"; then
      return 0
    fi
    if screen_ok -q "放弃修改？"; then
      tap "放弃" || true
      sleep 0.4
      continue
    fi
    hide_keyboard
    back_key
  done
}

shoot_delete_confirm() {
  local name="$1"
  tap "作品操作" || { mark_fail "$name 点不开作品操作"; return 1; }
  tap "删除作品" || { mark_fail "$name 点不开删除作品"; return 1; }
  shot_if "$name" "substr:删除后无法恢复" "删除" "取消" "!放弃修改？" || return 1
  tap "取消" || true
}

# 收起键盘后信纸是 7 行。写入 7 个短行再截图，用来看横线是否压在每行字下面。
# 作品没建成时不拍首页或别的画面，只把这一步标成跳过。
shoot_filled_paper() {
  local tag="$1" scale="$2" i
  if [[ ! -f "$OUT/work-created" ]]; then
    skip_step "record-paper-$tag"
    return 0
  fi
  set_night no || mark_fail "信纸截图没切回浅色"
  apply_font_scale "$scale" "paper-$tag" || return 1
  if ! cold_start light; then
    mark_fail "信纸 $tag 冷启动失败"
    return 1
  fi
  if ! wait_screen 16 "我的作品" "Frieren"; then
    mark_fail "信纸 $tag 首页没有作品"
    capture "FAIL-record-paper-$tag" || true
    return 1
  fi
  tap "Frieren" || { mark_fail "信纸 $tag 进不了详情"; capture "FAIL-record-paper-$tag" || true; return 1; }
  if ! wait_screen 12 "添加记录" "记录足迹"; then
    mark_fail "信纸 $tag 详情没开"
    capture "FAIL-record-paper-$tag" || true
    return 1
  fi
  tap "添加记录" || { mark_fail "信纸 $tag 点不开记录"; capture "FAIL-record-paper-$tag" || true; return 1; }
  if ! wait_screen 12 "保存记录" "写一句话"; then
    mark_fail "信纸 $tag 记录页没开"
    capture "FAIL-record-paper-$tag" || true
    return 1
  fi
  tap_desc "写一句话，选填" || true
  sleep 0.2
  for i in 1 2 3 4 5 6 7; do
    adb shell input text "$i" || { mark_fail "信纸 $tag 输入失败"; capture "FAIL-record-paper-$tag" || true; return 1; }
    if [[ "$i" != 7 ]]; then
      adb shell input keyevent 66 || true
      sleep 0.1
    fi
  done
  hide_keyboard
  sleep 0.4
  shot_if "record-paper-$tag" "保存记录" "写一句话" || mark_fail "信纸 $tag 截图不对"
  back_key
  if screen_ok -q "放弃修改？"; then
    tap "放弃" || true
    sleep 0.3
  fi
}

# 再存一条今年 10月15日（两位月、两位日）的记录，在 2× 下拍详情存根和时间线。
# 记录时间取保存当时的系统时间，所以先把时钟拨到 10月15日，拍完拨回去。
shoot_oct15_stub() {
  local suffix="$1" auto prev got
  auto=$(adb shell settings get global auto_time 2>/dev/null | tr -d '\r' || true)
  prev=$(adb shell date '+%m%d%H%M%Y.%S' 2>/dev/null | tr -d '\r' || true)
  adb shell settings put global auto_time 0 || true
  if ! adb shell date 101503242026.00 >/dev/null 2>&1; then
    mark_fail "拨不到 10月15日"
    adb shell date "$prev" >/dev/null 2>&1 || true
    if [[ "$auto" == "1" ]]; then adb shell settings put global auto_time 1 || true; fi
    return 1
  fi
  got=$(adb shell date '+%Y-%m-%d' 2>/dev/null | tr -d '\r' || true)
  if [[ "$got" != "2026-10-15" ]]; then
    mark_fail "时钟不是 2026-10-15（${got:-空}）"
    adb shell date "$prev" >/dev/null 2>&1 || true
    if [[ "$auto" == "1" ]]; then adb shell settings put global auto_time 1 || true; fi
    return 1
  fi
  tap "作品" || true
  wait_screen 8 "我的作品" "Frieren" || true
  if ! tap "Frieren"; then
    mark_fail "10月15日进不了详情"
  else
    wait_screen 12 "添加记录" "记录足迹" || true
    if tap "添加记录" && wait_screen 12 "保存记录" "写一句话"; then
      tap_desc "写一句话，选填" || true
      sleep 0.2
      adb shell input text 'Oct15' || mark_fail "10月15日没写上记录"
      sleep 0.2
      hide_keyboard
      tap "保存记录" || mark_fail "10月15日没能保存"
      if wait_screen 15 "Frieren" "substr:10月15日" "记录足迹"; then
        shot_if "detail-${suffix}-1015" "Frieren" "substr:10月15日" "记录足迹" || mark_fail "10月15日详情存根不对"
      else
        mark_fail "保存后详情没有 10月15日"
        capture "FAIL-detail-${suffix}-1015" || true
      fi
    else
      mark_fail "10月15日打不开记录页"
      capture "FAIL-detail-${suffix}-1015" || true
    fi
    back_key
    if screen_ok -q "放弃修改？"; then
      tap "放弃" || true
      sleep 0.3
    fi
  fi
  wait_screen 8 "我的作品" || true
  tap "时间线" || mark_fail "10月15日点不开时间线"
  shot_if "timeline-${suffix}-1015" "时间线" "substr:10月15日" || mark_fail "10月15日时间线不对"
  if ! adb shell date "$prev" >/dev/null 2>&1; then
    mark_fail "没能把时钟拨回去"
  fi
  if [[ "$auto" == "1" ]]; then
    adb shell settings put global auto_time 1 || true
  fi
}

shoot_font_pass() {
  local tag="$1" scale="$2"
  # font2x 和最大档都是 2.0，合并成这一组，文件名用 fontmax。
  set_night no || mark_fail "字号截图没切回浅色"
  apply_font_scale "$scale" "$tag" || return 1
  if ! cold_start light; then
    mark_fail "$tag 冷启动失败，不再拍这组图"
    return 1
  fi
  shot_if "home-light-${tag}" "我的作品" "Frieren" "!给喜欢的故事，留一个位置。" || mark_fail "${tag} 首页不对"
  shoot_sort_sheet "light-${tag}" || true
  open_add "light-${tag}" || return 1
  shot_if "add-light-${tag}" "添加作品" "作品名称" "创建作品" || mark_fail "${tag} 添加页不对"
  note_button_gap "创建作品" "light-${tag}" create
  if open_type_menu; then
    shot_if "add-light-${tag}-dropdown" "漫画" "电影" "剧集" || mark_fail "${tag} 下拉不对"
  else
    capture "FAIL-add-light-${tag}-dropdown" || true
    printf 'FAIL %s\n' "add-light-${tag}-dropdown" >>"$OUT/checks.txt"
    mark_fail "${tag} 下拉没出现"
  fi
  back_key
  tap_desc "作品名称，必填" || true
  adb shell input text 'Q' || mark_fail "${tag} 没能把添加页改脏"
  if ! reach_discard; then
    mark_fail "${tag} 没有出现放弃修改"
  fi
  shot_if "add-light-${tag}-discard" "放弃修改？" "继续编辑" "放弃" || mark_fail "${tag} 放弃框不对"
  tap "放弃" || close_form
  if ! wait_screen 8 "我的作品" "Frieren"; then
    mark_fail "${tag} 关添加页后不在首页"
  fi
  tap "Frieren" || { mark_fail "${tag} 进不了详情"; return 1; }
  shot_if "detail-light-${tag}" "Frieren" "记录足迹" "添加记录" || mark_fail "${tag} 详情不对"
  tap "作品操作" || mark_fail "${tag} 点不开作品操作"
  shot_if "detail-light-${tag}-actions" "编辑作品" "删除作品" || mark_fail "${tag} 作品操作不对"
  tap "编辑作品" || mark_fail "${tag} 点不开编辑作品"
  shot_if "edit-light-${tag}" "编辑作品" "保存" || mark_fail "${tag} 编辑页不对"
  back_key
  if screen_ok -q "放弃修改？"; then
    tap "放弃" || true
    sleep 0.3
  fi
  wait_screen 8 "作品操作" "记录足迹" "添加记录" || true
  tap "添加记录" || mark_fail "${tag} 点不开记录页"
  if ! wait_keyboard; then
    mark_fail "${tag} 记录页键盘没有弹起"
    capture "FAIL-record-light-${tag}-keyboard" || true
  fi
  shot_if "record-light-${tag}" "保存记录" "写一句话" || mark_fail "${tag} 记录页不对"
  note_button_gap "保存记录" "light-${tag}" record
  adb shell input text '1' || mark_fail "${tag} 没能把记录页改脏"
  leave_record_to_detail "light-${tag}" || true
  wait_screen 8 "作品操作" "记录足迹" "添加记录" || true
  back_key
  wait_screen 8 "我的作品" || true
  tap "更多" || mark_fail "${tag} 点不开更多"
  shot_if "home-light-${tag}-more" "数据与备份" || mark_fail "${tag} 更多菜单不对"
  if ! tap "数据与备份"; then
    mark_fail "${tag} 进不了备份"
  fi
  shot_if "backup-light-${tag}" "保存在这台手机" || mark_fail "${tag} 备份页不对"
  back_key
  wait_screen 8 "我的作品" || true
  tap "时间线" || mark_fail "${tag} 点不开时间线"
  # 2× 时前面的插图记录比一屏高，SmokeNote 在扁列表下面。标题在列表外，滑完还在。
  scroll_until 16 "SmokeNote" || true
  shot_if "timeline-light-${tag}" "时间线" "SmokeNote" || mark_fail "${tag} 时间线不对"
  shoot_filter_sheet "light-${tag}" || true
  shoot_oct15_stub "light-${tag}" || true
  tap "作品" || true
  wait_screen 8 "我的作品" || true
  tap "Frieren" || { mark_fail "${tag} 回不到详情"; return 1; }
  shoot_delete_confirm "confirm-delete-light-${tag}" || mark_fail "${tag} 删除确认框不对"
}

count_cold_starts() {
  python3 - "$OUT/logcat-full.txt" "$OUT/cold-start-order.txt" "$OUT/cold-starts.txt" <<'PY'
import sys
log_path, order_path, out_path = sys.argv[1:]
try:
    text = open(log_path, encoding="utf-8", errors="replace").read().splitlines()
except OSError:
    text = []
# 重连时如果同一行被再写一遍，按时间戳去掉，避免一次冷启动被数成三次。
deduped = []
seen = set()
for line in text:
    ts = line[:18] if len(line) >= 18 and line[2] == "-" and line[5] == " " else ""
    key = (ts, line[19:180] if ts else line[:180])
    if key in seen:
        continue
    seen.add(key)
    deduped.append(line)
text = deduped
try:
    order = [line.strip() for line in open(order_path, encoding="utf-8") if line.strip()]
except OSError:
    order = []
marks = []
for line in text:
    if "GuanyueSmoke" in line and "COLD_START " in line:
        mode = line.split("COLD_START ", 1)[1].strip().split()[0]
        marks.append(mode)
# 日志里的标记优先；缺了就用脚本自己记的顺序。
modes = marks or order
counts = []
if modes:
    chunks = []
    current = None
    buf = []
    seen = []
    for line in text:
        if "GuanyueSmoke" in line and "COLD_START " in line:
            if current is not None:
                chunks.append((current, buf))
            current = line.split("COLD_START ", 1)[1].strip().split()[0]
            buf = []
            seen.append(current)
        elif current is not None:
            buf.append(line)
    if current is not None:
        chunks.append((current, buf))
    if not chunks:
        chunks = [(mode, text) for mode in modes]
    def running_count(buf):
        # 同一次进程会把 Running "main" 打两遍。按 logcat 的 pid 去重，换了 pid 才另算一次。
        seen = set()
        extra = 0
        for line in buf:
            if 'Running "main"' not in line and "Running main" not in line:
                continue
            parts = line.split()
            pid = parts[2] if len(parts) >= 3 and parts[2].isdigit() else ""
            if pid:
                seen.add(pid)
            else:
                extra += 1
        return len(seen) + extra
    for mode, buf in chunks:
        counts.append((mode, running_count(buf)))
else:
    seen = set()
    extra = 0
    for line in text:
        if 'Running "main"' not in line and "Running main" not in line:
            continue
        parts = line.split()
        pid = parts[2] if len(parts) >= 3 and parts[2].isdigit() else ""
        if pid:
            seen.add(pid)
        else:
            extra += 1
    counts.append(("all", len(seen) + extra))
lines = [f"{mode} {n}" for mode, n in counts]
open(out_path, "w", encoding="utf-8").write("\n".join(lines) + ("\n" if lines else ""))
print("\n".join(lines))
PY
}

note_force_dark() {
  python3 - "$OUT" <<'PY'
import re, subprocess, sys
from pathlib import Path
out = Path(sys.argv[1])

def sh(args):
    return subprocess.run(args, check=False, capture_output=True, text=True).stdout

def bar_height(text, keys):
    for key in keys:
        for match in re.finditer(re.escape(key) + r".{0,220}?\[(\d+),(\d+)\]\[(\d+),(\d+)\]", text, re.S):
            height = abs(int(match.group(4)) - int(match.group(2)))
            if 20 <= height <= 240:
                return height
    return 0

def bars():
    text = sh(["adb", "shell", "dumpsys", "window"])
    top = bar_height(text, ("statusBars", "ITYPE_STATUS_BAR", "StatusBar"))
    bot = bar_height(text, ("navigationBars", "ITYPE_NAVIGATION_BAR", "NavigationBar"))
    return top, bot

def luma(path, top, bot):
    cmd = ["convert", str(path)]
    if top > 0:
        cmd += ["-gravity", "North", "-chop", f"0x{top}"]
    if bot > 0:
        cmd += ["-gravity", "South", "-chop", f"0x{bot}"]
    cmd += ["-colorspace", "Gray", "-format", "%[fx:mean]", "info:"]
    proc = subprocess.run(cmd, check=False, capture_output=True, text=True)
    if proc.returncode != 0 or not proc.stdout.strip():
        return None
    return float(proc.stdout.strip())

def inverted(a, b, top, bot):
    la, lb = luma(a, top, bot), luma(b, top, bot)
    if la is None or lb is None:
        return None, la, lb
    if min(la, lb) < 0.02:
        return "blank", la, lb
    base = max(la, lb, 0.05)
    changed = abs(la - lb) / base >= 0.12
    return changed, la, lb

top, bot = bars()
label = __import__("os").environ.get("SMOKE_LABEL", "")
NA_VC4 = "不适用（原生 Android 不对 automatic 主题强制反色）"
control = inverted(out / "control-light.png", out / "control-forcedark.png", top, bot)
# vc4 是 automatic 主题。night yes 下它走自己的深色主题，原生模拟器复现不了厂商强制反色。
# 不拿它的浅色图跟 forcedark 图比。fix 只跟自己的深色首页比，应当一致。
subject = None
if label != "vc4":
    subject = inverted(out / "home-dark.png", out / "home-light-forcedark.png", top, bot)

def word(value):
    if value == "blank":
        return "画面全黑"
    if value is None:
        return "无法对比"
    return "已反色" if value else "未反色"

fail = None
if control[0] == "blank" or (subject is not None and subject[0] == "blank"):
    verdict = "无法对比"
    fail = "强制深色画面全黑，不能当反色"
elif control[0] is not True:
    verdict = "不适用"
    fail = "对照没有反色"
elif label == "vc4":
    verdict = NA_VC4
elif subject[0] is False:
    verdict = "开关生效，被测应用未反色"
elif subject[0] is True:
    verdict = "fix 的 forcedark 和 dark 不一致"
    fail = verdict
else:
    verdict = "无法对比"
    fail = "fix 没有可比的深色首页"

lines = [
    f"force_dark_control: {word(control[0])}",
]
if label == "vc4":
    lines.append(f"force_dark_subject: {NA_VC4}")
else:
    lines.append(f"force_dark_subject_vs_dark: {word(subject[0])}")
if control[1] is not None and control[2] is not None:
    lines.append(f"force_dark_control_luma: {control[1]:.3f} -> {control[2]:.3f}")
if subject is not None and subject[1] is not None and subject[2] is not None:
    lines.append(f"force_dark_subject_luma: {subject[1]:.3f} -> {subject[2]:.3f}")
lines.append(f"force_dark_crop: top={top} bottom={bot}")
lines.append(f"force_dark: {verdict}")
if fail:
    lines.append(f"force_dark_fail: {fail}")
if control[0] is not True:
    checks = out / "checks.txt"
    if checks.exists():
        rewritten = []
        for line in checks.read_text(encoding="utf-8").splitlines():
            if line.startswith("PASS ") and "forcedark" in line:
                rewritten.append("NA " + line[5:])
            else:
                rewritten.append(line)
        checks.write_text("\n".join(rewritten) + ("\n" if rewritten else ""), encoding="utf-8")
text = "\n".join(lines) + "\n"
(out / "force-dark.txt").write_text(text, encoding="utf-8")
print(text, end="")
PY
  if [[ -f "$OUT/force-dark.txt" ]]; then
    cat "$OUT/force-dark.txt" >>"$OUT/steps.log"
    local why
    why=$(grep '^force_dark_fail:' "$OUT/force-dark.txt" | head -1 || true)
    if [[ -n "$why" ]]; then
      mark_fail "${why#force_dark_fail: }"
    fi
  fi
}

finish_logcat() {
  if [[ -f "$OUT/logcat.pid" ]]; then
    kill "$(cat "$OUT/logcat.pid")" >/dev/null 2>&1 || true
    sleep 1
  fi
  if [[ ! -s "$OUT/logcat-full.txt" ]]; then
    mark_fail "logcat 没有持续写入"
  fi
  grep -E 'com\.leonxgp\.guanyue|AndroidRuntime|JavascriptException|GuanyueSmoke|Running ' "$OUT/logcat-full.txt" >"$OUT/logcat.txt" || true
  if ! python3 - "$OUT/logcat-full.txt" <<'PY'
import sys
lines = open(sys.argv[1], encoding="utf-8", errors="replace").read().splitlines()
for i, line in enumerate(lines):
    if "AndroidRuntime" in line and "FATAL" in line:
        window = "\n".join(lines[i:i + 40])
        if "Process: com.leonxgp.guanyue" in window:
            sys.exit(1)
    if "JavascriptException" in line and ("com.leonxgp.guanyue" in line or "ReactNativeJS" in line):
        sys.exit(1)
sys.exit(0)
PY
  then
    mark_fail "logcat 出现本应用的 FATAL 或 JavascriptException"
  fi
  log "冷启动 Running main："
  count_cold_starts | tee -a "$OUT/steps.log" || true
  local mode n missing=0
  if [[ -f "$OUT/cold-starts.txt" ]]; then
    while read -r mode n; do
      [[ -z "${mode:-}" ]] && continue
      if [[ "${n:-0}" == "0" ]]; then
        missing=1
      fi
    done <"$OUT/cold-starts.txt"
  fi
  if [[ "$missing" == "1" ]]; then
    mark_fail "有冷启动没有记到 Running main"
  fi
  note_force_dark
  {
    echo "smoke_label: ${SMOKE_LABEL:-unknown}"
    if [[ -f "$OUT/force-dark.txt" ]]; then
      cat "$OUT/force-dark.txt"
    fi
    echo "cold_start_running_main:"
    if [[ -f "$OUT/cold-starts.txt" ]]; then
      sed 's/^/  /' "$OUT/cold-starts.txt"
    fi
    if [[ -f "$OUT/font-scales.txt" ]]; then
      echo "font_scale:"
      sed 's/^/  /' "$OUT/font-scales.txt"
    fi
    if [[ -f "$OUT/cold-start-waits.txt" ]]; then
      echo "cold_start_wait:"
      sed 's/^/  /' "$OUT/cold-start-waits.txt"
    fi
    if [[ -f "$OUT/button-gaps.txt" ]]; then
      echo "button_keyboard_gap:"
      sed 's/^/  /' "$OUT/button-gaps.txt"
    fi
    echo "boot_timing:"
    python3 - "$OUT/logcat-full.txt" <<'PY'
import re, sys
from datetime import datetime
from pathlib import Path
text = Path(sys.argv[1]).read_text(encoding="utf-8", errors="replace").splitlines() if Path(sys.argv[1]).exists() else []
ts_re = re.compile(r"^(\d\d-\d\d \d\d:\d\d:\d\d\.\d{3})")
def parse(line):
    m = ts_re.match(line)
    if not m:
        return None
    return datetime.strptime("2026-" + m.group(1), "%Y-%m-%d %H:%M:%S.%f")
rows = []
seen = set()
for line in text:
    t = parse(line)
    if t is None:
        continue
    key = (line[:23], line[30:160])
    if key in seen:
        continue
    seen.add(key)
    rows.append((t, line))
starts = [(t, line) for t, line in rows if "GuanyueSmoke" in line and "COLD_START " in line]
if not starts:
    print("  none")
for i, (ts, line) in enumerate(starts):
    mode = line.split("COLD_START ", 1)[1].strip().split()[0]
    end = starts[i + 1][0] if i + 1 < len(starts) else None
    window = [(t, l) for t, l in rows if t >= ts and (end is None or t < end)]
    proc = next((t for t, l in window if "Start proc" in l and "com.leonxgp.guanyue" in l), None)
    running = next((t for t, l in window if 'Running "main"' in l or "Running main" in l), None)
    displayed = next((t for t, l in window if "Displayed com.leonxgp.guanyue/.MainActivity" in l), None)
    def delta(a, b):
        if a is None or b is None:
            return "na"
        return f"{(b - a).total_seconds():.3f}s"
    print(f"  {mode} proc_to_running={delta(proc, running)} proc_to_displayed={delta(proc, displayed)}")
PY
  } >>"$OUT/meta.txt"
}

push_gallery() {
  local wide="$ROOT/.github/scripts/fixtures/wide-3000x2000.jpg"
  local tall="$ROOT/.github/scripts/fixtures/tall-800x1200.jpg"
  if [[ ! -f "$wide" || ! -f "$tall" ]]; then
    mark_fail "仓库里没有测试图"
    return 1
  fi
  adb shell mkdir -p /sdcard/DCIM/Camera >/dev/null 2>&1 || true
  adb push "$wide" /sdcard/DCIM/Camera/guanyue-wide.jpg >/dev/null || return 1
  adb push "$tall" /sdcard/DCIM/Camera/guanyue-tall.jpg >/dev/null || return 1
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/DCIM/Camera/guanyue-wide.jpg >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/DCIM/Camera/guanyue-tall.jpg >/dev/null 2>&1 || true
  sleep 1
}

focus_line() {
  adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 mCurrentFocus || true
}

# 「添加图片」在第二张缩略图下面，常常在「保存记录」挡住的区域之外。
# 只滑一次不够，而且滑的时候按钮可能还在屏外，uiautomator 不会把它写进 dump。
tap_add_image() {
  local try xy y
  for try in $(seq 1 8); do
    refresh_ui || return 1
    xy=$(python3 "$UI" "$DUMP" "添加图片" 2>/dev/null || true)
    if [[ -n "$xy" ]]; then
      y="${xy##* }"
      if [[ "$y" -ge 220 && "$y" -le 2160 ]]; then
        tap_xy "$xy"
        return 0
      fi
      if [[ "$y" -lt 220 ]]; then
        adb shell input swipe 280 900 280 1500 450 || true
      else
        adb shell input swipe 280 1500 280 700 450 || true
      fi
    else
      adb shell input swipe 280 1500 280 700 450 || true
    fi
    sleep 0.5
  done
  return 1
}

# 相册选择器有时和本应用在同一个任务里，mCurrentFocus 一直带着包名，
# 脚本看不见「离开再回来」。图已经回到记录页（出现「删除第 N 张」且选择器已关）就算选上了。
gallery_returned() {
  local want="$1"
  python3 "$UI" contains "$DUMP" "删除第 ${want} 张图片" "保存记录" >/dev/null 2>&1 || return 1
  python3 -c 'import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
open_picker = any("photopicker" in (node.attrib.get("package") or "") or (node.attrib.get("package") or "") == "com.google.android.providers.media.module" for node in root.iter("node"))
raise SystemExit(0 if open_picker else 1)' "$DUMP" && return 1
  return 0
}

pick_gallery_once() {
  local want="$1" i xy focus saw_other=0
  for i in $(seq 1 12); do
    sleep 0.45
    focus=$(focus_line)
    if [[ "$focus" != *"$PKG"* ]]; then
      saw_other=1
    fi
    if [[ "$saw_other" == 1 && "$focus" == *"$PKG"* ]]; then
      return 0
    fi
    refresh_ui || true
    if gallery_returned "$want"; then
      return 0
    fi
    # 第三张缩略图在保存按钮下面，dump 里没有「删除第 N 张」，但选择器已经关了。
    # 这时再点会点到表单，不要当成还在相册里。
    if python3 "$UI" contains "$DUMP" "保存记录" "substr:删除第" >/dev/null 2>&1 \
      && ! python3 -c 'import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
open_picker = any("photopicker" in (node.attrib.get("package") or "") or (node.attrib.get("package") or "") == "com.google.android.providers.media.module" for node in root.iter("node"))
raise SystemExit(0 if open_picker else 1)' "$DUMP"; then
      adb shell input swipe 540 1600 540 1000 360 || true
      sleep 0.4
      if gallery_returned "$want"; then
        return 0
      fi
      continue
    fi
    xy=$(python3 "$ROOT/.github/scripts/picker_tap.py" "$DUMP" "$i" 2>/dev/null || true)
    if [[ -n "$xy" ]]; then
      tap_xy "$xy"
    fi
  done
  return 1
}

add_image_record() {
  local note="$1" count="$2" i
  if ! tap "添加记录"; then
    mark_fail "点不开添加记录（$note）"
    return 1
  fi
  if ! wait_screen 12 "保存记录" "写一句话"; then
    mark_fail "记录页没打开（$note）"
    return 1
  fi
  tap_desc "写一句话，选填" || true
  sleep 0.2
  adb shell input text "$note" || { mark_fail "没写上 $note"; return 1; }
  hide_keyboard
  sleep 0.3
  for i in $(seq 1 "$count"); do
    if ! tap_add_image; then
      mark_fail "找不到添加图片（$note 第 $i 张）"
      capture "FAIL-picker-$note-$i" || true
      return 1
    fi
    if ! pick_gallery_once "$i"; then
      mark_fail "相册没选上（$note 第 $i 张）"
      capture "FAIL-picker-$note-$i" || true
      back_key || true
      return 1
    fi
  done
  hide_keyboard
  if [[ "$count" == 3 ]]; then
    local try
    for try in 1 2 3 4 5; do
      if screen_ok -q "上移" "下移" "添加图片"; then
        break
      fi
      adb shell input swipe 540 1700 540 900 280 || true
      sleep 0.35
    done
    shot_if "record-form-3-images" "上移" "下移" "添加图片" "substr:删除第" || mark_fail "三张图的记录表单不对"
  fi
  if ! tap "保存记录"; then
    mark_fail "没能保存 $note"
    return 1
  fi
  if ! wait_screen 18 "Frieren" "$note" "记录足迹"; then
    mark_fail "保存 $note 后详情没有这条记录"
    capture "FAIL-saved-$note" || true
    return 1
  fi
}

go_home() {
  local i
  for i in 1 2 3 4 5 6; do
    if screen_ok -q "我的作品" && ! screen_ok -q "保存记录" && ! screen_ok -q "放弃修改？" && ! screen_ok -q "复制文字"; then
      return 0
    fi
    if screen_ok -q "放弃修改？"; then
      tap "放弃" || true
      sleep 0.3
      continue
    fi
    if screen_ok -q "复制文字"; then
      tap "关闭" || back_key
      sleep 0.3
      continue
    fi
    # 时间线是底栏页。先按返回会直接退出应用，后面就点不到「作品」。
    if screen_ok -q "时间线" && ! screen_ok -q "我的作品"; then
      tap "作品" || true
      sleep 0.4
      continue
    fi
    hide_keyboard
    back_key
  done
  tap "作品" || true
  screen_ok -q "我的作品"
}

open_frieren() {
  go_home || true
  tap "作品" || true
  wait_screen 8 "我的作品" || true
  tap "Frieren" || return 1
  wait_screen 12 "记录足迹" "添加记录"
}

open_share_preview() {
  local suffix="$1"
  tap_desc "记录操作" || return 1
  sleep 0.4
  shot_if "entry-menu-${suffix}" "分享" "编辑" "删除" || mark_fail "记录菜单顺序不对 ($suffix)"
  tap "分享" || return 1
  if ! wait_screen 12 "分享预览" "复制文字" "关闭"; then
    mark_fail "分享预览没出现 ($suffix)"
    capture "FAIL-share-preview-${suffix}" || true
    return 1
  fi
  shot_if "share-preview-${suffix}" "分享预览" "分享" "复制文字" || return 1
  tap "关闭" || back_key
  sleep 0.3
}

shoot_v04_images() {
  push_gallery || return 1
  open_frieren || { mark_fail "插图流程进不了详情"; return 1; }
  add_image_record OnePic 1 || return 1
  add_image_record ThreePic 3 || return 1
  shot_if "detail-light-images" "Frieren" "OnePic" "ThreePic" "记录足迹" || mark_fail "浅色详情插图不对"
  back_key
  wait_screen 8 "我的作品" || true
  tap "时间线" || mark_fail "浅色插图进不了时间线"
  if ! wait_screen 12 "OnePic" "ThreePic"; then
    mark_fail "浅色时间线没有插图记录"
    capture "FAIL-timeline-light-images" || true
  else
    shot_if "timeline-light-images" "时间线" "OnePic" "ThreePic" || mark_fail "浅色时间线插图不对"
  fi
  open_frieren || return 1
  open_share_preview light || mark_fail "浅色分享预览没打开"
  go_home || true
}

shoot_v04_views() {
  local suffix="$1"
  open_frieren || { mark_fail "插图截图进不了详情 ($suffix)"; return 1; }
  if ! screen_ok -q "Frieren" "记录足迹"; then
    mark_fail "详情页头不对 ($suffix)"
    capture "FAIL-detail-${suffix}-images" || true
  elif ! screen_ok -q "OnePic"; then
    # 2× 时 Oct15 和三张图把 OnePic 顶出第一屏。作品名在列表里，滑下去后不会和 OnePic 同时留下。
    scroll_until 16 "OnePic" || true
    if screen_ok -q "OnePic"; then
      shot_if "detail-${suffix}-images" "OnePic" || mark_fail "详情插图不对 ($suffix)"
    else
      mark_fail "详情插图不对 ($suffix)"
      capture "FAIL-detail-${suffix}-images" || true
    fi
  else
    shot_if "detail-${suffix}-images" "Frieren" "记录足迹" "OnePic" || mark_fail "详情插图不对 ($suffix)"
  fi
  back_key
  wait_screen 8 "我的作品" || true
  tap "时间线" || { mark_fail "进不了时间线 ($suffix)"; return 1; }
  # 标题「时间线」在列表外。只滑到 OnePic 出现，不要固定滑一次把目标滑走。
  scroll_until 16 "OnePic" || true
  shot_if "timeline-${suffix}-images" "时间线" "OnePic" || mark_fail "时间线插图不对 ($suffix)"
  if [[ "$suffix" == "dark" ]]; then
    open_frieren || return 1
    open_share_preview dark || mark_fail "深色分享预览没打开"
  fi
  go_home || true
}

png_file() {
  python3 -c 'import sys; raise SystemExit(0 if open(sys.argv[1],"rb").read(8).startswith(b"\x89PNG\r\n\x1a\n") else 1)' "$1"
}

pull_share_png() {
  local dest="$OUT/share-long.png" uri rel
  rm -f "$dest"
  # 文件名是「观阅-分享-….png」，logcat 里的 URI 做了百分号编码。
  # 旧路径 cache/guanyue-share.png 不存在；cat 的报错写进文件后不能当成图。
  uri=$(adb logcat -d -t 8000 | tr -d '\r' | grep 'GuanyueSmoke SHARE_PNG' | tail -1 | sed 's/.*SHARE_PNG //')
  rel=$(python3 -c 'import sys, urllib.parse; uri=sys.argv[1]; path=urllib.parse.unquote(uri); print(path.split("/cache/",1)[-1] if "/cache/" in path else "")' "$uri" 2>/dev/null || true)
  if [[ -n "$rel" ]]; then
    adb exec-out run-as "$PKG" cat "cache/$rel" >"$dest" 2>/dev/null || true
    if png_file "$dest"; then
      return 0
    fi
  fi
  rm -f "$dest"
  rel=$(adb shell run-as "$PKG" ls cache 2>/dev/null | tr -d '\r' | grep '\.png$' | tail -1 || true)
  if [[ -n "$rel" ]]; then
    adb exec-out run-as "$PKG" cat "cache/$rel" >"$dest" 2>/dev/null || true
  fi
  png_file "$dest"
}

shoot_long_share() {
  local i
  open_frieren || return 1
  tap "添加记录" || return 1
  wait_screen 12 "保存记录" || return 1
  tap_desc "写一句话，选填" || true
  # 每行够长，即使回车没进输入框，按分享画布宽度折行也会超过 8 行。
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    adb shell input text "Line${i}xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" || true
    adb shell input keyevent 66 || true
  done
  hide_keyboard
  tap "保存记录" || return 1
  if ! wait_screen 18 "Frieren" "substr:Line1" "记录足迹"; then
    mark_fail "长正文没有保存"
    capture "FAIL-long-note" || true
    return 1
  fi
  tap_note_more "Line1" || { mark_fail "长正文那条没有点开记录操作"; capture "FAIL-long-note-more" || true; return 1; }
  tap "分享" || return 1
  if ! wait_screen 15 "分享预览" "全文见 App" "复制文字"; then
    mark_fail "长正文分享没有截断提示"
    capture "FAIL-share-long" || true
    return 1
  fi
  shot_if "share-preview-long" "分享预览" "全文见 App" "复制文字" "分享" || mark_fail "长正文预览不对"
  tap "分享" || { mark_fail "预览里点不了分享"; return 1; }
  sleep 1.6
  if ! pull_share_png; then
    mark_fail "没有拉到分享长图"
    return 1
  fi
  if python3 "$ROOT/.github/scripts/png_width.py" "$OUT/share-long.png" >>"$OUT/steps.log"; then
    printf 'PASS %s\n' "share-long-width-1080" >>"$OUT/checks.txt"
    log "分享长图宽 1080"
  else
    mark_fail "分享长图宽度不是 1080"
    printf 'FAIL %s\n' "share-long-width" >>"$OUT/checks.txt"
    return 1
  fi
  back_key
  sleep 0.4
  back_key
  go_home || true
}

# API 34 不允许把主存储根目录交给应用。警告还在时点 USE THIS FOLDER 没有用。
# 文件夹名字在不可点的 TextView 上，要点卡片。Download 同样被系统拒绝，先进 Documents。
saf_blocked() {
  python3 "$UI" contains "$DUMP" "substr:choose another folder" >/dev/null 2>&1
}

saf_open_allowed_dir() {
  tap_row "Documents" || tap_row "文档" || tap_row "Download" || tap_row "下载" || return 1
  sleep 0.45
}

saf_make_folder() {
  local xy
  refresh_ui || return 1
  xy=$(python3 "$UI" "$DUMP" "CREATE NEW FOLDER" 2>/dev/null || python3 "$UI" "$DUMP" "新建文件夹" 2>/dev/null || python3 "$UI" desc "$DUMP" "New folder" 2>/dev/null || true)
  if [[ -z "$xy" ]]; then
    return 1
  fi
  tap_xy "$xy"
  sleep 0.6
  adb shell input text 'GuanyueSmoke' || true
  sleep 0.3
  tap "OK" || tap "确定" || tap "CREATE" || tap "创建" || adb shell input keyevent 66 >/dev/null || true
  sleep 0.7
}

dump_has_picker() {
  python3 -c 'import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
raise SystemExit(0 if any((node.attrib.get("package") or "") == "com.google.android.documentsui" for node in root.iter("node")) else 1)' "$1"
}

picker_open() {
  dump_has_picker "$DUMP"
}

# 确认目录授权，并等到「备份已导出」。选中按钮后不要立刻返回，否则第二次乱点会把提示条拖没。
saf_export() {
  local label xy i tapped blocked_tries=0 blind_dir=0 focus
  for i in $(seq 1 24); do
    refresh_ui || return 1
    dismiss_anr
    # 提示条只有 4 秒。导出成功后设置页会留下「上次导出」，dump 来不及赶上提示条时认这个。
    if python3 "$UI" contains "$DUMP" "备份已导出" >/dev/null 2>&1 \
      || python3 "$UI" contains "$DUMP" "substr:上次导出" >/dev/null 2>&1; then
      return 0
    fi
    if ! picker_open; then
      # --windows 有时只写出状态栏，目录选择器的像素在、节点不在。
      # 焦点已经在 DocumentsUI 时，再抓当前窗口；还是没有，就按这台 1080x2400
      # 模拟器的格子点：先 Documents（根目录被系统拒绝），下一轮再点底部确认。
      focus=$(focus_line)
      if [[ "$focus" == *documentsui* ]]; then
        if adb shell uiautomator dump /sdcard/uidump-focus.xml >/dev/null 2>&1 \
          && adb pull /sdcard/uidump-focus.xml "$OUT/uidump-focus.xml" >/dev/null 2>&1 \
          && dump_has_picker "$OUT/uidump-focus.xml"; then
          cp "$OUT/uidump-focus.xml" "$DUMP"
          log "saf: 当前窗口 dump 补上了目录选择器"
        else
          if [[ "$blind_dir" -eq 0 ]]; then
            log "saf: dump 没有选择器，点 Documents"
            adb shell input tap 296 1216 >/dev/null || true
            blind_dir=1
            sleep 1.0
          else
            log "saf: dump 没有选择器，点确认文件夹"
            adb shell input tap 540 2274 >/dev/null || true
            sleep 0.8
          fi
          continue
        fi
      else
        sleep 0.45
        continue
      fi
    fi
    if saf_blocked; then
      # 选择器还没出现时的空等不计入这里，避免还没点进 Documents 就耗尽次数。
      blocked_tries=$((blocked_tries + 1))
      if [[ "$blocked_tries" -le 3 ]]; then
        saf_open_allowed_dir || true
      elif [[ "$blocked_tries" -eq 4 ]]; then
        saf_make_folder || saf_open_allowed_dir || true
      else
        tap_row "GuanyueSmoke" || saf_open_allowed_dir || true
      fi
      sleep 0.35
      continue
    fi
    tapped=0
    for label in "使用此文件夹" "USE THIS FOLDER" "ALLOW" "Allow" "允许"; do
      xy=$(python3 "$UI" "$DUMP" "$label" 2>/dev/null || true)
      if [[ -n "$xy" ]]; then
        tap_xy "$xy"
        tapped=1
        sleep 0.5
        break
      fi
    done
    if [[ "$tapped" == 0 ]]; then
      saf_open_allowed_dir || true
      sleep 0.35
    fi
  done
  return 1
}

shoot_backup_roundtrip() {
  go_home || true
  tap "更多" || { mark_fail "备份前进不了更多"; return 1; }
  tap "数据与备份" || { mark_fail "备份前进不了数据页"; return 1; }
  wait_screen 10 "导出备份" || { mark_fail "备份页没打开"; return 1; }
  tap "导出备份" || { mark_fail "点不了导出备份"; return 1; }
  sleep 1.2
  if ! saf_export; then
    mark_fail "没有看到备份已导出"
    capture "FAIL-backup-exported" || true
    back_key || true
    return 1
  fi
  # saf_export 已经确认导出成功。再按 shot_if 等 12 轮会把 4 秒提示条等没，并记成失败。
  refresh_ui || true
  capture "backup-exported" || true
  printf 'PASS %s\n' "backup-exported" >>"$OUT/checks.txt"
  log "ok backup-exported"
  log "清空应用数据后再恢复"
  adb shell pm clear "$PKG" >/dev/null
  sleep 0.6
  start_activity "$ACT" || { mark_fail "清空后没有启动"; return 1; }
  # 空库首页不渲染「更多」。时间线标题栏始终有「更多」，从那里进备份页。
  if ! wait_screen 24 "我的作品"; then
    mark_fail "清空后首页没出现"
    capture "FAIL-backup-home" || true
    return 1
  fi
  if ! screen_ok -q "更多"; then
    tap "时间线" || { mark_fail "清空后进不了时间线"; capture "FAIL-backup-home" || true; return 1; }
    if ! wait_screen 12 "时间线" "更多"; then
      mark_fail "清空后时间线没有更多"
      capture "FAIL-backup-home" || true
      return 1
    fi
  fi
  local nav
  for nav in 1 2 3 4 5; do
    tap "更多" || true
    sleep 0.35
    if tap "数据与备份"; then
      break
    fi
    back_key
    sleep 0.3
  done
  if ! wait_screen 10 "从备份恢复"; then
    mark_fail "清空后进不了备份页"
    capture "FAIL-backup-home" || true
    return 1
  fi
  tap "从备份恢复" || { mark_fail "清空后点不了从备份恢复"; capture "FAIL-backup-restore" || true; return 1; }
  sleep 1.2
  local i
  for i in 1 2 3 4 5 6; do
    if screen_ok -q "替换并恢复"; then
      break
    fi
    tap_row "Documents" || tap_row "文档" || tap_row "Download" || tap_row "下载" || true
    sleep 0.45
    tap_row "GuanyueSmoke" || true
    sleep 0.4
    tap_row "观阅" || true
    sleep 0.6
  done
  if ! wait_screen 14 "替换并恢复"; then
    mark_fail "没有打开恢复确认"
    capture "FAIL-backup-restore" || true
    return 1
  fi
  shot_if "backup-restore-confirm" "替换并恢复" "取消" || true
  tap "替换并恢复" || return 1
  if ! wait_screen 20 "Frieren"; then
    mark_fail "恢复后没有原来的作品"
    capture "FAIL-backup-restored" || true
    return 1
  fi
  go_home || true
  shot_if "home-restored" "我的作品" "Frieren" || mark_fail "恢复后首页不对"
}

shoot_v04_share_and_backup() {
  set_night no || true
  cold_start light || { mark_fail "分享备份前冷启动失败"; return 1; }
  shoot_long_share || return 1
  shoot_backup_roundtrip || return 1
}


assert_a48_permissions() {
  # vc4 是旧基线。A48 只核对这次安装包，对照 vc5 已有的三项。
  if [[ "${SMOKE_LABEL:-}" == "vc4" ]]; then
    return 0
  fi
  local dump line extra=0
  dump=$(adb shell dumpsys package "$PKG" | tr -d '\r' || true)
  : >"$OUT/a48-permissions.txt"
  while IFS= read -r line; do
    printf '%s\n' "$line" >>"$OUT/a48-permissions.txt"
    case "$line" in
      *android.permission.INTERNET*|*android.permission.VIBRATE*|*DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION*) ;;
      *android.permission.*|*com.leonxgp.guanyue.*)
        extra=1
        mark_fail "A48 多了权限: $line"
        ;;
    esac
  done < <(printf '%s\n' "$dump" | awk '/requested permissions:/{flag=1; next} /install permissions:/{flag=0} flag && NF { print }')
  if [[ "$extra" == 0 ]]; then
    printf 'PASS %s\n' "A48-no-new-dangerous-permissions" >>"$OUT/checks.txt"
    log "A48 权限与 vc5 一致"
  fi
}

main() {
  local apk
  apk="${APK:-}"
  if [[ -z "$apk" ]]; then
    apk=$(find "$ROOT/apps/mobile/android/app/build/outputs/apk" -type f -name '*.apk' ! -name '*unaligned*' | head -1 || true)
  fi
  if [[ -z "$apk" || ! -f "$apk" ]]; then
    mark_fail "找不到 apk"
    exit 1
  fi
  log "install $apk"
  adb install -r -d "$apk" | tee -a "$OUT/steps.log"
  assert_a48_permissions
  if ! bash "$ROOT/.github/scripts/build-force-dark-control.sh" "$OUT/force-dark-control.apk" >>"$OUT/steps.log" 2>&1; then
    mark_fail "对照包没有编出来"
    exit 1
  fi
  if ! adb install -r -d "$OUT/force-dark-control.apk" >>"$OUT/steps.log" 2>&1; then
    mark_fail "对照包没有装上"
    exit 1
  fi
  ensure_root || exit 1
  APP_APK="$apk"
  reinstall_if_missing "$PKG" "$APP_APK" || mark_fail "root 之后观阅包不在"
  reinstall_if_missing "$CONTROL_PKG" "$OUT/force-dark-control.apk" || mark_fail "root 之后对照包不在"
  adb shell settings put global hide_error_dialogs 1 || true
  adb shell wm size 1080x2400
  adb shell wm density 420
  sleep 0.5
  enter_demo
  log "display $(adb shell wm size 2>/dev/null | tr -d '\r' | tr '\n' ' ') $(adb shell wm density 2>/dev/null | tr -d '\r' | tr '\n' ' ')"
  shot_control "control-light" || mark_fail "浅色对照没有截到"
  adb logcat -G 16M || true
  adb logcat -c || true
  : >"$OUT/logcat-full.txt"
  rm -f "$OUT/logcat.pid" "$OUT/logcat.offset"
  ensure_logcat

  apply_font_scale 1.0 light || exit 1
  pass_create "$(theme_suffix light)"
  shoot_v04_images || mark_fail "浅色插图流程没有走完"
  pass_existing dark "$(theme_suffix dark)"
  shoot_v04_views dark || mark_fail "深色插图截图没有走完"
  pass_existing forcedark "$(theme_suffix forcedark)" || mark_fail "forcedark 这一组没有完成"
  shoot_filled_paper 1 1.0 || true
  shoot_filled_paper 13 1.3 || true
  shoot_filled_paper 2 2.0 || true
  shoot_font_pass fontmax 2.0
  shoot_v04_views light-fontmax || mark_fail "两倍字号插图截图没有走完"
  apply_font_scale 1.0 restore || mark_fail "没能把字号设回 1.0"
  shoot_v04_share_and_backup || mark_fail "分享长图或备份恢复没有走完"

  finish_logcat
  if [[ "$FAIL" != 0 ]]; then
    log "冒烟未通过"
    exit 1
  fi
  log "冒烟通过"
}

main "$@"
