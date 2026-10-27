import { TIMELINE_FETCH_SIZE, categoryFilterItems, formatClock, formatDate, pageFromFetch, zonedParts } from '@guanyue/shared';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCategoryCatalog, useCategoryReady } from '@/category/catalog';
import { Icon } from '@/components/Icon';
import { DateHeader, EmptyMark, TimelineTicket } from '@/components/rows';
import { ActionSheet, AnchoredMenu, Dialog, RadioRow, Sheet, useAnchor, useToast } from '@/components/ui';
import { entryDeletePreview, entryMenuCaption } from '@/copy/dialogs';
import { deleteEntry, getMeta, queryTimeline, readImageCacheRevision, setMeta, type TimelineItem } from '@/db/repository';
import { imageContentRevision } from '@/images/uriRevision';
import { removeImages } from '@/images/files';
import { SharePreview } from '@/share/SharePreview';
import { useDataSignal } from '@/db/signal';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { armTimelineReset, beginTimelineRefresh, canLoadEarlier, finishTimelineReset, loadTimelineFirst, timelineShowsSpinner } from '@/list/timelineRefresh';
import { mergeIfCurrent } from '@/list/timelineMerge';
import { useFontScale, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';
import { APP_BAR_BASE, structuralSize } from '@guanyue/shared';

type Row =
  | { kind: 'date'; key: string; label: string; year?: string; date: string }
  | { kind: 'entry'; key: string; item: TimelineItem };

export default function TimelineScreen() {
  const db = useSQLiteContext();
  const categories = useCategoryCatalog();
  const catalogReady = useCategoryReady();
  const version = useDataSignal();
  const { palette } = useTheme();
  const { now, timeZone } = usePhoneTime();
  const insets = useSafeAreaInsets();
  const fontScale = useFontScale();
  const titleType = useType(29, 38);
  const subType = useType(14, 20);
  const px = usePx();
  const toast = useToast();
  const reduceMotion = useReduceMotion();
  const [filter, setFilter] = useState('ALL');
  const filterItems = categoryFilterItems(categories);
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [imageGeneration, setImageGeneration] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<{ recordedAt: number; id: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState(false);
  const [menuItem, setMenuItem] = useState<TimelineItem | null>(null);
  const [confirmItem, setConfirmItem] = useState<TimelineItem | null>(null);
  const [shareItem, setShareItem] = useState<TimelineItem | null>(null);
  const [busy, setBusy] = useState(false);
  const more = useAnchor();
  const listRef = useRef<FlatList<Row>>(null);
  const listBox = useRef<View>(null);
  const scrollY = useRef(0);
  const cardRefs = useRef<Record<string, View | null>>({});
  const request = useRef(0);
  const pendingReset = useRef(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const appliedFilter = useRef(filter);

  useEffect(() => {
    if (!catalogReady) return;
    let cancel = false;
    getMeta(db, 'timelineType').then((value) => {
      if (cancel || !value) return;
      const allowed = categoryFilterItems(categories).some((item) => item.id === value);
      if (allowed) setFilter(value);
      else if (value !== 'ALL') {
        setFilter('ALL');
        void setMeta(db, 'timelineType', 'ALL', Date.now(), false);
      }
    });
    return () => {
      cancel = true;
    };
  }, [db, version, catalogReady, categories]);

  const loadFirst = useCallback(async () => {
    const token = request.current + 1;
    request.current = token;
    pendingReset.current = armTimelineReset(pendingReset.current, appliedFilter.current, filter);
    appliedFilter.current = filter;
    const loadedCount = itemsRef.current.length;
    if (beginTimelineRefresh(loadedCount).showSpinner) setLoading(true);
    setRefreshing(true);
    setLoadingMore(false);
    try {
      const page = await loadTimelineFirst({
        loadedCount,
        token,
        isCurrent: () => request.current === token,
        query: (limit) => queryTimeline(db, { type: filter === 'ALL' ? null : filter, cursor: null, limit }),
      });
      if (!page) return;
      setImageGeneration(await readImageCacheRevision(db));
      setItems(page.items);
      setHasMore(page.hasMore);
      setCursor(page.nextCursor);
      setLoading(false);
      const reset = finishTimelineReset(pendingReset.current, true);
      pendingReset.current = reset.pending;
      if (reset.scrollToTop) {
        setExpanded(new Set());
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
    } finally {
      if (request.current === token) setRefreshing(false);
    }
  }, [db, filter]);

  useEffect(() => {
    void loadFirst();
  }, [loadFirst, version]);

  useFocusEffect(useCallback(() => () => setExpanded(new Set()), []));

  async function loadMore() {
    if (!canLoadEarlier({ refreshing, hasMore, loadingMore, hasCursor: cursor != null })) return;
    const token = request.current;
    const pageCursor = cursor;
    const pageType = filter === 'ALL' ? null : filter;
    setLoadingMore(true);
    try {
      const fetched = await queryTimeline(db, { type: pageType, cursor: pageCursor, limit: TIMELINE_FETCH_SIZE });
      const page = pageFromFetch(fetched);
      setItems((current) => mergeIfCurrent(token, request.current, current, page.items) ?? current);
      if (request.current !== token) return;
      setHasMore(page.hasMore);
      setCursor(page.nextCursor);
    } finally {
      if (request.current === token) setLoadingMore(false);
    }
  }

  async function choose(next: string) {
    setFilter(next);
    setSheet(false);
    await setMeta(db, 'timelineType', next, Date.now(), false);
  }

  const rows: Row[] = [];
  let lastDay = '';
  for (const item of items) {
    const parts = zonedParts(item.recordedAt, timeZone);
    const today = zonedParts(now, timeZone);
    const date = `${parts.month}月${parts.day}日`;
    const previous = parts.year !== today.year;
    const label = formatDate(item.recordedAt, now, timeZone);
    const dayKey = `${parts.year}-${parts.month}-${parts.day}`;
    if (dayKey !== lastDay) {
      rows.push({ kind: 'date', key: `d-${dayKey}`, label, year: previous ? `${parts.year}年` : undefined, date });
      lastDay = dayKey;
    }
    rows.push({ kind: 'entry', key: item.id, item });
  }

  function toggle(id: string, next: boolean) {
    setExpanded((current) => {
      const copy = new Set(current);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
    if (next) return;
    const view = cardRefs.current[id];
    view?.measureInWindow((_x, cardTop) => {
      listBox.current?.measureInWindow((_lx: number, listTop: number) => {
        const delta = listTop - cardTop;
        if (delta > 0) listRef.current?.scrollToOffset({ offset: Math.max(0, scrollY.current - delta + 8), animated: !reduceMotion });
      });
    });
  }

  async function removeEntry() {
    if (!confirmItem || busy) return;
    setBusy(true);
    try {
      const paths = await deleteEntry(db, confirmItem.id);
      await removeImages(paths);
      setConfirmItem(null);
      toast({ tone: 'ok', message: '已删除' });
    } catch {
      toast({ tone: 'err', message: '没有删除，请再试一次' });
    } finally {
      setBusy(false);
    }
  }

  const filterLabel = filterItems.find((item) => item.id === filter)?.label ?? '全部';

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE + 20, fontScale), paddingTop: structuralSize(8, fontScale), paddingLeft: 24, paddingRight: 8, flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingTop: 8 }}>
          <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700' }}>时间线</Text>
          <Text style={{ marginTop: 2, color: palette.text2, fontSize: subType.fontSize, lineHeight: subType.lineHeight }}>把看过的日子，慢慢串起来。</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`调整：类型筛选，当前${filterLabel}`}
          onPress={() => setSheet(true)}
          style={{ minHeight: 48, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }}>
          {filter === 'ALL' ? (
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="filter" size={17} color={palette.accent} />
            </View>
          ) : (
            <View style={{ height: 40, borderRadius: 20, paddingLeft: 10, paddingRight: 12, backgroundColor: palette.accent, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="filter" size={15} color={palette.accentInk} />
              <Text style={{ color: palette.accentInk, fontSize: px(13), fontWeight: '700' }}>{filterLabel}</Text>
            </View>
          )}
        </Pressable>
        <Pressable ref={more.ref} accessibilityRole="button" accessibilityLabel="更多" onPress={more.measure} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="more" size={22} color={palette.text2} />
        </Pressable>
      </View>
      {timelineShowsSpinner(loading, items.length) ? (
        <ActivityIndicator color={palette.accent} style={{ marginTop: 48 }} />
      ) : items.length === 0 ? (
        <EmptyMark
          title={filter === 'ALL' ? '还没有记录' : '这个类型还没有记录'}
          body={filter === 'ALL' ? '去「作品」里选一部作品，添加第一条吧' : `当前只看「${filterLabel}」。`}
          action={
            filter === 'ALL' ? (
              <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: palette.lineField, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: palette.accent, fontWeight: '600' }}>去作品</Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => void choose('ALL')} style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: palette.lineField, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: palette.accent, fontWeight: '600' }}>看全部</Text>
              </Pressable>
            )
          }
        />
      ) : (
        <View ref={listBox} style={{ flex: 1 }}>
        <FlatList
          ref={listRef}
          data={rows}
          keyExtractor={(item) => item.key}
          stickyHeaderIndices={rows.flatMap((row, index) => (row.kind === 'date' ? [index] : []))}
          removeClippedSubviews={false}
          onScroll={(event) => {
            scrollY.current = event.nativeEvent.contentOffset.y;
          }}
          contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
          renderItem={({ item }) =>
            item.kind === 'date' ? (
              <DateHeader label={item.label} year={item.year} date={item.date} />
            ) : (
              <View ref={(node) => { cardRefs.current[item.item.id] = node; }}>
                <TimelineTicket
                  title={item.item.title}
                  type={item.item.type}
                  recordedAt={item.item.recordedAt}
                  note={item.item.note}
                  images={item.item.images}
                  imageSizes={item.item.imageSizes}
                  imageRevision={imageContentRevision(imageGeneration, item.item.updatedAt)}
                  timeZone={timeZone}
                  expanded={expanded.has(item.item.id)}
                  onToggle={(next) => toggle(item.item.id, next)}
                  onOpen={() => router.push(`/work/${item.item.workId}`)}
                  onMore={() => setMenuItem(item.item)}
                />
              </View>
            )
          }
          ListFooterComponent={
            hasMore ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="加载更早的记录"
                accessibilityState={{ busy: loadingMore, disabled: loadingMore || refreshing }}
                disabled={loadingMore || refreshing}
                onPress={() => void loadMore()}
                style={{ marginHorizontal: 16, marginTop: 8, height: 48, borderRadius: 14, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
                {loadingMore ? <ActivityIndicator color={palette.accent} /> : (
                  <>
                    <Text style={{ color: palette.accent, fontSize: px(15), fontWeight: '600' }}>更早的记录</Text>
                    <Icon name="down" size={16} color={palette.accent} />
                  </>
                )}
              </Pressable>
            ) : (
              <View style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <View style={{ width: 36, height: 1, backgroundColor: palette.line }} />
                <Text style={{ color: palette.text3, fontSize: px(12) }}>没有更早的记录了</Text>
                <View style={{ width: 36, height: 1, backgroundColor: palette.line }} />
              </View>
            )
          }
        />
        </View>
      )}
      <Sheet visible={sheet} title="只看这类记录" scroll onClose={() => setSheet(false)}>
        {filterItems.map((item) => (
          <RadioRow key={item.id} label={item.label} selected={filter === item.id} onPress={() => void choose(item.id)} />
        ))}
      </Sheet>
      <AnchoredMenu pin="end" visible={more.open} anchor={more.anchor} onClose={() => more.setOpen(false)} items={[{ label: '数据与备份', icon: 'db', onPress: () => router.push('/settings') }]} />
      <ActionSheet
        visible={menuItem != null && confirmItem == null && shareItem == null}
        caption={menuItem ? entryMenuCaption(formatDate(menuItem.recordedAt, now, timeZone), formatClock(menuItem.recordedAt, timeZone)) : ''}
        onClose={() => setMenuItem(null)}
        items={[
          { label: '分享', icon: 'share', onPress: () => menuItem && setShareItem(menuItem) },
          { label: '编辑', icon: 'pen', onPress: () => menuItem && router.push(`/entry/${menuItem.id}`) },
          { label: '删除', icon: 'trash', danger: true, onPress: () => menuItem && setConfirmItem(menuItem) },
        ]}
      />
      {shareItem ? (
      <SharePreview
        key={shareItem.id}
        visible
        onClose={() => setShareItem(null)}
        title={shareItem.title}
        type={shareItem.type}
        note={shareItem.note}
        recordedAt={shareItem.recordedAt}
        images={shareItem.images}
        imageSizes={shareItem.imageSizes}
        imageRevision={imageContentRevision(imageGeneration, shareItem.updatedAt)}
      />
      ) : null}
      <Dialog
        visible={confirmItem != null}
        title="删除这条记录？"
        icon="trash"
        iconTone="danger"
        body="删除后无法恢复。"
        cancelLabel="取消"
        confirmLabel="删除"
        danger
        busy={busy}
        a11yBusyLabel="正在删除"
        onCancel={() => setConfirmItem(null)}
        onConfirm={() => void removeEntry()}>
        {confirmItem ? (
          <View style={{ marginTop: 12, borderRadius: 12, backgroundColor: palette.surface2, paddingVertical: 10, paddingHorizontal: 12 }}>
            <Text style={{ textAlign: 'center', color: palette.text, fontSize: px(12), lineHeight: px(16), fontWeight: '600' }}>
              {formatDate(confirmItem.recordedAt, now, timeZone)} {formatClock(confirmItem.recordedAt, timeZone)}
            </Text>
            <Text numberOfLines={2} ellipsizeMode="tail" style={{ marginTop: 4, textAlign: 'center', color: palette.text2, fontSize: px(13), lineHeight: px(18) }}>{entryDeletePreview(confirmItem.note)}</Text>
          </View>
        ) : null}
      </Dialog>
    </View>
  );
}
