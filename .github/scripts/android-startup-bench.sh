#!/usr/bin/env bash
# 同一台模拟器上，开机完成并空闲之后，fix 和 vc4 交替各冷启动 5 次。
# 中位数写进 meta：进程启动到 Running "main"，以及到 Displayed。安装时间不算进去。
set -u

OUT="${OUT:-${GITHUB_WORKSPACE:-$PWD}/emu-out}"
PKG=com.leonxgp.guanyue
ACT="$PKG/.MainActivity"
mkdir -p "$OUT"
: >"$OUT/bench.log"

log() { printf '%s\n' "$*" | tee -a "$OUT/bench.log"; }

write_meta() {
  cat >"$OUT/meta.txt"
}

FIX_APK=$(find "${GITHUB_WORKSPACE:-$PWD}/bench-apks/apk-fix" -type f -name '*.apk' ! -name '*unaligned*' 2>/dev/null | head -1 || true)
VC4_APK=$(find "${GITHUB_WORKSPACE:-$PWD}/bench-apks/apk-vc4" -type f -name '*.apk' ! -name '*unaligned*' 2>/dev/null | head -1 || true)

if [[ -z "${FIX_APK:-}" || ! -f "$FIX_APK" || -z "${VC4_APK:-}" || ! -f "$VC4_APK" ]]; then
  log "缺少 fix 或 vc4 的 apk，不测启动"
  write_meta <<EOF
startup_bench: 未测（缺少 fix 或 vc4 的 apk）
EOF
  exit 0
fi

wait_boot_idle() {
  local i boot anim
  adb wait-for-device
  for i in $(seq 1 60); do
    boot=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
    anim=$(adb shell getprop init.svc.bootanim 2>/dev/null | tr -d '\r' || true)
    if [[ "$boot" == "1" && "$anim" == "stopped" ]]; then
      break
    fi
    sleep 2
  done
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != "1" ]]; then
    log "开机没有完成"
    return 1
  fi
  # 等安装和第一次启动之外的系统忙完。上一轮 gms ANR 和安装耗时不能算进冷启动。
  adb shell settings put global hide_error_dialogs 1 || true
  sleep 20
  log "开机完成并已空闲 boot_completed=1 bootanim=stopped"
}

wait_dexopt() {
  local i
  for i in $(seq 1 30); do
    if ! adb shell pidof dex2oat >/dev/null 2>&1 && ! adb shell pidof dex2oat64 >/dev/null 2>&1; then
      sleep 1
      if ! adb shell pidof dex2oat >/dev/null 2>&1 && ! adb shell pidof dex2oat64 >/dev/null 2>&1; then
        return 0
      fi
    fi
    sleep 2
  done
  log "dex2oat 还在跑，这一轮仍计时"
}

measure_once() {
  local label="$1" round="$2" deadline pid
  adb shell am force-stop "$PKG" || true
  sleep 0.4
  adb logcat -c || true
  : >"$OUT/bench-round.log"
  adb logcat -v threadtime >>"$OUT/bench-round.log" &
  pid=$!
  adb shell log -t GuanyueBench "BENCH $label $round" || true
  adb shell am start -n "$ACT" >/dev/null 2>&1 || true
  deadline=$(( $(date +%s) + 90 ))
  while [[ "$(date +%s)" -lt "$deadline" ]]; do
    if grep -q "Displayed $ACT" "$OUT/bench-round.log" 2>/dev/null; then
      break
    fi
    sleep 1
  done
  sleep 1
  kill "$pid" >/dev/null 2>&1 || true
  wait "$pid" 2>/dev/null || true
  python3 - "$OUT/bench-round.log" "$label" "$round" <<'PY'
import re, sys
from datetime import datetime
path, label, round_s = sys.argv[1:]
lines = open(path, encoding="utf-8", errors="replace").read().splitlines()
ts_re = re.compile(r"^(\d\d-\d\d \d\d:\d\d:\d\d\.\d{3})")
def parse(line):
    m = ts_re.match(line)
    if not m:
        return None
    return datetime.strptime("2026-" + m.group(1), "%Y-%m-%d %H:%M:%S.%f")
rows = []
for line in lines:
    t = parse(line)
    if t is not None:
        rows.append((t, line))
mark = next((t for t, l in rows if "GuanyueBench" in l and f"BENCH {label} {round_s}" in l), None)
window = [(t, l) for t, l in rows if mark is None or t >= mark]
proc = next((t for t, l in window if "Start proc" in l and "com.leonxgp.guanyue" in l), None)
running = next((t for t, l in window if 'Running "main"' in l or "Running main" in l), None)
displayed = next((t for t, l in window if "Displayed com.leonxgp.guanyue/.MainActivity" in l), None)
def delta(a, b):
    if a is None or b is None:
        return ""
    return f"{(b - a).total_seconds():.3f}"
print(f"{label} {round_s} running={delta(proc, running) or 'na'} displayed={delta(proc, displayed) or 'na'}")
PY
}

if ! wait_boot_idle; then
  write_meta <<EOF
startup_bench: 未测（开机没有完成）
EOF
  exit 0
fi

results="$OUT/bench-results.txt"
: >"$results"
for round in 1 2 3 4 5; do
  for label in fix vc4; do
    apk="$FIX_APK"
    if [[ "$label" == "vc4" ]]; then
      apk="$VC4_APK"
    fi
    log "安装 $label 第 $round 次"
    if ! adb install -r -d "$apk" >>"$OUT/bench.log" 2>&1; then
      log "安装失败 $label $round"
      printf '%s %s running=na displayed=na\n' "$label" "$round" >>"$results"
      continue
    fi
    wait_dexopt
    log "冷启动 $label 第 $round 次"
    measure_once "$label" "$round" | tee -a "$results"
  done
done

python3 - "$results" "$OUT/meta.txt" <<'PY'
import statistics, sys
from pathlib import Path
rows = []
for line in Path(sys.argv[1]).read_text(encoding="utf-8").splitlines():
    parts = line.split()
    if len(parts) < 4:
        continue
    label, round_s = parts[0], parts[1]
    vals = {}
    for item in parts[2:]:
        if "=" in item:
            k, v = item.split("=", 1)
            vals[k] = None if v == "na" else float(v)
    rows.append((label, round_s, vals.get("running"), vals.get("displayed")))

def median(label, key):
    nums = []
    for lab, _, run, disp in rows:
        if lab != label:
            continue
        value = run if key == "running" else disp
        if value is not None:
            nums.append(value)
    if not nums:
        return None, 0
    return statistics.median(nums), len(nums)

lines = ["startup_bench: 同一台模拟器，开机完成并空闲后 fix / vc4 交替各 5 次"]
notes = []
for label in ("fix", "vc4"):
    run_m, run_n = median(label, "running")
    disp_m, disp_n = median(label, "displayed")
    run_s = "na" if run_m is None else f"{run_m:.3f}s ({run_n}/5)"
    disp_s = "na" if disp_m is None else f"{disp_m:.3f}s ({disp_n}/5)"
    lines.append(f"startup_bench_{label}_proc_to_running_median: {run_s}")
    lines.append(f"startup_bench_{label}_proc_to_displayed_median: {disp_s}")
fix_run, fix_n = median("fix", "running")
vc4_run, vc4_n = median("vc4", "running")
fix_disp, _ = median("fix", "displayed")
vc4_disp, _ = median("vc4", "displayed")
def slower(a, b):
    if a is None or b is None or b <= 0:
        return None
    return (a - b) / b
run_gap = slower(fix_run, vc4_run)
disp_gap = slower(fix_disp, vc4_disp)
if run_gap is None and disp_gap is None:
    lines.append("startup_bench_note: 样本不足，不能下结论")
else:
    parts = []
    if run_gap is not None:
        parts.append(f"Running main {run_gap * 100:+.0f}%")
    if disp_gap is not None:
        parts.append(f"Displayed {disp_gap * 100:+.0f}%")
    gap = max(v for v in (run_gap, disp_gap) if v is not None)
    if fix_n < 3 or vc4_n < 3:
        lines.append("startup_bench_note: 样本不足（成功次数少于 3），不能下结论。 " + "，".join(parts))
    elif gap >= 0.30:
        lines.append("startup_bench_note: fix 稳定慢 30% 以上，需要定位。 " + "，".join(parts))
    else:
        lines.append("startup_bench_note: 没有稳定慢 30% 以上。 " + "，".join(parts))
lines.append("startup_bench_samples:")
for lab, round_s, run, disp in rows:
    def fmt(v):
        return "na" if v is None else f"{v:.3f}s"
    lines.append(f"  {lab} {round_s} proc_to_running={fmt(run)} proc_to_displayed={fmt(disp)}")
Path(sys.argv[2]).write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
PY
