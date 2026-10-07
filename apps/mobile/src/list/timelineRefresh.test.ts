import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TIMELINE_FETCH_SIZE, pageFromFetch } from '@guanyue/shared';

import { armTimelineReset, beginTimelineRefresh, canLoadEarlier, finishTimelineReset, loadTimelineFirst, timelineRefreshLimit, timelineShouldResetScroll, timelineShowsSpinner } from './timelineRefresh';

describe('时间线刷新', () => {
  it('IMG-F01 已有记录时不转圈、不卸列表；只有首屏才转圈', () => {
    expect(beginTimelineRefresh(0)).toEqual({ showSpinner: true });
    expect(beginTimelineRefresh(12)).toEqual({ showSpinner: false });
    expect(timelineShowsSpinner(true, 0)).toBe(true);
    expect(timelineShowsSpinner(true, 4)).toBe(false);
    expect(timelineShowsSpinner(false, 0)).toBe(false);

    const source = readFileSync(join(process.cwd(), 'src/app/timeline.tsx'), 'utf8');
    expect(source).toContain('if (beginTimelineRefresh(loadedCount).showSpinner) setLoading(true)');
    expect(source).toContain('timelineShowsSpinner(loading, items.length)');
    expect(source).toContain('loadTimelineFirst');
    expect(source).toContain('isCurrent: () => request.current === token');
    expect(source).not.toContain('setItems([])');
  });

  it('IMG-F01 已有数据时查询不转圈，晚到的响应丢掉', async () => {
    const query = jest.fn(async (limit: number) => {
      expect(limit).toBeGreaterThan(0);
      return [{ id: 'a', recordedAt: 3 }, { id: 'b', recordedAt: 2 }];
    });
    let token = 1;
    const fresh = await loadTimelineFirst({
      loadedCount: 4,
      token: 1,
      isCurrent: () => token === 1,
      query,
    });
    expect(fresh?.showSpinner).toBe(false);
    expect(fresh?.items.map((item) => item.id)).toEqual(['a', 'b']);
    token = 2;
    const stale = await loadTimelineFirst({
      loadedCount: 4,
      token: 1,
      isCurrent: () => token === 1,
      query,
    });
    expect(stale).toBeNull();
    const first = await loadTimelineFirst({
      loadedCount: 0,
      token: 2,
      isCurrent: () => true,
      query,
    });
    expect(first?.showSpinner).toBe(true);
  });

  it('已加载超过一页时按条数加一刷新，列表不缩回第一页', () => {
    expect(timelineRefreshLimit(0)).toEqual({ limit: TIMELINE_FETCH_SIZE, pageSize: TIMELINE_FETCH_SIZE - 1 });
    expect(timelineRefreshLimit(10).limit).toBe(TIMELINE_FETCH_SIZE);
    const deep = timelineRefreshLimit(80);
    expect(deep).toEqual({ limit: 81, pageSize: 80 });
    const fetched = Array.from({ length: deep.limit }, (_, index) => ({ id: `e${index}`, recordedAt: 1000 - index }));
    const page = pageFromFetch(fetched, deep.pageSize);
    expect(page.items).toHaveLength(80);
    expect(page.hasMore).toBe(true);
  });

  it('切换筛选后回到顶部并收起展开，同一筛选的刷新不滚', () => {
    expect(timelineShouldResetScroll('ALL', 'MANGA')).toBe(true);
    expect(timelineShouldResetScroll('ALL', 'ALL')).toBe(false);
    const source = readFileSync(join(process.cwd(), 'src/app/timeline.tsx'), 'utf8');
    const load = source.slice(source.indexOf('const loadFirst'), source.indexOf('useEffect(() => {\n    void loadFirst();'));
    expect(load).toContain('armTimelineReset(pendingReset.current, appliedFilter.current, filter)');
    expect(load).toContain('setExpanded(new Set())');
    expect(load).toContain('scrollToOffset({ offset: 0, animated: false })');
    expect(load.indexOf('setItems(page.items)')).toBeLessThan(load.indexOf('scrollToOffset({ offset: 0, animated: false })'));
  });

  it('切筛选碰上刷新时，等结果写入列表再回顶部并清标记', () => {
    expect(armTimelineReset(false, 'ALL', 'MANGA')).toBe(true);
    expect(armTimelineReset(true, 'MANGA', 'MANGA')).toBe(true);
    expect(armTimelineReset(false, 'MANGA', 'MANGA')).toBe(false);
    expect(finishTimelineReset(true, false)).toEqual({ pending: true, scrollToTop: false });
    expect(finishTimelineReset(true, true)).toEqual({ pending: false, scrollToTop: true });
    expect(finishTimelineReset(false, true)).toEqual({ pending: false, scrollToTop: false });
    const source = readFileSync(join(process.cwd(), 'src/app/timeline.tsx'), 'utf8');
    const load = source.slice(source.indexOf('const loadFirst'), source.indexOf('useEffect(() => {\n    void loadFirst();'));
    expect(load.indexOf('if (!page) return')).toBeLessThan(load.indexOf('setItems(page.items)'));
    expect(load.indexOf('setItems(page.items)')).toBeLessThan(load.indexOf('finishTimelineReset(pendingReset.current, true)'));
    expect(load.indexOf('finishTimelineReset(pendingReset.current, true)')).toBeLessThan(load.indexOf('pendingReset.current = reset.pending'));
    expect(load.indexOf('pendingReset.current = reset.pending')).toBeLessThan(load.indexOf('scrollToOffset({ offset: 0, animated: false })'));
    expect(load.slice(0, load.indexOf('if (!page) return'))).not.toContain('pendingReset.current = false');
  });

  it('刷新还没结束时不能加载更早的记录', () => {
    expect(canLoadEarlier({ refreshing: true, hasMore: true, loadingMore: false, hasCursor: true })).toBe(false);
    expect(canLoadEarlier({ refreshing: false, hasMore: true, loadingMore: false, hasCursor: true })).toBe(true);
    expect(canLoadEarlier({ refreshing: false, hasMore: true, loadingMore: true, hasCursor: true })).toBe(false);
    const source = readFileSync(join(process.cwd(), 'src/app/timeline.tsx'), 'utf8');
    expect(source).toContain('canLoadEarlier({ refreshing, hasMore, loadingMore, hasCursor: cursor != null })');
    expect(source).toContain('disabled={loadingMore || refreshing}');
  });
});
