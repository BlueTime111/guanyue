#!/usr/bin/env bash
# 同一台模拟器上，开机完成并空闲之后，fix 和 vc4 交替各测 7 次。
# 两个包名都是 com.leonxgp.guanyue，安装会互相覆盖并共用数据库。
# 每轮安装后先 pm clear，预热启动一次，force-stop，再量第二次冷启动。
# 中位数写进 meta：进程启动到 Running "main"，以及到 Displayed。安装和预热不算进去。
# 预热和计时这两次启动里的迁移或降级报错也写进 meta。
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

# 迁移失败文案、以及 SQLite 降级/迁移异常。没有命中也记一行，避免把「没看」写成「没有」。
record_startup_errors() {
  local path="$1" label="$2" round="$3" phase="$4"
  python3 - "$path" "$label" "$round" "$phase" "$OUT/bench-errors.txt" <<'PY'
import sys
from pathlib import Path
path, label, round_s, phase, out = sys.argv[1:]
needles = ("数据升级失败", "downgrade", "Downgrade", "SQLiteException", "MigrationException", "cannot downgrade")
text = Path(path).read_text(encoding="utf-8", errors="replace") if Path(path).is_file() else ""
seen = []
for line in text.splitlines():
    if any(needle in line for needle in needles):
        clipped = " ".join(line.split())[:300]
        if clipped not in seen:
            seen.append(clipped)
with Path(out).open("a", encoding="utf-8") as handle:
    if not seen:
        handle.write(f"{label} {round_s} {phase}: 无\n")
    else:
        for item in seen[:12]:
            handle.write(f"{label} {round_s} {phase}: {item}\n")
PY
}

# 清掉上一轮另一个包留下的数据库，预热一次让迁移发生在计时之外，再停掉进程。
warm_once() {
  local label="$1" round="$2" pid deadline
  adb shell am force-stop "$PKG" || true
  sleep 0.4
  if ! adb shell pm clear "$PKG" >>"$OUT/bench.log" 2>&1; then
    log "pm clear 失败 $label $round"
  fi
  adb logcat -c || true
  : >"$OUT/bench-warm.log"
  adb logcat -v threadtime >>"$OUT/bench-warm.log" &
  pid=$!
  adb shell log -t GuanyueBench "WARM $label $round" || true
  adb shell am start -n "$ACT" >/dev/null 2>&1 || true
  deadline=$(( $(date +%s) + 90 ))
  while [[ "$(date +%s)" -lt "$deadline" ]]; do
    if grep -q "Displayed $ACT" "$OUT/bench-warm.log" 2>/dev/null; then
      break
    fi
    sleep 1
  done
  sleep 2
  kill "$pid" >/dev/null 2>&1 || true
  wait "$pid" 2>/dev/null || true
  record_startup_errors "$OUT/bench-warm.log" "$label" "$round" warm
  adb shell am force-stop "$PKG" || true
  sleep 0.4
}

if ! wait_boot_idle; then
  write_meta <<EOF
startup_bench: 未测（开机没有完成）
EOF
  exit 0
fi

results="$OUT/bench-results.txt"
: >"$results"
: >"$OUT/bench-errors.txt"
for round in 1 2 3 4 5 6 7; do
  for label in fix vc4; do
    apk="$FIX_APK"
    if [[ "$label" == "vc4" ]]; then
      apk="$VC4_APK"
    fi
    log "安装 $label 第 $round 次"
    if ! adb install -r -d "$apk" >>"$OUT/bench.log" 2>&1; then
      log "安装失败 $label $round"
      printf '%s %s running=na displayed=na\n' "$label" "$round" >>"$results"
      printf '%s %s install: 安装失败，未清数据也未启动\n' "$label" "$round" >>"$OUT/bench-errors.txt"
      continue
    fi
    wait_dexopt
    log "清数据并预热 $label 第 $round 次"
    warm_once "$label" "$round"
    log "第二次冷启动 $label 第 $round 次"
    measure_once "$label" "$round" | tee -a "$results"
    record_startup_errors "$OUT/bench-round.log" "$label" "$round" cold
  done
done

python3 - "$results" "$OUT/meta.txt" "$OUT/bench-errors.txt" <<'PY'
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

def samples(label, key, skip_rounds=()):
    nums = []
    for lab, round_s, run, disp in rows:
        if lab != label or round_s in skip_rounds:
            continue
        value = run if key == "running" else disp
        if value is not None:
            nums.append(value)
    return nums

def median(nums):
    if not nums:
        return None
    return statistics.median(nums)

def spread(nums):
    if not nums:
        return None, None, None
    if len(nums) == 1:
        return nums[0], nums[0], 0.0
    qs = statistics.quantiles(nums, n=4, method="inclusive")
    return min(nums), max(nums), qs[2] - qs[0]

def fmt_s(value):
    return "na" if value is None else f"{value:.3f}s"

ROUNDS = 7
lines = ["startup_bench: 同一台模拟器，每轮安装后 pm clear、预热一次、force-stop，再量第二次冷启动。fix / vc4 交替各 7 次"]
for label in ("fix", "vc4"):
    run_nums = samples(label, "running")
    disp_nums = samples(label, "displayed")
    lines.append(f"startup_bench_{label}_proc_to_running_median: {fmt_s(median(run_nums))} ({len(run_nums)}/{ROUNDS})")
    lines.append(f"startup_bench_{label}_proc_to_displayed_median: {fmt_s(median(disp_nums))} ({len(disp_nums)}/{ROUNDS})")
    run_min, run_max, run_iqr = spread(run_nums)
    disp_min, disp_max, disp_iqr = spread(disp_nums)
    lines.append(f"startup_bench_{label}_proc_to_running_min: {fmt_s(run_min)}")
    lines.append(f"startup_bench_{label}_proc_to_running_max: {fmt_s(run_max)}")
    lines.append(f"startup_bench_{label}_proc_to_running_iqr: {fmt_s(run_iqr)}")
    lines.append(f"startup_bench_{label}_proc_to_displayed_min: {fmt_s(disp_min)}")
    lines.append(f"startup_bench_{label}_proc_to_displayed_max: {fmt_s(disp_max)}")
    lines.append(f"startup_bench_{label}_proc_to_displayed_iqr: {fmt_s(disp_iqr)}")
fix_run = samples("fix", "running")
vc4_run = samples("vc4", "running")
fix_disp = samples("fix", "displayed")
vc4_disp = samples("vc4", "displayed")
def slower(a, b):
    if a is None or b is None or b <= 0:
        return None
    return (a - b) / b
run_gap = slower(median(fix_run), median(vc4_run))
disp_gap = slower(median(fix_disp), median(vc4_disp))
def pct(gap):
    if gap is None:
        return "na"
    return f"{gap * 100:+.1f}%"
delta = f"Running 中位数 {pct(run_gap)}，Displayed 中位数 {pct(disp_gap)}"
if len(fix_run) < 3 or len(vc4_run) < 3:
    lines.append(f"startup_bench_note: 样本不足，不能下结论（{delta}）")
elif (run_gap is not None and run_gap >= 0.30) or (disp_gap is not None and disp_gap >= 0.30):
    lines.append(f"startup_bench_note: 样本偏慢，对照原始样本和离散，不在这里下产品结论（{delta}）")
else:
    lines.append(f"startup_bench_note: 未见变慢（{delta}）")
drop = ("1", "2")
fix_run_d = samples("fix", "running", drop)
vc4_run_d = samples("vc4", "running", drop)
fix_disp_d = samples("fix", "displayed", drop)
vc4_disp_d = samples("vc4", "displayed", drop)
run_gap_d = slower(median(fix_run_d), median(vc4_run_d))
disp_gap_d = slower(median(fix_disp_d), median(vc4_disp_d))
lines.append(
    "startup_bench_drop_first_two: 去掉第 1、2 轮后，"
    f"fix Running 中位数 {fmt_s(median(fix_run_d))}（{len(fix_run_d)}/5），"
    f"Displayed 中位数 {fmt_s(median(fix_disp_d))}（{len(fix_disp_d)}/5）；"
    f"vc4 Running 中位数 {fmt_s(median(vc4_run_d))}（{len(vc4_run_d)}/5），"
    f"Displayed 中位数 {fmt_s(median(vc4_disp_d))}（{len(vc4_disp_d)}/5）；"
    f"Running 中位数 {pct(run_gap_d)}，Displayed 中位数 {pct(disp_gap_d)}"
)
lines.append("startup_bench_samples:")
for lab, round_s, run, disp in rows:
    def fmt(v):
        return "na" if v is None else f"{v:.3f}s"
    lines.append(f"  {lab} {round_s} proc_to_running={fmt(run)} proc_to_displayed={fmt(disp)}")
err_path = Path(sys.argv[3]) if len(sys.argv) > 3 else None
err_lines = err_path.read_text(encoding="utf-8").splitlines() if err_path and err_path.is_file() else []
err_lines = [ln for ln in err_lines if ln.strip()]
real = [ln for ln in err_lines if not ln.endswith(": 无")]
lines.append("startup_bench_errors:")
if not err_lines:
    lines.append("  未记录")
elif not real:
    lines.append("  未发现迁移或降级报错")
else:
    for ln in real[:40]:
        lines.append(f"  {ln}")
Path(sys.argv[2]).write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
PY
