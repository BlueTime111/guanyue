/**
 * 日期一律按调用方传入的时区计算。
 * 这个时区必须是手机当前时区（App 每次回到前台用 expo-localization 读取），
 * 这里不写死 Asia/Shanghai，也不读运行环境的本地时区。
 */

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** Intl 的 en-US 短星期，只用于算周一起点，不出现在界面文案里。 */
  weekday: string;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export const TIME_GROUPS = ['今天', '本周', '更早'] as const;
export type TimeGroup = (typeof TIME_GROUPS)[number];

export function zonedParts(ms: number, timeZone: string): ZonedParts {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
  });
  const bag: Record<string, string> = {};
  for (const part of format.formatToParts(new Date(ms))) {
    if (part.type !== 'literal') bag[part.type] = part.value;
  }
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour,
    minute: Number(bag.minute),
    second: Number(bag.second),
    weekday: bag.weekday ?? 'Sun',
  };
}

function offsetMs(ms: number, timeZone: string): number {
  const parts = zonedParts(ms, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - ms;
}

/** 把该时区的墙上时间换成 UTC 毫秒。 */
export function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let utc = guess - offsetMs(guess, timeZone);
  const secondOffset = offsetMs(utc, timeZone);
  utc = guess - secondOffset;
  const thirdOffset = offsetMs(utc, timeZone);
  if (thirdOffset !== secondOffset) utc = guess - thirdOffset;
  return utc;
}

export function addCalendarDays(year: number, month: number, day: number, delta: number): { year: number; month: number; day: number } {
  const shifted = new Date(Date.UTC(year, month - 1, day + delta));
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

export function startOfZonedDay(ms: number, timeZone: string): number {
  const parts = zonedParts(ms, timeZone);
  return zonedDateTimeToUtc(parts.year, parts.month, parts.day, 0, 0, 0, timeZone);
}

function weekdayOfCivil(year: number, month: number, day: number, timeZone: string): number {
  const noon = zonedDateTimeToUtc(year, month, day, 12, 0, 0, timeZone);
  const parts = zonedParts(noon, timeZone);
  const index = WEEKDAY_INDEX[parts.weekday];
  if (index === undefined) throw new Error(`无法识别星期：${parts.weekday}`);
  return index;
}

/** 本周一 00:00（该时区）。今天若是周一，结果就是今天 00:00。 */
export function startOfZonedWeek(ms: number, timeZone: string): number {
  const parts = zonedParts(ms, timeZone);
  const weekday = weekdayOfCivil(parts.year, parts.month, parts.day, timeZone);
  const fromMonday = (weekday + 6) % 7;
  const monday = addCalendarDays(parts.year, parts.month, parts.day, -fromMonday);
  return zonedDateTimeToUtc(monday.year, monday.month, monday.day, 0, 0, 0, timeZone);
}

/** 距离下一个本地午夜的毫秒数。正好在午夜上时，指向再下一天。 */
export function msUntilNextMidnight(ms: number, timeZone: string): number {
  const parts = zonedParts(ms, timeZone);
  const next = addCalendarDays(parts.year, parts.month, parts.day, 1);
  const midnight = zonedDateTimeToUtc(next.year, next.month, next.day, 0, 0, 0, timeZone);
  const delta = midnight - ms;
  return delta <= 0 ? 24 * 60 * 60 * 1000 : delta;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 今年「10月4日」，其他年「2025年10月4日」。不写星期，月日不补零。 */
export function formatDate(ms: number, nowMs: number, timeZone: string): string {
  const date = zonedParts(ms, timeZone);
  const today = zonedParts(nowMs, timeZone);
  const body = `${date.month}月${date.day}日`;
  return date.year === today.year ? body : `${date.year}年${body}`;
}

/** 24 小时制，时分补零。 */
export function formatClock(ms: number, timeZone: string): string {
  const parts = zonedParts(ms, timeZone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function formatDateTime(ms: number, nowMs: number, timeZone: string): string {
  return `${formatDate(ms, nowMs, timeZone)} ${formatClock(ms, timeZone)}`;
}

/**
 * 今天 = 该时区今天 00:00 起（含未来时间）。
 * 本周 = 本周一 00:00 到今天 00:00，不含今天。周一没有「本周」。
 * 更早 = 本周一 00:00 之前。
 */
export function timeGroup(ms: number, nowMs: number, timeZone: string): TimeGroup {
  const todayStart = startOfZonedDay(nowMs, timeZone);
  const atStart = startOfZonedDay(ms, timeZone);
  if (atStart >= todayStart) return '今天';
  const weekStart = startOfZonedWeek(nowMs, timeZone);
  if (atStart >= weekStart) return '本周';
  return '更早';
}

export function groupByTime<T>(
  items: readonly T[],
  timeOf: (item: T) => number,
  nowMs: number,
  timeZone: string,
): { name: TimeGroup; items: T[] }[] {
  const buckets: Record<TimeGroup, T[]> = { 今天: [], 本周: [], 更早: [] };
  for (const item of items) buckets[timeGroup(timeOf(item), nowMs, timeZone)].push(item);
  return TIME_GROUPS.filter((name) => buckets[name].length > 0).map((name) => ({ name, items: buckets[name] }));
}

/** 用户导出的文件名，按手机时区。 */
export function exportFileName(ms: number, timeZone: string): string {
  const parts = zonedParts(ms, timeZone);
  return `观阅-${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}-${pad2(parts.hour)}${pad2(parts.minute)}${pad2(parts.second)}.json`;
}
