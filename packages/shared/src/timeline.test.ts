import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TIMELINE_FETCH_SIZE, TIMELINE_PAGE_SIZE, sliceTimeline } from './timeline.ts';

function rows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: String(count - index).padStart(4, '0'),
    recordedAt: 1_000_000 - index,
  }));
}

test('每页 50，查询按 51 判断还有没有下一页', () => {
  assert.equal(TIMELINE_PAGE_SIZE, 50);
  assert.equal(TIMELINE_FETCH_SIZE, 51);

  const exact = sliceTimeline(rows(50), null);
  assert.equal(exact.items.length, 50);
  assert.equal(exact.hasMore, false);
  assert.equal(exact.nextCursor, null);

  const oneMore = sliceTimeline(rows(51), null);
  assert.equal(oneMore.items.length, 50);
  assert.equal(oneMore.hasMore, true);
  const rest = sliceTimeline(rows(51), oneMore.nextCursor);
  assert.equal(rest.items.length, 1);
  assert.equal(rest.hasMore, false);
});

test('120 条按游标翻页，不重不漏', () => {
  const all = rows(120);
  const seen: string[] = [];
  let cursor = sliceTimeline(all, null).nextCursor;
  seen.push(...sliceTimeline(all, null).items.map((item) => item.id));
  while (cursor) {
    const page = sliceTimeline(all, cursor);
    seen.push(...page.items.map((item) => item.id));
    cursor = page.nextCursor;
  }
  assert.equal(seen.length, 120);
  assert.equal(new Set(seen).size, 120);
  assert.deepEqual(seen, all.map((item) => item.id));
});

test('同一时间靠 id 区分，后一页不会再看到前一页', () => {
  const all = [
    { id: 'b', recordedAt: 5 },
    { id: 'a', recordedAt: 5 },
    { id: 'c', recordedAt: 4 },
  ];
  const first = sliceTimeline(all, null, 2);
  assert.deepEqual(
    first.items.map((item) => item.id),
    ['b', 'a'],
  );
  const second = sliceTimeline(all, first.nextCursor, 2);
  assert.deepEqual(
    second.items.map((item) => item.id),
    ['c'],
  );
  assert.equal(second.hasMore, false);
});
