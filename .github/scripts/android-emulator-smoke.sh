#!/usr/bin/env bash
# 冷启动观阅，在浅色、深色、浅色 + debug.hwui.force_dark 下截图。
# 文件名：<page>-<light|dark>[-forcedark][-fontmax|-font2x][-state].png
# logcat 只查应用进程里的 FATAL 或 JavascriptException。已经截到的图留在 OUT。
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

log() { printf '%s\n' "$*" | tee -a "$OUT/steps.log"; }
mark_fail() { FAIL=1; log "FAIL: $*"; }

refresh_ui() {
  local try
  for try in 1 2 3 4 5; do
    if adb shell uiautomator dump /sdcard/uidump.xml >/dev/null 2>&1; then
      adb pull /sdcard/uidump.xml "$DUMP" >/dev/null 2>&1 && return 0
    fi
    sleep 1
  done
  return 1
}

find_xy() {
  refresh_ui || return 1
  python3 "$UI" "$DUMP" "$1"
}

wait_for() {
  local needle="$1" tries="${2:-40}" i
  for i in $(seq 1 "$tries"); do
    if find_xy "$needle" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

tap() {
  local needle="$1" xy
  xy=$(find_xy "$needle") || return 1
  # shellcheck disable=SC2086
  adb shell input tap $xy >/dev/null
  sleep 0.6
}

shot() {
  local name="$1"
  sleep 0.8
  if ! adb exec-out screencap -p >"$OUT/$name.png.tmp"; then
    mark_fail "截图失败 $name"
    return 1
  fi
  if command -v convert >/dev/null 2>&1; then
    convert "$OUT/$name.png.tmp" -resize '720x>' -strip -define png:compression-level=9 "$OUT/$name.png" \
      || cp "$OUT/$name.png.tmp" "$OUT/$name.png"
  else
    cp "$OUT/$name.png.tmp" "$OUT/$name.png"
  fi
  rm -f "$OUT/$name.png.tmp"
  log "shot $name"
}

theme_suffix() {
  case "$1" in
    light) printf 'light' ;;
    dark) printf 'dark' ;;
    forcedark) printf 'light-forcedark' ;;
    *) printf '%s' "$1" ;;
  esac
}

note_pid() {
  local p one
  p=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true)
  [[ -z "$p" ]] && return 0
  for one in $p; do
    echo "$one" >>"$OUT/app.pids"
  done
}

cold_start() {
  local mode="$1"
  adb shell cmd uimode night no >/dev/null 2>&1 || true
  adb shell setprop debug.hwui.force_dark false || true
  if [[ "$mode" == "dark" ]]; then
    adb shell cmd uimode night yes >/dev/null 2>&1 || adb shell settings put secure ui_night_mode 2 || true
  fi
  if [[ "$mode" == "forcedark" ]]; then
    adb shell cmd uimode night no >/dev/null 2>&1 || adb shell settings put secure ui_night_mode 1 || true
    adb shell setprop debug.hwui.force_dark true || true
  fi
  adb shell am force-stop "$PKG" || true
  sleep 1
  adb shell am start -n "$ACT" >/dev/null
  if ! wait_for "作品" 50 && ! wait_for "添加作品" 8; then
    mark_fail "冷启动后没等到首页 ($mode)"
    shot "boot-$(theme_suffix "$mode")"
    return 1
  fi
  sleep 2
  note_pid
}

press_shot() {
  local needle="$1" name="$2" xy x y swipe_pid
  xy=$(find_xy "$needle") || return 1
  read -r x y <<<"$xy"
  adb shell input swipe "$x" "$y" "$x" "$y" 1400 >/dev/null &
  swipe_pid=$!
  sleep 0.45
  shot "$name"
  wait "$swipe_pid" || true
}

open_path() {
  adb shell am start -a android.intent.action.VIEW -d "guanyue://$1" "$PKG" >/dev/null
  sleep 1
}

work_id() {
  local db="$OUT/guanyue.db"
  if ! adb exec-out run-as "$PKG" cat databases/guanyue.db >"$db" 2>/dev/null; then
    return 1
  fi
  python3 - "$db" <<'PY'
import sqlite3, sys
row = sqlite3.connect(sys.argv[1]).execute("select id from works order by createdAt desc limit 1").fetchone()
print(row[0] if row else "")
PY
}

open_detail() {
  local id
  if tap "Frieren"; then
    return 0
  fi
  id=$(work_id || true)
  if [[ -n "${id:-}" ]]; then
    open_path "work/$id"
    return 0
  fi
  return 1
}

press_back_until() {
  local needle="$1" i
  for i in 1 2 3; do
    adb shell input keyevent 4 >/dev/null || true
    sleep 0.7
    if wait_for "$needle" 3; then
      return 0
    fi
  done
  return 1
}

shoot_form() {
  local suffix="$1"
  wait_for "作品名称" 20 || { mark_fail "没进添加作品 ($suffix)"; return 1; }
  shot "add-${suffix}"
  tap "作品类型" || mark_fail "点不开类型 ($suffix)"
  wait_for "漫画" 10 || mark_fail "下拉没出现 ($suffix)"
  shot "add-${suffix}-dropdown"
  tap "电影" || mark_fail "选不了电影 ($suffix)"
  sleep 0.4
  tap "作品类型" || true
  wait_for "剧集" 8 || true
  shot "add-${suffix}-dropdown-selected"
  tap "添加作品" || true
  sleep 0.3
  tap "作品名称" || true
  adb shell input text 'Frieren' || true
  sleep 0.3
  tap "给喜欢的故事" || tap "添加作品" || true
  if ! press_back_until "放弃修改"; then
    mark_fail "没有出现放弃修改 ($suffix)"
  fi
  shot "add-${suffix}-discard"
}

shoot_detail() {
  local suffix="$1"
  wait_for "记录足迹" 20 || wait_for "还没有记录" 6 || mark_fail "详情没打开 ($suffix)"
  shot "detail-${suffix}"
  tap "作品操作" || mark_fail "点不开作品操作 ($suffix)"
  wait_for "编辑作品" 8 || true
  shot "detail-${suffix}-actions"
  tap "删除作品" || mark_fail "点不开删除作品 ($suffix)"
  wait_for "删除后无法恢复" 8 || true
  shot "detail-${suffix}-delete"
  tap "取消" || true
  sleep 0.4
  shoot_record "$suffix" || mark_fail "记录页流程中断 ($suffix)"
  tap "返回" || adb shell input keyevent 4 || true
}

shoot_record() {
  local suffix="$1" id
  if ! tap "添加记录"; then
    id=$(work_id || true)
    if [[ -n "${id:-}" ]]; then
      open_path "work/$id/record" || true
    else
      mark_fail "点不开添加记录 ($suffix)"
      return 1
    fi
  fi
  wait_for "保存记录" 20 || { mark_fail "没进记录页 ($suffix)"; return 1; }
  shot "record-${suffix}"
  if [[ ! -f "$OUT/record-saved" ]]; then
    tap "保存记录" || { mark_fail "没能保存记录 ($suffix)"; return 1; }
    sleep 1.2
    : >"$OUT/record-saved"
    return 0
  fi
  adb shell input keyevent 4 >/dev/null || true
  sleep 0.6
  if wait_for "放弃修改" 3; then
    tap "放弃" || true
  fi
}

shoot_rest() {
  local suffix="$1"
  wait_for "部作品" 15 || wait_for "Frieren" 8 || mark_fail "没回到首页 ($suffix)"
  shot "home-${suffix}"
  press_shot "Frieren" "home-${suffix}-pressed" || mark_fail "没截到首页按压态 ($suffix)"
  sleep 0.4
  if wait_for "记录足迹" 3 || wait_for "还没有记录" 2; then
    tap "返回" || adb shell input keyevent 4 || true
    wait_for "部作品" 8 || wait_for "Frieren" 4 || true
  fi
  tap "更多" || mark_fail "点不开更多 ($suffix)"
  wait_for "数据与备份" 8 || true
  shot "home-${suffix}-more"
  adb shell input keyevent 4 >/dev/null || true
  sleep 0.5
  tap "时间线" || mark_fail "点不开时间线 ($suffix)"
  wait_for "记录了一次" 12 || wait_for "把看过的日子" 8 || mark_fail "没进时间线 ($suffix)"
  shot "timeline-${suffix}"
  tap "更多" || mark_fail "时间线点不开更多 ($suffix)"
  wait_for "数据与备份" 8 || true
  shot "timeline-${suffix}-more"
  adb shell input keyevent 4 >/dev/null || true
  sleep 0.4
  tap "作品" || true
  wait_for "部作品" 12 || true
  tap "更多" || true
  if ! tap "数据与备份"; then
    open_path "settings" || mark_fail "进不了备份 ($suffix)"
  fi
  wait_for "保存在这台手机" 15 || mark_fail "备份页没出现 ($suffix)"
  shot "backup-${suffix}"
  tap "返回" || adb shell input keyevent 4 || true
}

pass_create() {
  local suffix="$1"
  cold_start light || true
  tap "添加作品" || mark_fail "找不到添加作品"
  shoot_form "$suffix" || mark_fail "添加页流程中断 ($suffix)"
  tap "继续编辑" || true
  tap "创建作品" || mark_fail "点不了创建作品"
  shoot_detail "$suffix" || true
  shoot_rest "$suffix" || true
}

pass_existing() {
  local mode="$1" suffix="$2"
  cold_start "$mode" || true
  open_path "work/new" || tap "添加作品" || mark_fail "打不开添加作品 ($suffix)"
  shoot_form "$suffix" || mark_fail "添加页流程中断 ($suffix)"
  tap "放弃" || mark_fail "没能放弃填写 ($suffix)"
  sleep 0.8
  open_detail || mark_fail "进不了详情 ($suffix)"
  shoot_detail "$suffix" || true
  shoot_rest "$suffix" || true
}

finish_logcat() {
  local p
  if [[ -f "$OUT/logcat.pid" ]]; then
    kill "$(cat "$OUT/logcat.pid")" >/dev/null 2>&1 || true
    sleep 1
  fi
  note_pid
  : >"$OUT/logcat-full.txt"
  if [[ ! -s "$OUT/app.pids" ]]; then
    mark_fail "没有应用 pid，没法按进程查 logcat"
  else
    while read -r p; do
      [[ -z "$p" ]] && continue
      adb logcat -d -v time --pid="$p" >>"$OUT/logcat-full.txt" || true
    done < <(sort -u "$OUT/app.pids")
  fi
  grep -E 'FATAL|JavascriptException|ReactNativeJS|AndroidRuntime' "$OUT/logcat-full.txt" >"$OUT/logcat.txt" || true
  if grep -E 'FATAL|JavascriptException' "$OUT/logcat-full.txt" >/dev/null; then
    mark_fail "logcat 出现 FATAL 或 JavascriptException"
  fi
}

shoot_font_pass() {
  local tag="$1" scale="$2"
  adb shell setprop debug.hwui.force_dark false || true
  adb shell cmd uimode night no >/dev/null 2>&1 || true
  adb shell settings put system font_scale "$scale" || true
  cold_start light || true
  if [[ "$tag" == "fontmax" ]]; then
    shot "home-light-fontmax"
  fi
  if open_path "work/new" || tap "添加作品"; then
    if wait_for "作品名称" 20 || wait_for "作品类型" 8; then
      if [[ "$tag" == "font2x" ]]; then
        shot "add-light-font2x"
      fi
      tap "作品类型" || mark_fail "${tag} 点不开类型"
      wait_for "漫画" 10 || mark_fail "${tag} 下拉没出现"
      shot "add-light-${tag}-dropdown"
    else
      mark_fail "${tag} 没进添加页"
    fi
    adb shell input keyevent 4 >/dev/null || true
    sleep 0.5
    if wait_for "放弃修改" 4; then
      tap "放弃" || true
    else
      press_back_until "部作品" || press_back_until "Frieren" || true
    fi
  else
    mark_fail "${tag} 打不开添加作品"
  fi
  sleep 0.6
  if open_detail; then
    wait_for "作品操作" 20 || wait_for "记录足迹" 8 || true
    tap "作品操作" || mark_fail "${tag} 点不开作品操作"
    tap "删除作品" || mark_fail "${tag} 点不开删除作品"
    wait_for "删除后无法恢复" 8 || true
    shot "confirm-delete-light-${tag}"
    tap "取消" || true
  else
    mark_fail "${tag} 进不了详情"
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
  adb logcat -c || true
  adb logcat -v time >"$OUT/logcat-full.txt" &
  echo $! >"$OUT/logcat.pid"

  adb shell settings put system font_scale 1.0 || true
  pass_create "$(theme_suffix light)"

  pass_existing dark "$(theme_suffix dark)"
  pass_existing forcedark "$(theme_suffix forcedark)"

  shoot_font_pass fontmax 1.3
  shoot_font_pass font2x 2.0
  adb shell settings put system font_scale 1.0 || true

  finish_logcat
  if [[ "$FAIL" != 0 ]]; then
    log "冒烟未通过"
    exit 1
  fi
  log "冒烟通过"
}

main "$@"
