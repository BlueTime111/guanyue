import { WORK_TYPE_LABEL, countGraphemes, formatClock, formatDate, formatDateTime } from '@guanyue/shared';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { DetailTicket, EmptyMark } from '@/components/rows';
import { ActionSheet, Dialog, PrimaryButton, useToast } from '@/components/ui';
import { deleteWorkBody, entryDeletePreview, entryMenuCaption } from '@/copy/dialogs';
import { deleteEntry, deleteWork, getWork, listEntries, readImageCacheRevision } from '@/db/repository';
import { imageContentRevision } from '@/images/uriRevision';
import { removeImages } from '@/images/files';
import { SharePreview } from '@/share/SharePreview';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useDataSignal } from '@/db/signal';
import { useSerif } from '@/theme/font';
import { useFontScale, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';
import { APP_BAR_BASE, structuralSize, type Entry, type Work } from '@guanyue/shared';

export default function WorkDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const version = useDataSignal();
  const { palette } = useTheme();
  const { now, timeZone } = usePhoneTime();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const serif = useSerif();
  const fontScale = useFontScale();
  const nameSize = useType(29, 38);
  const smallName = useType(22, 30);
  const metaType = useType(14, 20);
  const px = usePx();
  const reduceMotion = useReduceMotion();
  const [work, setWork] = useState<Work | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [imageGeneration, setImageGeneration] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [menuEntry, setMenuEntry] = useState<Entry | null>(null);
  const [shareEntry, setShareEntry] = useState<Entry | null>(null);
  const [workMenu, setWorkMenu] = useState(false);
  const [confirmEntry, setConfirmEntry] = useState<Entry | null>(null);
  const [confirmWork, setConfirmWork] = useState(false);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<FlatList<Entry>>(null);
  const listBox = useRef<View>(null);
  const scrollY = useRef(0);
  const cardRefs = useRef<Record<string, View | null>>({});

  const load = useCallback(async () => {
    if (!id) return;
    const found = await getWork(db, id);
    setImageGeneration(await readImageCacheRevision(db));
    setWork(found);
    setEntries(found ? await listEntries(db, found.id) : []);
  }, [db, id]);

  useEffect(() => {
    void load();
  }, [load, version]);

  useFocusEffect(useCallback(() => () => setExpanded(new Set()), []));

  function toggle(entryId: string, next: boolean, view: View | null) {
    setExpanded((current) => {
      const copy = new Set(current);
      if (next) copy.add(entryId);
      else copy.delete(entryId);
      return copy;
    });
    if (next || !view) return;
    view.measureInWindow((_x, cardTop) => {
      listBox.current?.measureInWindow((_lx: number, listTop: number) => {
        const delta = listTop - cardTop;
        if (delta > 0) {
          listRef.current?.scrollToOffset({ offset: Math.max(0, scrollY.current - delta + 8), animated: !reduceMotion });
        }
      });
    });
  }

  async function removeEntry() {
    if (!confirmEntry || busy) return;
    setBusy(true);
    try {
      const paths = await deleteEntry(db, confirmEntry.id);
      await removeImages(paths);
      setConfirmEntry(null);
      toast({ tone: 'ok', message: '已删除' });
    } catch {
      toast({ tone: 'err', message: '没有删除，请再试一次' });
    } finally {
      setBusy(false);
    }
  }

  async function removeWork() {
    if (!work || busy) return;
    setBusy(true);
    try {
      const paths = await deleteWork(db, work.id);
      await removeImages(paths);
      setConfirmWork(false);
      toast({ tone: 'ok', message: '已删除' });
      router.replace('/');
    } catch {
      toast({ tone: 'err', message: '没有删除，请再试一次' });
      setBusy(false);
    }
  }

  if (!work) {
    return <View style={{ flex: 1, backgroundColor: palette.bg }} />;
  }

  const long = countGraphemes(work.title) > 24;
  const name = long ? smallName : nameSize;
  const latest = entries[0];
  const summary = entries.length === 0 ? '0 条记录' : `${entries.length} 条记录 · 最近 ${formatDateTime(latest?.recordedAt ?? now, now, timeZone)}`;

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE, fontScale), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={22} color={palette.accent} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="作品操作" onPress={() => setWorkMenu(true)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="more" size={22} color={palette.text2} />
        </Pressable>
      </View>
      <View ref={listBox} style={{ flex: 1 }}>
      <FlatList
        ref={listRef}
        data={entries}
        keyExtractor={(item) => item.id}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + 100, paddingHorizontal: 24 }}
        ListHeaderComponent={
          <View>
            <Text style={{ color: typeColor(palette, work.type), fontSize: px(12), fontWeight: '700', letterSpacing: 1 }}>{WORK_TYPE_LABEL[work.type]}</Text>
            <Text style={{ marginTop: 6, color: palette.text, fontFamily: serif, fontSize: name.fontSize, lineHeight: name.lineHeight, includeFontPadding: false }}>{work.title}</Text>
            <Text style={{ marginTop: 6, color: palette.text2, fontSize: metaType.fontSize, lineHeight: metaType.lineHeight }}>{summary}</Text>
            <View style={{ marginTop: 18, height: 8, flexDirection: 'row', justifyContent: 'space-between' }}>
              {Array.from({ length: 28 }).map((_, index) => (
                <View key={index} style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: palette.perf }} />
              ))}
            </View>
            <View style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="history" size={14} color={palette.accent} />
                <Text style={{ color: palette.accent, fontSize: px(12), fontWeight: '700', letterSpacing: 2 }}>记录足迹</Text>
              </View>
              <Text style={{ color: palette.text2, fontSize: px(12) }}>最新在前</Text>
            </View>
            {entries.length === 0 ? <EmptyMark title="还没有记录，添加第一条吧" body="看完一话、一部或一集，就点「添加记录」。" /> : null}
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => (
          <View
            ref={(node) => {
              cardRefs.current[item.id] = node;
            }}>
            <DetailTicket
              recordedAt={item.recordedAt}
              updatedAt={item.updatedAt}
              note={item.note}
              images={item.images}
              imageSizes={item.imageSizes}
              imageRevision={imageContentRevision(imageGeneration, item.updatedAt)}
              now={now}
              timeZone={timeZone}
              expanded={expanded.has(item.id)}
              onToggle={(next) => toggle(item.id, next, cardRefs.current[item.id] ?? null)}
              onMore={() => setMenuEntry(item)}
            />
          </View>
        )}
      />
      </View>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 16) }}>
        <PrimaryButton label="添加记录" icon="plus" onPress={() => router.push(`/work/${work.id}/record`)} />
      </View>
      <ActionSheet
        visible={workMenu}
        caption={work.title}
        captionSerif
        onClose={() => setWorkMenu(false)}
        items={[
          { label: '编辑作品', icon: 'pen', onPress: () => router.push(`/work/${work.id}/edit`) },
          { label: '删除作品', icon: 'trash', danger: true, onPress: () => setConfirmWork(true) },
        ]}
      />
      <ActionSheet
        visible={menuEntry != null && confirmEntry == null}
        caption={menuEntry ? entryMenuCaption(formatDate(menuEntry.recordedAt, now, timeZone), formatClock(menuEntry.recordedAt, timeZone)) : ''}
        onClose={() => setMenuEntry(null)}
        items={[
          { label: '分享', icon: 'share', onPress: () => menuEntry && setShareEntry(menuEntry) },
          { label: '编辑', icon: 'pen', onPress: () => menuEntry && router.push(`/entry/${menuEntry.id}`) },
          { label: '删除', icon: 'trash', danger: true, onPress: () => menuEntry && setConfirmEntry(menuEntry) },
        ]}
      />
      {shareEntry ? (
      <SharePreview
        key={shareEntry.id}
        visible
        onClose={() => setShareEntry(null)}
        title={work.title}
        type={work.type}
        note={shareEntry?.note ?? ''}
        recordedAt={shareEntry?.recordedAt ?? 0}
        images={shareEntry.images}
        imageSizes={shareEntry.imageSizes}
        imageRevision={imageContentRevision(imageGeneration, shareEntry.updatedAt)}
      />
      ) : null}
      <Dialog
        visible={confirmEntry != null}
        title="删除这条记录？"
        icon="trash"
        iconTone="danger"
        body="删除后无法恢复。"
        cancelLabel="取消"
        confirmLabel="删除"
        danger
        busy={busy}
        a11yBusyLabel="正在删除"
        onCancel={() => setConfirmEntry(null)}
        onConfirm={() => void removeEntry()}>
        {confirmEntry ? (
          <View style={{ marginTop: 12, borderRadius: 12, backgroundColor: palette.surface2, paddingVertical: 10, paddingHorizontal: 12 }}>
            <Text style={{ textAlign: 'center', color: palette.text, fontSize: px(12), lineHeight: px(16), fontWeight: '600' }}>
              {formatDate(confirmEntry.recordedAt, now, timeZone)} {formatClock(confirmEntry.recordedAt, timeZone)}
            </Text>
            <Text numberOfLines={2} ellipsizeMode="tail" style={{ marginTop: 4, textAlign: 'center', color: palette.text2, fontSize: px(13), lineHeight: px(18) }}>{entryDeletePreview(confirmEntry.note)}</Text>
          </View>
        ) : null}
      </Dialog>
      <Dialog
        visible={confirmWork}
        title={`删除《${work.title}》？`}
        icon="trash"
        iconTone="danger"
        body={deleteWorkBody(entries.length)}
        cancelLabel="取消"
        confirmLabel="删除"
        danger
        busy={busy}
        a11yBusyLabel="正在删除"
        onCancel={() => setConfirmWork(false)}
        onConfirm={() => void removeWork()}
      />
    </View>
  );
}

function typeColor(palette: { manga: string; movie: string; series: string; game: string }, type: Work['type']): string {
  if (type === 'MOVIE') return palette.movie;
  if (type === 'SERIES') return palette.series;
  if (type === 'GAME') return palette.game;
  return palette.manga;
}
