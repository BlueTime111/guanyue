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

hide_keyboard() {
  adb shell input keyevent 111 >/dev/null || true
  sleep 0.4
}

capture() {
  local name="$1"
  sleep 0.4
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
}

shot_if() {
  local name="$1"
  shift
  if screen_ok "$@"; then
    capture "$name" || return 1
    printf 'PASS %s\n' "$name" >>"$OUT/checks.txt"
    log "ok $name"
    return 0
  fi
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
  sleep 0.4
  adb shell am start -n "$ACT" >/dev/null
  if ! wait_for "我的作品" 30 && ! wait_for "添加作品" 8; then
    mark_fail "冷启动后没等到首页 ($mode)"
    capture "FAIL-boot-$(theme_suffix "$mode")" || true
    return 1
  fi
  sleep 0.6
}

back_key() {
  adb shell input keyevent 4 >/dev/null || true
  sleep 0.5
}

leave_record_if_open() {
  if screen_ok -q "保存记录"; then
    back_key
    if screen_ok -q "放弃修改"; then
      tap "放弃" || true
      sleep 0.3
    fi
  fi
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

shoot_form() {
  local suffix="$1"
  shot_if "add-${suffix}" "添加作品" "作品名称" "创建作品" "给喜欢的故事，留一个位置。" || return 1
  fill_title || return 1
  if ! wait_screen 8 "Frieren" "创建作品" "请选择类型"; then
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
  back_key
  if screen_ok -q "放弃修改"; then
    mark_fail "关菜单时离开了添加页 ($suffix)"
    return 1
  fi
  back_key
  shot_if "add-${suffix}-discard" "放弃修改" "继续编辑" "放弃" || return 1
}

shoot_record() {
  local suffix="$1"
  if ! tap "添加记录"; then
    mark_fail "点不开添加记录 ($suffix)"
    return 1
  fi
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
  leave_record_if_open
}

shoot_detail() {
  local suffix="$1"
  if ! wait_screen 16 "Frieren" "记录足迹" "添加记录"; then
    mark_fail "详情没打开 ($suffix)"
    capture "FAIL-detail-${suffix}" || true
    printf 'FAIL %s\n' "detail-${suffix}" >>"$OUT/checks.txt"
    return 1
  fi
  shot_if "detail-${suffix}" "Frieren" "记录足迹" "添加记录" "!给喜欢的故事，留一个位置。" || return 1
  press_shot "添加记录" "detail-${suffix}-pressed" "Frieren" "记录足迹" "添加记录" || mark_fail "没截到主按钮按压 ($suffix)"
  leave_record_if_open
  wait_screen 8 "Frieren" "记录足迹" || true
  tap "作品操作" || mark_fail "点不开作品操作 ($suffix)"
  shot_if "detail-${suffix}-actions" "编辑作品" "删除作品" || mark_fail "作品操作菜单不对 ($suffix)"
  tap "删除作品" || mark_fail "点不开删除作品 ($suffix)"
  shot_if "detail-${suffix}-delete" "删除后无法恢复" "删除" "取消" "!放弃修改" || mark_fail "删除确认框不对 ($suffix)"
  tap "取消" || true
  sleep 0.3
  shoot_record "$suffix" || mark_fail "记录页流程中断 ($suffix)"
  back_key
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
  if ! wait_screen 12 "SmokeNote"; then
    mark_fail "时间线没有刚保存的记录 ($suffix)"
    capture "FAIL-timeline-${suffix}" || true
    printf 'FAIL %s\n' "timeline-${suffix}" >>"$OUT/checks.txt"
  else
    shot_if "timeline-${suffix}" "时间线" "SmokeNote" "!把看过的日子" || true
  fi
  tap "更多" || mark_fail "时间线点不开更多 ($suffix)"
  shot_if "timeline-${suffix}-more" "数据与备份" "时间线" || mark_fail "时间线更多不对 ($suffix)"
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
  tap "添加作品" || { mark_fail "找不到添加作品"; return 1; }
  shoot_form "$suffix" || { mark_fail "添加页流程中断 ($suffix)"; return 1; }
  tap "继续编辑" || { mark_fail "没有继续编辑"; return 1; }
  sleep 0.4
  if ! wait_screen 8 "Frieren" "创建作品" "电影"; then
    mark_fail "继续编辑后类型没有选上"
    capture "FAIL-create-${suffix}" || true
    return 1
  fi
  tap "创建作品" || { mark_fail "点不了创建作品"; return 1; }
  shoot_detail "$suffix" || true
  shoot_rest "$suffix" || true
}

pass_existing() {
  local mode="$1" suffix="$2"
  cold_start "$mode" || true
  tap "添加作品" || { mark_fail "打不开添加作品 ($suffix)"; return 1; }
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
  if screen_ok -q "漫画" "剧集"; then
    back_key
  fi
  if screen_ok -q "放弃修改"; then
    tap "放弃" || true
    sleep 0.3
    return 0
  fi
  if screen_ok -q "创建作品"; then
    back_key
    if screen_ok -q "放弃修改"; then
      tap "放弃" || true
      sleep 0.3
    fi
  fi
}

shoot_delete_confirm() {
  local name="$1"
  tap "作品操作" || { mark_fail "$name 点不开作品操作"; return 1; }
  tap "删除作品" || { mark_fail "$name 点不开删除作品"; return 1; }
  shot_if "$name" "删除后无法恢复" "删除" "取消" "!放弃修改" || return 1
  tap "取消" || true
}

shoot_font_pass() {
  local tag="$1" scale="$2"
  adb shell setprop debug.hwui.force_dark false || true
  adb shell cmd uimode night no >/dev/null 2>&1 || true
  adb shell settings put system font_scale "$scale" || true
  cold_start light || true
  shot_if "home-light-${tag}" "我的作品" "Frieren" "!给喜欢的故事，留一个位置。" || mark_fail "${tag} 首页不对"
  tap "添加作品" || { mark_fail "${tag} 打不开添加作品"; return 1; }
  if [[ "$tag" == "font2x" ]]; then
    shot_if "add-light-font2x" "添加作品" "作品名称" "创建作品" || mark_fail "font2x 添加页不对"
  fi
  if open_type_menu; then
    shot_if "add-light-${tag}-dropdown" "漫画" "电影" "剧集" || mark_fail "${tag} 下拉不对"
  else
    capture "FAIL-add-light-${tag}-dropdown" || true
    printf 'FAIL %s\n' "add-light-${tag}-dropdown" >>"$OUT/checks.txt"
    mark_fail "${tag} 下拉没出现"
  fi
  close_form
  if ! wait_screen 8 "我的作品" "Frieren"; then
    mark_fail "${tag} 关添加页后不在首页"
  fi
  tap "Frieren" || { mark_fail "${tag} 进不了详情"; return 1; }
  if [[ "$tag" == "font2x" ]]; then
    shot_if "detail-light-font2x" "Frieren" "记录足迹" "添加记录" || mark_fail "font2x 详情不对"
    tap "添加记录" || mark_fail "font2x 点不开记录页"
    shot_if "record-light-font2x" "保存记录" "写一句话" || mark_fail "font2x 记录页不对"
    leave_record_if_open
    wait_screen 8 "Frieren" "记录足迹" || true
    back_key
    wait_screen 8 "我的作品" || true
    tap "时间线" || mark_fail "font2x 点不开时间线"
    shot_if "timeline-light-font2x" "时间线" "SmokeNote" || mark_fail "font2x 时间线不对"
    tap "作品" || true
    wait_screen 8 "我的作品" || true
    tap "Frieren" || { mark_fail "font2x 回不到详情"; return 1; }
  fi
  shoot_delete_confirm "confirm-delete-light-${tag}" || mark_fail "${tag} 删除确认框不对"
}

finish_logcat() {
  if [[ -f "$OUT/logcat.pid" ]]; then
    kill "$(cat "$OUT/logcat.pid")" >/dev/null 2>&1 || true
    sleep 1
  fi
  if [[ ! -s "$OUT/logcat-full.txt" ]]; then
    mark_fail "logcat 没有持续写入"
  fi
  grep -E 'com\.leonxgp\.guanyue|AndroidRuntime|JavascriptException' "$OUT/logcat-full.txt" >"$OUT/logcat.txt" || true
  if grep -E 'FATAL|JavascriptException' "$OUT/logcat.txt" >/dev/null; then
    mark_fail "logcat 出现 FATAL 或 JavascriptException"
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
  adb shell wm size 1080x2400 || true
  adb shell wm density 420 || true
  sleep 0.5
  log "display $(adb shell wm size 2>/dev/null | tr -d '\r' | tr '\n' ' ') $(adb shell wm density 2>/dev/null | tr -d '\r' | tr '\n' ' ')"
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
