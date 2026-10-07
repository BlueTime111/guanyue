import { TIMELINE_FETCH_SIZE, pageFromFetch, type TimelineCursor, type TimelineRow } from '@guanyue/shared';

/** 首屏还没有记录才转圈。已经画出列表之后静默换数据，不卸掉 FlatList。 */
export function beginTimelineRefresh(itemCount: number): { showSpinner: boolean } {
  return { showSpinner: itemCount === 0 };
}

/**
 * 静默刷新要保住已经加载的行。条数不超过一页时仍取 51。
 * 多出来的 1 条用来判断还有没有更早的记录，pageSize 是 limit 减 1。
 */
export function timelineRefreshLimit(loadedCount: number, fetchSize = TIMELINE_FETCH_SIZE): { limit: number; pageSize: number } {
  const loaded = Number.isFinite(loadedCount) && loadedCount > 0 ? Math.floor(loadedCount) : 0;
  const limit = Math.max(fetchSize, loaded + 1);
  return { limit, pageSize: limit - 1 };
}

/** 刷新进行中不再翻更早的一页，避免页和页之间出现空档。 */
export function canLoadEarlier(input: { refreshing: boolean; hasMore: boolean; loadingMore: boolean; hasCursor: boolean }): boolean {
  return !input.refreshing && input.hasMore && !input.loadingMore && input.hasCursor;
}

/** 筛选变了才回到顶部并收起展开。同一筛选下的静默刷新保持滚动位置。 */
export function timelineShouldResetScroll(previousFilter: string, nextFilter: string): boolean {
  return previousFilter !== nextFilter;
}

/** 筛选变了先记下回顶。这次刷新还没写进列表时又来一次，标记留着。 */
export function armTimelineReset(pending: boolean, previousFilter: string, nextFilter: string): boolean {
  return pending || timelineShouldResetScroll(previousFilter, nextFilter);
}

/** 结果写进列表之后才回顶，并清掉标记。没写进去就保持原标记。 */
export function finishTimelineReset(pending: boolean, wroteList: boolean): { pending: boolean; scrollToTop: boolean } {
  if (!wroteList || !pending) return { pending, scrollToTop: false };
  return { pending: false, scrollToTop: true };
}

/** 向查询要一页。已有记录时不转圈。请求号对不上就丢掉，不覆盖更新的结果。 */
export async function loadTimelineFirst<T extends TimelineRow>(input: {
  loadedCount: number;
  token: number;
  isCurrent: () => boolean;
  query: (limit: number) => Promise<readonly T[]>;
}): Promise<{ items: T[]; hasMore: boolean; nextCursor: TimelineCursor | null; showSpinner: boolean } | null> {
  const showSpinner = beginTimelineRefresh(input.loadedCount).showSpinner;
  const window = timelineRefreshLimit(input.loadedCount);
  const fetched = await input.query(window.limit);
  if (!input.isCurrent()) return null;
  const page = pageFromFetch(fetched, window.pageSize);
  return { items: page.items, hasMore: page.hasMore, nextCursor: page.nextCursor, showSpinner };
}

/** 转圈只盖住空列表。有记录时即使这次请求还没回来，也继续显示原来的列表。 */
export function timelineShowsSpinner(loading: boolean, itemCount: number): boolean {
  return loading && itemCount === 0;
}
