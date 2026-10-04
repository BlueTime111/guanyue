export const TIMELINE_PAGE_SIZE = 50;
/** 每次多取一条，用来判断还有没有更早的记录。 */
export const TIMELINE_FETCH_SIZE = TIMELINE_PAGE_SIZE + 1;

export interface TimelineCursor {
  recordedAt: number;
  id: string;
}

export interface TimelineRow {
  recordedAt: number;
  id: string;
}

/** 倒序：(recordedAt, id) 都大的在前。 */
export function compareTimelineDesc(a: TimelineRow, b: TimelineRow): number {
  if (a.recordedAt !== b.recordedAt) return b.recordedAt - a.recordedAt;
  if (a.id === b.id) return 0;
  return a.id < b.id ? 1 : -1;
}

/** 游标之后（更早）的行。同时间靠 id 区分，不重不漏。 */
export function isBeforeCursor(row: TimelineRow, cursor: TimelineCursor): boolean {
  if (row.recordedAt !== cursor.recordedAt) return row.recordedAt < cursor.recordedAt;
  return row.id < cursor.id;
}

export interface TimelinePage<T> {
  items: T[];
  hasMore: boolean;
  nextCursor: TimelineCursor | null;
}

/**
 * `fetched` 是按倒序取出的最多 51 行。
 * 满 51 行才还有下一页；正好 50 行没有「更早的记录」。
 */
export function pageFromFetch<T extends TimelineRow>(fetched: readonly T[], pageSize = TIMELINE_PAGE_SIZE): TimelinePage<T> {
  const hasMore = fetched.length > pageSize;
  const items = hasMore ? fetched.slice(0, pageSize) : [...fetched];
  const last = items[items.length - 1];
  return {
    items,
    hasMore,
    nextCursor: hasMore && last ? { recordedAt: last.recordedAt, id: last.id } : null,
  };
}

/** 在已按倒序排好的全量结果上翻页，供测试和内存筛选使用。 */
export function sliceTimeline<T extends TimelineRow>(
  rowsDesc: readonly T[],
  cursor: TimelineCursor | null,
  pageSize = TIMELINE_PAGE_SIZE,
): TimelinePage<T> {
  const filtered = cursor ? rowsDesc.filter((row) => isBeforeCursor(row, cursor)) : rowsDesc;
  return pageFromFetch(filtered.slice(0, pageSize + 1), pageSize);
}
