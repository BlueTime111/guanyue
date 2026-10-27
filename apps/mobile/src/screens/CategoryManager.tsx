import { canCreateCategory, canHideCategory, customCategoryCount, sortCategories, CATEGORY_MAX_CUSTOM } from '@guanyue/shared';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { categoryIconName, categoryPaint, useCategoryCatalog } from '@/category/catalog';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/ui';
import { countWorksByCategory, setCategoryHidden } from '@/db/repository';
import { nowMs } from '@/lib/id';
import { readWorksSession, updateWorksSession } from '@/list/session';
import { useFontScale, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { APP_BAR_BASE, structuralSize } from '@guanyue/shared';

export function CategoryManager() {
  const db = useSQLiteContext();
  const categories = useCategoryCatalog();
  const { palette, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const fontScale = useFontScale();
  const titleType = useType(29, 38);
  const subType = useType(14, 20);
  const px = usePx();
  const toast = useToast();
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [pendingHidden, setPendingHidden] = useState<ReadonlyMap<string, boolean>>(() => new Map());

  useEffect(() => {
    let cancel = false;
    countWorksByCategory(db).then((next) => {
      if (!cancel) setCounts(next);
    });
    return () => {
      cancel = true;
    };
  }, [db, categories]);

  useEffect(() => {
    setPendingHidden((pending) => {
      if (pending.size === 0) return pending;
      const next = new Map(pending);
      for (const [id, hidden] of pending) {
        const category = categories.find((item) => item.id === id);
        if (category && category.hidden === hidden) next.delete(id);
      }
      return next.size === pending.size ? pending : next;
    });
  }, [categories]);

  const ordered = sortCategories(categories);
  const builtins = ordered.filter((category) => category.builtin);
  const custom = ordered.filter((category) => !category.builtin);
  const full = !canCreateCategory(categories);

  function clearPending(id: string) {
    setPendingHidden((pending) => {
      if (!pending.has(id)) return pending;
      const next = new Map(pending);
      next.delete(id);
      return next;
    });
  }

  async function toggle(id: string, hidden: boolean) {
    setPendingHidden((pending) => new Map(pending).set(id, hidden));
    try {
      const changed = await setCategoryHidden(db, id, hidden, nowMs());
      if (!changed) {
        if (hidden) toast({ tone: 'err', message: '至少留一个分类' });
        clearPending(id);
        return;
      }
      if (hidden && readWorksSession().type === id) updateWorksSession({ type: 'ALL' });
    } catch {
      toast({ tone: 'err', message: '没改成，请再试一次', durationMs: 2500 });
      clearPending(id);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE, fontScale), justifyContent: 'center', paddingHorizontal: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={22} color={palette.accent} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 32 }}>
        <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700' }}>分类</Text>
        <Text style={{ marginTop: 2, color: palette.text2, fontSize: subType.fontSize, lineHeight: subType.lineHeight }}>内置分类可以隐藏。自己建的可以改名、换色、删除。</Text>
        <GroupLabel title="内置分类" />
        <Card>
          {builtins.map((category) => {
            const count = counts.get(category.id) ?? 0;
            const paint = categoryPaint(palette, scheme, category.color);
            const hiddenNow = pendingHidden.get(category.id) ?? category.hidden;
            const last = !category.hidden && !canHideCategory(categories, category.id);
            const subtitle = hiddenNow
              ? `已隐藏 · ${count} 部作品`
              : last
                ? `${count === 0 ? '还没有作品' : `${count} 部作品`} · 至少留一个分类`
                : count === 0
                  ? '还没有作品'
                  : `${count} 部作品`;
            return (
              <Pressable
                key={category.id}
                accessibilityRole="switch"
                accessibilityState={{ checked: !hiddenNow, disabled: last }}
                accessibilityLabel={`在筛选和类型里显示 ${category.name}`}
                disabled={last}
                onPress={() => void toggle(category.id, !category.hidden)}
                style={{ minHeight: 60, paddingLeft: 14, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: paint.bg, alignItems: 'center', justifyContent: 'center', opacity: hiddenNow ? 0.45 : 1 }}>
                  <Icon name={categoryIconName(category.icon)} size={20} color={paint.fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: hiddenNow ? palette.text2 : palette.text, fontSize: px(16), lineHeight: px(22), fontWeight: '500' }}>{category.name}</Text>
                  <Text style={{ color: scheme === 'dark' ? palette.text2 : palette.text3, fontSize: px(12), lineHeight: px(16) }}>{subtitle}</Text>
                </View>
                <Switch on={!hiddenNow} disabled={last} />
              </Pressable>
            );
          })}
        </Card>
        <GroupLabel title="我的分类" trailing={full ? `${CATEGORY_MAX_CUSTOM} / ${CATEGORY_MAX_CUSTOM} · 已满` : `${customCategoryCount(categories)} / ${CATEGORY_MAX_CUSTOM}`} trailingStrong={full} />
        <Card>
          {custom.map((category) => {
            const count = counts.get(category.id) ?? 0;
            const paint = categoryPaint(palette, scheme, category.color);
            return (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityLabel={`${category.name}，${count === 0 ? '还没有作品' : `${count} 部作品`}`}
                onPress={() => router.push(`/categories/${category.id}`)}
                style={{ minHeight: 60, paddingLeft: 14, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: paint.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={categoryIconName(category.icon)} size={20} color={paint.fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontSize: px(16), lineHeight: px(22), fontWeight: '500' }}>{category.name}</Text>
                  <Text style={{ color: scheme === 'dark' ? palette.text2 : palette.text3, fontSize: px(12), lineHeight: px(16) }}>{count === 0 ? '还没有作品' : `${count} 部作品`}</Text>
                </View>
                <Icon name="arrow" size={18} color={palette.text3} />
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: full }}
            accessibilityLabel={full ? '新建分类，最多 12 个。删掉一个不用的，才能再建。' : '新建分类'}
            disabled={full}
            onPress={() => {
              if (!full) router.push('/categories/new');
            }}
            style={{ minHeight: 60, paddingLeft: 14, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: full ? palette.surfaceDisabled : palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={20} color={full ? palette.text4 : palette.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: full ? palette.text4 : palette.accent, fontSize: px(16), lineHeight: px(22), fontWeight: '600' }}>新建分类</Text>
              {full ? <Text style={{ color: palette.text4, fontSize: px(12), lineHeight: px(16) }}>最多 12 个。删掉一个不用的，才能再建。</Text> : null}
            </View>
          </Pressable>
        </Card>
        <Text style={{ marginTop: 12, color: palette.text3, fontSize: px(12), lineHeight: px(17) }}>内置分类排在前面，自己建的按添加顺序。隐藏后，筛选和新建作品里不再出现，已经记下的作品仍会显示。</Text>
      </ScrollView>
    </View>
  );
}

function GroupLabel({ title, trailing, trailingStrong }: { title: string; trailing?: string; trailingStrong?: boolean }) {
  const { palette } = useTheme();
  const px = usePx();
  return (
    <View style={{ marginTop: 18, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: palette.text3, fontSize: px(13), fontWeight: '600' }}>{title}</Text>
      {trailing ? <Text style={{ color: trailingStrong ? palette.text2 : palette.text3, fontSize: px(12), fontWeight: trailingStrong ? '600' : '400' }}>{trailing}</Text> : null}
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const { palette } = useTheme();
  return <View style={{ borderRadius: 14, borderWidth: 1, borderColor: palette.cardLine, backgroundColor: palette.card, overflow: 'hidden' }}>{children}</View>;
}

function Switch({ on, disabled }: { on: boolean; disabled?: boolean }) {
  const { palette } = useTheme();
  return (
    <View
      style={{
        width: 52,
        height: 32,
        borderRadius: 16,
        backgroundColor: on ? palette.accent : palette.surface2,
        borderWidth: on ? 0 : 2,
        borderColor: palette.track,
        opacity: disabled ? 0.45 : 1,
        justifyContent: 'center',
        paddingHorizontal: 4,
      }}>
      <View
        style={{
          width: on ? 24 : 16,
          height: on ? 24 : 16,
          borderRadius: 12,
          backgroundColor: on ? palette.accentInk : palette.track,
          alignSelf: on ? 'flex-end' : 'flex-start',
        }}
      />
    </View>
  );
}
