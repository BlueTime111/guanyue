import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  exportFileName,
  formatClock,
  formatDate,
  formatDateTime,
  groupByTime,
  msUntilNextMidnight,
  timeGroup,
} from './time.ts';

const SH = 'Asia/Shanghai';
const UTC = 'UTC';
const NY = 'America/New_York';
const KI = 'Pacific/Kiritimati';

const now2026 = Date.parse('2026-10-04T12:00:00Z');

test('今年不写年份，往年写年份，月日不补零，没有星期', () => {
  const oct4 = Date.parse('2026-10-04T13:08:00Z');
  assert.equal(formatDate(oct4, now2026, SH), '10月4日');
  assert.equal(formatDateTime(oct4, now2026, SH), '10月4日 21:08');
  assert.equal(formatClock(oct4, SH), '21:08');

  const lastYear = Date.parse('2025-12-30T15:08:00Z');
  assert.equal(formatDate(lastYear, now2026, SH), '2025年12月30日');
  assert.equal(formatDateTime(lastYear, now2026, SH), '2025年12月30日 23:08');
  assert.equal(formatDate(Date.parse('2026-03-07T01:05:00Z'), now2026, SH), '3月7日');
  assert.equal(formatClock(Date.parse('2026-03-07T01:05:00Z'), SH), '09:05');

  for (const zone of [SH, UTC, NY, KI]) {
    assert.equal(formatDateTime(oct4, now2026, zone).includes('周'), false);
  }
});

test('同一时刻在不同时区是不同的日期和时间', () => {
  const instant = Date.parse('2026-10-04T13:08:00Z');
  assert.equal(formatDateTime(instant, now2026, UTC), '10月4日 13:08');
  assert.equal(formatDateTime(instant, now2026, SH), '10月4日 21:08');
  assert.equal(formatDateTime(instant, now2026, NY), '10月4日 09:08');
  assert.equal(formatDateTime(instant, now2026, KI), '10月5日 03:08');
});

test('纽约夏令时切换日前后差一小时', () => {
  const now = Date.parse('2026-03-08T18:00:00Z');
  const before = Date.parse('2026-03-08T06:30:00Z');
  const after = Date.parse('2026-03-08T07:30:00Z');
  assert.equal(formatDateTime(before, now, NY), '3月8日 01:30');
  assert.equal(formatDateTime(after, now, NY), '3月8日 03:30');
});

test('基里巴斯跨日，上海还在前一天', () => {
  const instant = Date.parse('2026-10-03T10:00:00Z');
  assert.equal(formatDateTime(instant, now2026, KI), '10月4日 00:00');
  assert.equal(formatDateTime(instant, now2026, SH), '10月3日 18:00');
});

test('分组：今天、本周（不含今天，周一起）、更早；未来归今天', () => {
  const sundayNoon = Date.parse('2026-10-04T04:00:00Z');
  assert.equal(timeGroup(Date.parse('2026-10-04T02:00:00Z'), sundayNoon, SH), '今天');
  assert.equal(timeGroup(Date.parse('2026-10-03T15:00:00Z'), sundayNoon, SH), '本周');
  assert.equal(timeGroup(Date.parse('2026-09-27T15:00:00Z'), sundayNoon, SH), '更早');
  assert.equal(timeGroup(Date.parse('2026-10-05T00:00:00Z'), sundayNoon, SH), '今天');

  const mondayNoon = Date.parse('2026-10-05T04:00:00Z');
  assert.equal(timeGroup(Date.parse('2026-10-04T02:00:00Z'), mondayNoon, SH), '更早');
  assert.equal(timeGroup(Date.parse('2026-10-05T01:00:00Z'), mondayNoon, SH), '今天');
  const groups = groupByTime(
    [
      { id: 'today', at: Date.parse('2026-10-05T01:00:00Z') },
      { id: 'yesterday', at: Date.parse('2026-10-04T02:00:00Z') },
    ],
    (item) => item.at,
    mondayNoon,
    SH,
  );
  assert.deepEqual(
    groups.map((group) => group.name),
    ['今天', '更早'],
  );
});

test('跨过午夜后重新分组', () => {
  const record = Date.parse('2026-10-04T14:00:00Z');
  const before = Date.parse('2026-10-04T15:59:00Z');
  const after = Date.parse('2026-10-04T16:00:00Z');
  assert.equal(formatClock(before, SH), '23:59');
  assert.equal(timeGroup(record, before, SH), '今天');
  assert.equal(timeGroup(record, after, SH), '更早');
  assert.equal(formatDate(record, after, SH), '10月4日');
  assert.ok(msUntilNextMidnight(before, SH) <= 60_000);
  assert.ok(msUntilNextMidnight(before, SH) > 0);
});

test('纽约跨午夜与跨年', () => {
  const record = Date.parse('2025-12-31T16:30:00Z');
  const before = Date.parse('2026-01-01T04:59:00Z');
  const after = Date.parse('2026-01-01T05:00:00Z');
  assert.equal(formatDateTime(record, before, NY), '12月31日 11:30');
  assert.equal(timeGroup(record, before, NY), '今天');
  assert.equal(formatDateTime(record, after, NY), '2025年12月31日 11:30');
  assert.equal(timeGroup(record, after, NY), '本周');
});

test('导出文件名按传入时区，不按运行环境', () => {
  const instant = Date.parse('2026-10-04T13:08:00Z');
  assert.equal(exportFileName(instant, SH), '观阅-2026-10-04-210800.json');
  assert.equal(exportFileName(instant, UTC), '观阅-2026-10-04-130800.json');
  assert.equal(exportFileName(instant, KI), '观阅-2026-10-05-030800.json');
});
