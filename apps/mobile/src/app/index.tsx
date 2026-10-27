import { builtinCategories, categoryFilterItems } from '@guanyue/shared';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCategoryCatalog, useCategoryReady } from '@/category/catalog';
import { Icon } from '@/components/Icon';
import { EmptyMark, ListWorkRow, SectionLabel } from '@/components/rows';
import { AnchoredMenu, PrimaryButton, RadioRow, Sheet, useAnchor } from '@/components/ui';
import { FilterChipRow } from '@/list/FilterChipRow';
import { getMeta, listWorkSummaries, setMeta } from '@/db/repository';
import { useDataSignal } from '@/db/signal';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { readWorksSession, updateWorksSession } from '@/list/session';
import { stickyHeaderIndices } from '@/list/sticky';
import { SORT_LABEL, filterWorks, isWorksSort, sectionWorks, type TypeFilter, type WorksSort } from '@/list/works';
import { useFontScale, usePx, useStructuralScale, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';
import { structuralSize, APP_BAR_BASE } from '@guanyue/shared';

export default function WorksScreen() {
  const db = useSQLiteContext();
  const categories = useCategoryCatalog();
  const catalogReady = useCategoryReady();
  const version = useDataSignal();
  const { palette } = useTheme();
  const { timeZone, now } = usePhoneTime();
  const insets = useSafeAreaInsets();
  const fontScale = useFontScale();
  const k = useStructuralScale();
  const titleType = useType(29, 38);
  const subType = useType(14, 20);
  const metaType = useType(13, 18);
  const searchType = useType(16, 22);
  const px = usePx();
  const [works, setWorks] = useState<Awaited<ReturnType<typeof listWorkSummaries>>>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState(() => readWorksSession().query);
  const debounced = useDebouncedValue(query, 200);
  const [type, setType] = useState<TypeFilter>(() => readWorksSession().type);
  useFocusEffect(
    useCallback(() => {
      const session = readWorksSession();
      setQuery(session.query);
      setType(session.type);
    }, []),
  );
  const filters = useMemo(() => categoryFilterItems(categories), [categories]);
  const [sort, setSort] = useState<WorksSort>('recent');
  const [sortOpen, setSortOpen] = useState(false);
  const more = useAnchor();

  useEffect(() => {
    let cancel = false;
    listWorkSummaries(db).then((rows) => {
      if (!cancel) {
        setWorks(rows);
        setLoaded(true);
      }
    });
    return () => {
      cancel = true;
    };
  }, [db, version]);

  useEffect(() => {
    let cancel = false;
    getMeta(db, 'worksSort').then((value) => {
      if (!cancel && isWorksSort(value)) setSort(value);
    });
    return () => {
      cancel = true;
    };
  }, [db, version]);

  useEffect(() => {
    updateWorksSession({ query, type });
  }, [query, type]);

  useEffect(() => {
    if (!catalogReady) return;
    if (type !== 'ALL' && !filters.some((item) => item.id === type)) setType('ALL');
  }, [catalogReady, filters, type]);

  const filtered = useMemo(() => filterWorks(works, debounced, type), [works, debounced, type]);
  const sections = useMemo(() => sectionWorks(filtered, sort, debounced, now, timeZone), [filtered, sort, debounced, now, timeZone]);
  const rows = sections.flatMap((section) => [
    ...(section.title ? [{ kind: 'header' as const, key: `h-${section.title}`, title: section.title }] : []),
    ...section.items.map((work) => ({ kind: 'work' as const, key: work.id, work })),
  ]);
  const sticky = stickyHeaderIndices(
    rows.map((row) => row.kind),
    'header',
    true,
  );
  const emptyLibrary = loaded && works.length === 0;
  const noMatch = loaded && works.length > 0 && filtered.length === 0;

  async function chooseSort(next: WorksSort) {
    setSort(next);
    setSortOpen(false);
    await setMeta(db, 'worksSort', next, Date.now(), false);
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ paddingLeft: 24, paddingRight: 8, paddingTop: structuralSize(8, fontScale), minHeight: structuralSize(APP_BAR_BASE + 28, fontScale), flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingTop: 4 }}>
          <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700' }}>我的作品</Text>
          <Text style={{ marginTop: 2, color: palette.text2, fontSize: subType.fontSize, lineHeight: subType.lineHeight }}>每一个故事，都留一点痕迹。</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {emptyLibrary ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`调整：排序，当前${SORT_LABEL[sort]}`}
              onPress={() => setSortOpen(true)}
              style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="sort" size={18} color={palette.accent} />
              </View>
            </Pressable>
          )}
          <Pressable ref={more.ref} accessibilityRole="button" accessibilityLabel="更多" onPress={more.measure} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="more" size={22} color={palette.text2} />
          </Pressable>
        </View>
      </View>

      {emptyLibrary ? (
        <EmptyMark ticket title="添加你的第一部作品" body={`${builtinCategories().map((category) => category.name).join('、')}都可以。之后每看一次，就记一笔。`} action={<PrimaryButton label="添加作品" icon="plus" onPress={() => router.push('/work/new')} />} />
      ) : (
        <>
          <View style={{ marginHorizontal: 16, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: palette.cardLine, backgroundColor: palette.surface, flexDirection: 'row', alignItems: 'center', paddingLeft: 14 }}>
            <Icon name="search" size={19} color={palette.placeholder} />
            <TextInput
              accessibilityLabel="搜索作品名称"
              value={query}
              onChangeText={setQuery}
              placeholder="搜索作品名称"
              placeholderTextColor={palette.placeholder}
              style={{ flex: 1, marginLeft: 10, color: palette.text, fontSize: searchType.fontSize, paddingVertical: 0 }}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel="清除搜索" onPress={() => setQuery('')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="close" size={19} color={palette.text2} />
              </Pressable>
            ) : (
              <View style={{ width: 12 }} />
            )}
          </View>
          <View accessibilityRole="radiogroup">
            <FilterChipRow items={filters} selectedId={type} onSelect={setType} />
          </View>
          {noMatch ? (
            <EmptyMark
              title="没有找到作品"
              body={debounced.trim() ? `没有名称包含「${debounced.trim()}」的作品。` : `「${filters.find((item) => item.id === type)?.label ?? '全部'}」下还没有作品。`}
              action={
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setQuery('');
                    setType('ALL');
                  }}
                  style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: palette.lineField, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: palette.accent, fontWeight: '600' }}>清除筛选</Text>
                </Pressable>
              }
            />
          ) : (
            <FlatList
              data={rows}
              keyExtractor={(item) => item.key}
              stickyHeaderIndices={sticky}
              removeClippedSubviews={false}
              contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 84 + 16 + 52 * k }}
              ListHeaderComponent={
                <View style={{ minHeight: 36, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: palette.text, fontSize: metaType.fontSize, fontWeight: '600' }}>{filtered.length} 部作品</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`调整：排序，当前${SORT_LABEL[sort]}`} onPress={() => setSortOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 }}>
                    <Icon name="sort" size={14} color={palette.text2} />
                    <Text style={{ color: palette.text2, fontSize: metaType.fontSize }}>{SORT_LABEL[sort]}</Text>
                  </Pressable>
                </View>
              }
              renderItem={({ item }) =>
                item.kind === 'header' ? (
                  <SectionLabel title={item.title} />
                ) : (
                  <ListWorkRow work={item.work} sortAdded={sort === 'added'} now={now} timeZone={timeZone} onPress={() => router.push(`/work/${item.work.id}`)} />
                )
              }
            />
          )}
          {query.trim() ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="添加作品"
              onPress={() => router.push('/work/new')}
              style={{ position: 'absolute', right: 24, bottom: insets.bottom + 100, height: 52, borderRadius: 14, paddingLeft: 16, paddingRight: 20, backgroundColor: palette.accent, flexDirection: 'row', alignItems: 'center', gap: 6, elevation: 6 }}>
              <Icon name="plus" size={20} color={palette.accentInk} />
              <Text style={{ color: palette.accentInk, fontSize: px(15), fontWeight: '700' }}>添加作品</Text>
            </Pressable>
          )}
        </>
      )}

      <Sheet visible={sortOpen} title="排序" onClose={() => setSortOpen(false)}>
        {(
          [
            ['recent', '最近记录', '按最后一次记录的时间，新的在前（默认）'],
            ['added', '最近添加', '按添加作品的时间，新的在前'],
            ['name', '名称', '按拼音和字母，数字在前'],
          ] as const
        ).map(([id, label, hint]) => (
          <RadioRow key={id} label={label} hint={hint} selected={sort === id} onPress={() => void chooseSort(id)} />
        ))}
      </Sheet>
      <AnchoredMenu
        pin="end"
        visible={more.open}
        anchor={more.anchor}
        onClose={() => more.setOpen(false)}
        items={[{ label: '数据与备份', icon: 'db', onPress: () => router.push('/settings') }]}
      />
    </View>
  );
}
