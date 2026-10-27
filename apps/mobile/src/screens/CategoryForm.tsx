import {
  CATEGORY_COLOR_IDS,
  CATEGORY_COLOR_LABEL,
  CUSTOM_CATEGORY_ICONS,
  canDeleteCategory,
  categoryNameIsComposing,
  defaultCategoryColor,
  duplicateCategoryName,
  moveTargetCategories,
  nextCategoryNameDraft,
  saveCategoryName,
  sloganWidth,
  type Category,
} from '@guanyue/shared';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { categoryIconName, categoryPaint, useCategoryCatalog, useCategoryReady } from '@/category/catalog';
import { Icon } from '@/components/Icon';
import { Dialog, PrimaryButton, QuietButton, useToast } from '@/components/ui';
import { countWorksByCategory, deleteEmptyCategory, insertCategory, moveWorksAndDeleteCategory, updateCategory } from '@/db/repository';
import { dockedButtonGap } from '@/keyboard/dock';
import { createId, nowMs } from '@/lib/id';
import { readWorksSession, updateWorksSession } from '@/list/session';
import { useFontScale, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { APP_BAR_BASE, structuralSize } from '@guanyue/shared';

export function CategoryForm({ mode, categoryId }: { mode: 'new' | 'edit'; categoryId?: string }) {
  const db = useSQLiteContext();
  const categories = useCategoryCatalog();
  const catalogReady = useCategoryReady();
  const current = categories.find((category) => category.id === categoryId);
  const { palette, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const fontScale = useFontScale();
  const toast = useToast();
  const titleType = useType(29, 38);
  const subType = useType(14, 20);
  const px = usePx();
  const inputType = useType(16, 24);
  const [draft, setDraft] = useState(current?.name ?? '');
  const [color, setColor] = useState(current?.color ?? defaultCategoryColor(categories));
  const [icon, setIcon] = useState(current?.icon ?? 'bookmark');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<null | 'blocked' | 'confirm' | 'move' | 'moveConfirm'>(null);
  const [workCount, setWorkCount] = useState(0);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [targetId, setTargetId] = useState<string | null>(null);
  const committed = useRef(current?.name ?? '');
  const composing = useRef(false);
  const hydrated = useRef(mode === 'new');
  const colorPicked = useRef(false);
  const reportedMissing = useRef(false);
  useEffect(() => {
    if (mode !== 'edit' || !catalogReady || reportedMissing.current) return;
    if (current && !current?.builtin) return;
    reportedMissing.current = true;
    toast({ tone: 'err', message: '没有这个分类' });
    router.back();
  }, [mode, catalogReady, current, toast]);
  useEffect(() => {
    if (hydrated.current || !current) return;
    hydrated.current = true;
    committed.current = current.name;
    setDraft(current.name);
    setColor(current.color);
    setIcon(current.icon);
  }, [current]);
  useEffect(() => {
    if (mode !== 'new' || colorPicked.current) return;
    setColor(defaultCategoryColor(categories));
  }, [categories, mode]);
  const paint = categoryPaint(palette, scheme, color);
  const savedName = saveCategoryName(draft);
  const duplicate = duplicateCategoryName(categories, draft, categoryId);
  const empty = savedName.length === 0;
  const showEmpty = touched && empty;
  const widthLabel = `${Math.ceil(sloganWidth(draft))}/6`;
  const previewName = savedName || '分类名称';
  const canSave = !empty && !duplicate && !busy;

  function applyIncoming(incoming: string) {
    const was = composing.current || categoryNameIsComposing(committed.current, incoming);
    composing.current = was;
    const next = nextCategoryNameDraft(committed.current, incoming, { composing: was });
    if (!was) committed.current = next;
    setDraft(next);
  }

  function finish() {
    const was = composing.current;
    composing.current = false;
    const next = was ? committed.current : nextCategoryNameDraft(committed.current, draft);
    committed.current = next;
    setDraft(next);
    setTouched(true);
    return next;
  }

  async function persist() {
    const name = saveCategoryName(finish());
    if (!name || duplicateCategoryName(categories, name, categoryId)) {
      setTouched(true);
      return;
    }
    if (mode === 'edit' && catalogReady && !current) {
      toast({ tone: 'err', message: '没有这个分类' });
      return;
    }
    setBusy(true);
    try {
      if (mode === 'new') {
        const category: Category = {
          id: createId(),
          name,
          color,
          icon,
          builtin: false,
          hidden: false,
          createdAt: nowMs(),
        };
        await insertCategory(db, category);
        toast({ tone: 'ok', message: `已添加「${name}」` });
      } else if (!current) {
        toast({ tone: 'err', message: '没有这个分类' });
        return;
      } else {
        await updateCategory(db, current.id, name, color, icon);
      }
      router.back();
    } catch {
      toast({ tone: 'err', message: '没有保存，请再试一次' });
    } finally {
      setBusy(false);
    }
  }

  async function openDelete() {
    if (!current || !canDeleteCategory(categories, current.id)) {
      toast({ tone: 'err', message: '至少留一个分类' });
      return;
    }
    try {
      const nextCounts = await countWorksByCategory(db);
      const count = nextCounts.get(current.id) ?? 0;
      setCounts(nextCounts);
      setWorkCount(count);
      setPhase(count > 0 ? 'blocked' : 'confirm');
    } catch {
      toast({ tone: 'err', message: '没删成，什么都没改，请再试一次', durationMs: 2500 });
    }
  }

  async function confirmDelete() {
    if (!current || busy) return;
    setBusy(true);
    try {
      const result = await deleteEmptyCategory(db, current.id, nowMs());
      if (result === 'deleted') {
        reportedMissing.current = true;
        if (readWorksSession().type === current.id) updateWorksSession({ type: 'ALL' });
        toast({ tone: 'ok', message: `已删除「${current.name}」` });
        router.back();
        return;
      }
      if (result === 'blocked') {
        const nextCounts = await countWorksByCategory(db);
        setCounts(nextCounts);
        setWorkCount(nextCounts.get(current.id) ?? workCount);
        setPhase('blocked');
        return;
      }
      toast({ tone: 'err', message: result === 'last' ? '至少留一个分类' : '没删成，什么都没改，请再试一次', durationMs: result === 'last' ? undefined : 2500 });
      setPhase(null);
    } catch {
      toast({ tone: 'err', message: '没删成，什么都没改，请再试一次', durationMs: 2500 });
      setPhase(null);
    } finally {
      setBusy(false);
    }
  }

  async function confirmMove() {
    if (!current || !targetId || busy) return;
    const target = categories.find((category) => category.id === targetId);
    if (!target) return;
    setBusy(true);
    try {
      const result = await moveWorksAndDeleteCategory(db, current.id, target.id, nowMs());
      if (result === 'moved') {
        reportedMissing.current = true;
        if (readWorksSession().type === current.id) updateWorksSession({ type: 'ALL' });
        toast({ tone: 'ok', message: `已挪到「${target.name}」` });
        router.back();
        return;
      }
      toast({ tone: 'err', message: '没挪成，什么都没改，请再试一次', durationMs: 2500 });
      setPhase(null);
    } catch {
      toast({ tone: 'err', message: '没挪成，什么都没改，请再试一次', durationMs: 2500 });
      setPhase(null);
    } finally {
      setBusy(false);
    }
  }

  const targets = current ? moveTargetCategories(categories, current.id) : [];
  const target = categories.find((category) => category.id === targetId);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE, fontScale), justifyContent: 'center', paddingHorizontal: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={22} color={palette.accent} />
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700' }}>{mode === 'new' ? '新建分类' : '编辑分类'}</Text>
        <Text style={{ marginTop: 2, color: palette.text2, fontSize: subType.fontSize, lineHeight: subType.lineHeight }}>
          {mode === 'new' ? '选一个名字、颜色和图标。' : '改名或换色，分类里的作品和记录都不变。'}
        </Text>
        <View style={{ marginTop: 16, borderRadius: 14, backgroundColor: palette.surface2, padding: 12 }}>
          <Text style={{ color: palette.text3, fontSize: px(12), fontWeight: '600' }}>预览</Text>
          <View style={{ alignSelf: 'flex-start', marginTop: 8, height: 28, borderRadius: 14, paddingLeft: 10, paddingRight: 12, backgroundColor: paint.bg, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name={categoryIconName(icon)} size={14} color={savedName ? paint.fg : palette.text3} />
            <Text style={{ color: savedName ? paint.fg : palette.text3, fontSize: px(13), fontWeight: '700', letterSpacing: 1 }}>{previewName}</Text>
          </View>
          <View style={{ marginTop: 10, borderRadius: 10, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.cardLine, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: paint.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: paint.fg, fontWeight: '700' }}>示</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: px(16), fontWeight: '500' }}>示例作品</Text>
              <Text style={{ color: paint.fg, fontSize: px(13), fontWeight: '700' }}>{previewName}</Text>
            </View>
          </View>
        </View>
        <View style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.text2, fontSize: px(14) }}>名称</Text>
          <Text style={{ color: palette.text3, fontSize: px(12) }}>必填</Text>
        </View>
        <TextInput
          accessibilityLabel="分类名称"
          value={draft}
          onChangeText={applyIncoming}
          onBlur={finish}
          onSubmitEditing={finish}
          placeholder="例如：桌游"
          placeholderTextColor={palette.placeholder}
          style={{
            marginTop: 8,
            minHeight: 52,
            borderRadius: 14,
            borderWidth: showEmpty || duplicate ? 1.5 : 1,
            borderColor: showEmpty || duplicate ? palette.danger : palette.lineField,
            backgroundColor: palette.surface,
            paddingHorizontal: 16,
            color: palette.text,
            fontSize: inputType.fontSize,
          }}
        />
        <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {duplicate ? (
            <Text style={{ flex: 1, color: palette.danger, fontSize: px(12), lineHeight: px(17) }}>{`已经有叫「${duplicate}」的分类了`}</Text>
          ) : showEmpty ? (
            <Text style={{ flex: 1, color: palette.danger, fontSize: px(12), lineHeight: px(17) }}>请填写分类名称</Text>
          ) : (
            <Text style={{ flex: 1, color: palette.text3, fontSize: px(12) }}>最多 6 个字，字母和数字算半个</Text>
          )}
          <Text accessibilityLabel={`已输入 ${Math.ceil(sloganWidth(draft))} 个字，最多 6 个`} style={{ color: palette.text3, fontSize: px(12), fontVariant: ['tabular-nums'] }}>{widthLabel}</Text>
        </View>
        <Text style={{ marginTop: 16, color: palette.text2, fontSize: px(14) }}>颜色</Text>
        <View style={{ marginTop: 8, flexDirection: 'row', justifyContent: 'space-between' }}>
          {CATEGORY_COLOR_IDS.map((id) => {
            const swatch = categoryPaint(palette, scheme, id);
            const selected = color === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`颜色：${CATEGORY_COLOR_LABEL[id]}${selected ? '，已选中' : ''}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  colorPicked.current = true;
                  setColor(id);
                }}
                style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: selected ? 2 : 0, borderColor: swatch.fg, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: swatch.fg, alignItems: 'center', justifyContent: 'center' }}>
                    {selected ? <Icon name="check" size={16} color={scheme === 'dark' ? palette.bg : palette.accentInk} /> : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: palette.text2, fontSize: px(14) }}>图标</Text>
          <Text style={{ color: palette.text3, fontSize: px(12) }}>不选就用「书签」</Text>
        </View>
        <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
          {CUSTOM_CATEGORY_ICONS.map((item) => {
            const selected = icon === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected }}
                onPress={() => setIcon(item.id)}
                style={{ width: '16.66%', alignItems: 'center' }}>
                <View
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    backgroundColor: selected ? paint.bg : palette.surface,
                    borderWidth: selected ? 1.5 : 1,
                    borderColor: selected ? paint.fg : palette.lineField,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Icon name={categoryIconName(item.id)} size={22} color={selected ? paint.fg : palette.text2} />
                </View>
              </Pressable>
            );
          })}
        </View>
        {mode === 'edit' && current && !current.builtin ? (
          <Pressable accessibilityRole="button" accessibilityLabel="删除这个分类" onPress={() => void openDelete()} style={{ marginTop: 14, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="trash" size={16} color={palette.danger} />
            <Text style={{ color: palette.danger, fontSize: px(15), fontWeight: '600' }}>删除这个分类</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingBottom: dockedButtonGap(0, insets.bottom) }}>
        <PrimaryButton label="保存" busy={busy} disabled={!canSave} onPress={() => void persist()} />
      </View>
      <StackedDialog
        visible={phase === 'blocked' && current != null}
        title={`「${current?.name ?? ''}」里还有 ${workCount} 部作品`}
        body={`先把它们挪到别的分类，再删除「${current?.name ?? ''}」。\n作品和记录都会保留。`}
        onClose={() => setPhase(null)}>
        <PrimaryButton label="全部挪到…" onPress={() => setPhase('move')} />
        <View style={{ height: 10 }} />
        <QuietButton label={`查看这 ${workCount} 部作品`} onPress={() => {
          if (!current) return;
          updateWorksSession({ type: current.id });
          setPhase(null);
          router.navigate('/');
        }} />
        <Pressable accessibilityRole="button" onPress={() => setPhase(null)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.accent, fontSize: px(16), fontWeight: '600' }}>取消</Text>
        </Pressable>
      </StackedDialog>
      <Modal visible={phase === 'move'} transparent animationType="fade" onRequestClose={() => setPhase(null)}>
        <Pressable onPress={() => setPhase(null)} style={{ flex: 1, backgroundColor: palette.scrim, justifyContent: 'flex-end' }}>
          <Pressable onPress={() => {}} style={{ maxHeight: window.height * 0.7, backgroundColor: palette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 24) }}>
            <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: palette.track, marginBottom: 14 }} />
            <Text style={{ color: palette.text, fontSize: px(17), fontWeight: '700' }}>{`把 ${workCount} 部作品挪到…`}</Text>
            <Text style={{ marginTop: 4, color: scheme === 'dark' ? palette.text2 : palette.text3, fontSize: px(13), lineHeight: px(18) }}>选好后还会再确认一次。已隐藏的分类不在这里。</Text>
            <ScrollView style={{ marginTop: 8 }}>
              {targets.length === 0 ? (
                <Text style={{ color: palette.text2, fontSize: px(14), lineHeight: px(20), paddingVertical: 16 }}>没有别的分类可以挪。先在「分类」里打开一个内置分类，或者新建一个。</Text>
              ) : targets.map((category) => {
                const rowPaint = categoryPaint(palette, scheme, category.color);
                const count = counts.get(category.id) ?? 0;
                return (
                  <Pressable
                    key={category.id}
                    accessibilityRole="button"
                    accessibilityLabel={`挪到${category.name}，${count} 部`}
                    onPress={() => {
                      setTargetId(category.id);
                      setPhase('moveConfirm');
                    }}
                    style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: palette.lineRow }}>
                    <View style={{ height: 28, borderRadius: 14, paddingLeft: 10, paddingRight: 12, backgroundColor: rowPaint.bg, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Icon name={categoryIconName(category.icon)} size={14} color={rowPaint.fg} />
                      <Text style={{ color: rowPaint.fg, fontSize: px(13), fontWeight: '700' }}>{category.name}</Text>
                    </View>
                    <View style={{ flex: 1 }} />
                    <Text style={{ color: palette.text3, fontSize: px(13), fontVariant: ['tabular-nums'] }}>{count} 部</Text>
                    <Icon name="arrow" size={18} color={palette.text3} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <Dialog
        visible={phase === 'confirm' && current != null}
        title={`删除分类「${current?.name ?? ''}」？`}
        icon="trash"
        iconTone="danger"
        body="这个分类里没有作品。删除后不能恢复。"
        cancelLabel="取消"
        confirmLabel="删除"
        danger
        busy={busy}
        a11yBusyLabel="正在删除"
        onCancel={() => setPhase(null)}
        onConfirm={() => void confirmDelete()}
      />
      <Dialog
        visible={phase === 'moveConfirm' && current != null && target != null}
        title={`把 ${workCount} 部作品挪到「${target?.name ?? ''}」并删除「${current?.name ?? ''}」？`}
        icon="trash"
        iconTone="danger"
        body={`作品和记录都会保留，分类改成「${target?.name ?? ''}」。\n「${current?.name ?? ''}」删除后不能恢复。`}
        cancelLabel="取消"
        confirmLabel="挪走并删除"
        danger
        busy={busy}
        onCancel={() => setPhase('move')}
        onConfirm={() => void confirmMove()}
      />
    </KeyboardAvoidingView>
  );
}

function StackedDialog({ visible, title, body, onClose, children }: { visible: boolean; title: string; body: string; onClose: () => void; children: React.ReactNode }) {
  const { palette } = useTheme();
  const px = usePx();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: palette.scrim, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36 }}>
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 360, borderRadius: 20, backgroundColor: palette.surface, paddingHorizontal: 18, paddingTop: 22, paddingBottom: 12 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 44, borderRadius: 12, backgroundColor: palette.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
            <Icon name="alert" size={22} color={palette.text2} />
          </View>
          <Text style={{ textAlign: 'center', color: palette.text, fontSize: px(17), lineHeight: px(24), fontWeight: '700' }}>{title}</Text>
          <Text style={{ marginTop: 8, textAlign: 'center', color: palette.text2, fontSize: px(13.5), lineHeight: px(21) }}>{body}</Text>
          <View style={{ marginTop: 18 }}>{children}</View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
