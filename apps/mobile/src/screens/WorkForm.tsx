import { countGraphemes, formatDateTime, isSameTitle, isWorkUnchanged, isWorkType, restoreWorkType, trimTitleEdges, UNKNOWN_CATEGORY_LABEL, validateTitle, WORK_TYPE_LABEL, workTypeChoices } from '@guanyue/shared';
import { router, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { categoryIconName, categoryPaint, useCategoryCatalog, useCategoryReady } from '@/category/catalog';
import { Icon } from '@/components/Icon';
import { dockedButtonGap, formScrollPadding, menuCeilingY, scrollToClear, useKeyboardFrame } from '@/keyboard/dock';
import { AnchoredMenu, Dialog, FieldError, PrimaryButton, useAnchor, useToast } from '@/components/ui';
import { getWork, insertWorkOnce, listWorkSummaries, updateWork } from '@/db/repository';
import { clearMemoryDraft, readMemoryDraft, rememberDraft } from '@/draft/memory';
import { leave, tryEnter } from '@/ui/reentry';
import { createId, nowMs } from '@/lib/id';
import { pickSameTitle } from '@/list/works';
import { usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';
import { APP_BAR_BASE, structuralSize } from '@guanyue/shared';
import { useFontScale } from '@/theme/scale';

export function WorkForm({ mode, workId }: { mode: 'new' | 'edit'; workId?: string }) {
  const db = useSQLiteContext();
  const { palette, scheme } = useTheme();
  const categories = useCategoryCatalog();
  const catalogReady = useCategoryReady();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardFrame();
  const keyboardHeight = keyboard.height;
  const buttonRef = useRef<View>(null);
  const [buttonTop, setButtonTop] = useState<number | null>(null);
  const navigation = useNavigation();
  const toast = useToast();
  const { now, timeZone } = usePhoneTime();
  const fontScale = useFontScale();
  const titleType = useType(29, 38);
  const subType = useType(14, 20);
  const labelType = useType(14, 20);
  const inputType = useType(16, 24);
  const px = usePx();
  const [ready, setReady] = useState(mode === 'new');
  const [formIdentity, setFormIdentity] = useState(() => createId());
  const [title, setTitle] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [initial, setInitial] = useState({ title: '', type: null as string | null });
  const [titleError, setTitleError] = useState('');
  const [typeError, setTypeError] = useState('');
  const [busy, setBusy] = useState(false);
  const [same, setSame] = useState<{ id: string; title: string; type: string; summary: string } | null>(null);
  const [askLeave, setAskLeave] = useState(false);
  const menu = useAnchor();
  const allowLeave = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const viewportH = useRef(0);
  const nameBox = useRef({ y: 0, height: 0 });
  const typeBox = useRef({ y: 0, height: 0 });
  const focusedField = useRef<'name' | 'type' | null>(mode === 'new' ? 'name' : null);
  const saving = useRef(false);
  const pending = useRef<Readonly<{ type: string; payload?: object; source?: string; target?: string }> | null>(null);
  const draftKey = mode === 'edit' && workId ? `draft:work:${workId}` : 'draft:work:new';
  const measureButton = () => {
    buttonRef.current?.measureInWindow((_x, y, _width, height) => {
      if (height > 0) setButtonTop((prev) => (prev === y ? prev : y));
    });
  };
  useEffect(() => {
    measureButton();
  }, [keyboardHeight, keyboard.screenY, insets.bottom]);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const existing = mode === 'edit' && workId ? await getWork(db, workId) : null;
      if (cancel) return;
      if (!existing && mode === 'edit') {
        router.back();
        return;
      }
      const draftRaw = readMemoryDraft(draftKey);
      if (draftRaw) {
        try {
          const draft = JSON.parse(draftRaw) as { id?: string; title?: string; type?: string | null };
          if (draft.id) setFormIdentity(draft.id);
          setTitle(draft.title ?? existing?.title ?? '');
          setType(draft.type ?? existing?.type ?? null);
        } catch {
          setTitle(existing?.title ?? '');
          setType(existing?.type ?? null);
        }
      } else if (existing) {
        setTitle(existing.title);
        setType(existing.type);
        setFormIdentity(existing.id);
      }
      setInitial({ title: existing?.title ?? '', type: existing?.type ?? null });
      setReady(true);
    })();
    return () => {
      cancel = true;
    };
  }, [db, draftKey, mode, workId]);

  useEffect(() => {
    if (!ready || !catalogReady) return;
    setType((current) => restoreWorkType(categories, current, initial.type));
  }, [ready, catalogReady, categories, initial.type]);

  useEffect(() => {
    if (!ready) return;
    const dirty = title !== initial.title || type !== initial.type;
    rememberDraft(draftKey, JSON.stringify({ id: formIdentity, title, type }), dirty);
  }, [ready, draftKey, formIdentity, title, type, initial.title, initial.type]);

  const dirty = title !== initial.title || type !== initial.type;
  useEffect(() => {
    const sub = navigation.addListener('beforeRemove', (event) => {
      if (allowLeave.current || !dirty) return;
      event.preventDefault();
      pending.current = event.data.action;
      setAskLeave(true);
    });
    return sub;
  }, [navigation, dirty]);

  function clearField(box: { y: number; height: number }) {
    const reserve = formScrollPadding();
    const delta = scrollToClear(box.y, box.height, viewportH.current, reserve, scrollY.current);
    if (delta === 0 || !scrollRef.current) return false;
    const y = Math.max(0, scrollY.current + delta);
    scrollRef.current.scrollTo({ y, animated: false });
    scrollY.current = y;
    return true;
  }

  function revealFocused() {
    const which = focusedField.current;
    const box = which === 'name' ? nameBox.current : which === 'type' ? typeBox.current : null;
    if (box) clearField(box);
  }

  useEffect(() => {
    revealFocused();
  }, [keyboardHeight, insets.bottom]);

  const liveCount = countGraphemes(title.replace(/\r\n|\n|\r/g, ' '));
  const summaryFor = useMemo(() => {
    return async (candidateType: string, candidateTitle: string, exclude?: string) => {
      const rows = await listWorkSummaries(db);
      const matches = rows.filter((work) => work.type === candidateType && work.id !== exclude && isSameTitle(work.title, candidateTitle));
      const picked = pickSameTitle(matches);
      if (!picked) return null;
      const recent = picked.latestRecordedAt ? `最近 ${formatDateTime(picked.latestRecordedAt, now, timeZone)}` : '暂无记录';
      const known = categories.find((category) => category.id === picked.type);
      const typeName = known?.name ?? (isWorkType(picked.type) ? WORK_TYPE_LABEL[picked.type] : UNKNOWN_CATEGORY_LABEL);
      const summary = picked.entryCount === 0 ? `${typeName} · 暂无记录` : `${typeName} · ${picked.entryCount} 条记录 · ${recent}`;
      return { id: picked.id, title: picked.title, type: picked.type, summary };
    };
  }, [db, now, timeZone, categories]);

  async function persist(force: boolean) {
    if (!tryEnter(saving)) return;
    const checked = validateTitle(title);
    const savedType = mode === 'edit' ? initial.type : null;
    const acceptedType = catalogReady ? restoreWorkType(categories, type, savedType) : type;
    setTitleError(checked.ok ? '' : checked.message);
    setTypeError(acceptedType ? '' : '请选择类型');
    if (!checked.ok || !acceptedType) {
      if (type !== acceptedType) setType(acceptedType);
      leave(saving);
      return;
    }
    if (mode === 'edit' && workId && initial.type && checked.title === trimTitleEdges(initial.title) && isWorkUnchanged(initial.title, initial.type, title, acceptedType)) {
      clearMemoryDraft(draftKey);
      allowLeave.current = true;
      router.back();
      return;
    }
    setBusy(true);
    try {
      if (!force) {
        const hit = await summaryFor(acceptedType, checked.title, mode === 'edit' ? workId : undefined);
        if (hit) {
          setSame(hit);
          setBusy(false);
          leave(saving);
          return;
        }
      }
      const stamp = nowMs();
      if (mode === 'new') {
        await insertWorkOnce(db, { id: formIdentity, title: checked.title, type: acceptedType, createdAt: stamp, updatedAt: stamp });
      } else if (workId) {
        await updateWork(db, workId, checked.title, acceptedType, stamp);
      }
      clearMemoryDraft(draftKey);
      allowLeave.current = true;
      if (mode === 'new') router.replace(`/work/${formIdentity}`);
      else router.back();
    } catch {
      toast({ tone: 'err', message: '没有保存，请再试一次' });
      setBusy(false);
      leave(saving);
    }
  }

  const choices = workTypeChoices(categories, type != null && type === initial.type ? initial.type : null);
  const selectedCategory = categories.find((category) => category.id === type);
  const typeLabel = selectedCategory ? (selectedCategory.hidden ? `${selectedCategory.name}（已隐藏）` : selectedCategory.name) : '';
  const sameCategory = same ? categories.find((category) => category.id === same.type) : undefined;

  if (!ready) return <View style={{ flex: 1, backgroundColor: palette.bg }} />;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE, fontScale), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={22} color={palette.accent} />
        </Pressable>
      </View>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: formScrollPadding() }}
        scrollEventThrottle={16}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event) => {
          viewportH.current = event.nativeEvent.layout.height;
          revealFocused();
        }}>
      <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
        <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700' }}>{mode === 'new' ? '添加作品' : '编辑作品'}</Text>
        <Text style={{ marginTop: 2, color: palette.text2, fontSize: subType.fontSize, lineHeight: subType.lineHeight }}>
          {mode === 'new' ? '给喜欢的故事，留一个位置。' : '改名或换类型，已有记录和时间都不变。'}
        </Text>
        <View style={{ marginTop: 28, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.text, fontSize: labelType.fontSize, fontWeight: '600' }}>作品名称</Text>
          <Text style={{ color: palette.text3, fontSize: px(12) }}>必填</Text>
        </View>
        <TextInput
          accessibilityLabel="作品名称，必填，最多 100 个字"
          autoFocus={mode === 'new'}
          value={title}
          onFocus={() => {
            focusedField.current = 'name';
            clearField(nameBox.current);
          }}
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            nameBox.current = { y, height };
            if (focusedField.current === 'name') clearField(nameBox.current);
          }}
          onChangeText={(value) => {
            setTitle(value.replace(/\r\n|\n|\r/g, ' '));
            setTitleError('');
          }}
          placeholder="例如：葬送的芙莉莲"
          placeholderTextColor={palette.placeholder}
          style={{
            marginTop: 8,
            minHeight: 52,
            borderRadius: 14,
            borderWidth: titleError ? 1.5 : 1,
            borderColor: titleError ? palette.danger : palette.lineField,
            backgroundColor: palette.surface,
            paddingHorizontal: 16,
            paddingVertical: 14,
            color: palette.text,
            fontSize: inputType.fontSize,
            lineHeight: inputType.lineHeight,
            includeFontPadding: false,
            textAlignVertical: 'center',
          }}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>{titleError ? <FieldError message={titleError} /> : null}</View>
          <Text style={{ marginTop: 6, color: liveCount > 100 ? palette.danger : palette.text3, fontWeight: liveCount > 100 ? '600' : '400', fontSize: px(12) }}>{liveCount} / 100</Text>
        </View>
        <View style={{ marginTop: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.text, fontSize: labelType.fontSize, fontWeight: '600' }}>作品类型</Text>
          <Text style={{ color: palette.text3, fontSize: px(12) }}>必选</Text>
        </View>
        <Pressable
          ref={menu.ref}
          accessibilityRole="button"
          accessibilityLabel={`作品类型，必选，当前${typeLabel || '未选择'}`}
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            typeBox.current = { y, height };
            if (focusedField.current === 'type') clearField(typeBox.current);
          }}
          onPress={() => {
            focusedField.current = 'type';
            const moved = clearField(typeBox.current);
            if (moved) queueMicrotask(() => menu.measure());
            else menu.measure();
          }}
          style={{
            marginTop: 8,
            minHeight: 52,
            borderRadius: 14,
            borderWidth: typeError ? 1.5 : 1,
            borderColor: typeError ? palette.danger : palette.lineField,
            backgroundColor: palette.surface,
            paddingHorizontal: 16,
            paddingVertical: 14,
            flexDirection: 'row',
            alignItems: 'center',
          }}>
          <Text style={{ flex: 1, color: type ? palette.text : palette.placeholder, fontSize: inputType.fontSize, lineHeight: inputType.lineHeight, includeFontPadding: false, textAlignVertical: 'center' }}>{typeLabel || '请选择类型'}</Text>
          <Icon name="down" size={20} color={palette.text2} />
        </Pressable>
        {typeError ? <FieldError message={typeError} /> : null}
        <View style={{ marginTop: 14, flexDirection: 'row', gap: 6 }}>
          <Icon name="info" size={13} color={palette.text3} />
          <Text style={{ flex: 1, color: palette.text3, fontSize: px(12), lineHeight: px(17) }}>
            {mode === 'new' ? '创建后，就可以添加你的第一条记录。' : '修改只影响名称和类型，记录不会变。'}
          </Text>
        </View>
      </View>
      </ScrollView>
      <View
        ref={buttonRef}
        onLayout={measureButton}
        style={{ paddingHorizontal: 16, paddingBottom: dockedButtonGap(keyboardHeight, insets.bottom) }}>
        <PrimaryButton label={mode === 'new' ? '创建作品' : '保存'} busy={busy} onPress={() => void persist(false)} />
      </View>
      <AnchoredMenu
        pin="anchor"
        limitY={menuCeilingY(keyboardHeight > 0 ? keyboard.screenY : null, buttonTop) ?? undefined}
        visible={menu.open}
        anchor={menu.anchor}
        onClose={() => menu.setOpen(false)}
        items={choices.map((item) => ({
          label: item.hidden ? `${item.name}（已隐藏）` : item.name,
          icon: categoryIconName(item.icon),
          iconColor: categoryPaint(palette, scheme, item.color).fg,
          selected: type === item.id,
          onPress: () => {
            setType(item.id);
            setTypeError('');
          },
        }))}
      />
      <Dialog
        visible={same != null}
        title="已有同名作品"
        icon={sameCategory ? categoryIconName(sameCategory.icon) : undefined}
        iconColor={sameCategory ? categoryPaint(palette, scheme, sameCategory.color).fg : undefined}
        body={same ? `已经有《${same.title}》了` : ''}
        confirmLabel={mode === 'new' ? '仍然添加' : '仍然保存'}
        cancelLabel="打开已有的"
        backdropCloses
        onBackdrop={() => setSame(null)}
        onCancel={() => {
          if (!same) return;
          clearMemoryDraft(draftKey);
          allowLeave.current = true;
          setSame(null);
          router.replace(`/work/${same.id}`);
        }}
        onConfirm={() => {
          setSame(null);
          void persist(true);
        }}>
        {same ? <Text style={{ marginTop: 8, textAlign: 'center', color: palette.text3, fontSize: px(12) }}>{same.summary}</Text> : null}
      </Dialog>
      <Dialog
        visible={askLeave}
        title="放弃修改？"
        icon="pen"
        iconTone="neutral"
        body="还没有保存，离开后这次填写不会保留。"
        cancelLabel="继续编辑"
        confirmLabel="放弃"
        danger
        backdropCloses
        onCancel={() => setAskLeave(false)}
        onConfirm={() => {
          allowLeave.current = true;
          setAskLeave(false);
          clearMemoryDraft(draftKey);
          const action = pending.current;
          if (action) navigation.dispatch(action);
          else router.back();
        }}
      />
    </KeyboardAvoidingView>
  );
}
