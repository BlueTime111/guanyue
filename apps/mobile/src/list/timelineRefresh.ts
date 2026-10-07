import { TIMELINE_FETCH_SIZE } from '@guanyue/shared';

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

/** 转圈只盖住空列表。有记录时即使这次请求还没回来，也继续显示原来的列表。 */
export function timelineShowsSpinner(loading: boolean, itemCount: number): boolean {
  return loading && itemCount === 0;
}
