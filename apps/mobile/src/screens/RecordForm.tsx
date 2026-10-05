import {
  APP_BAR_BASE,
  POSTMARK_MAX_FONT_MULTIPLIER,
  POSTMARK_MIN_FONT_SCALE,
  POSTMARK_ROTATION_DEG,
  WORK_TYPE_LABEL,
  formatClock,
  formatDate,
  normalizeNote,
  noteExceedsLimit,
  noteLiveCount,
  postmarkDiameter,
  structuralSize,
  validateNote,
} from '@guanyue/shared';
import { router, useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/Icon';
import { StampLine } from '@/components/Ticket';
import { unbreakable } from '@/list/miniTail';
import { Dialog, PrimaryButton, useToast } from '@/components/ui';
import { entryExists, getEntry, getWork, insertEntry, saveEntryEdit } from '@/db/repository';
import { clearMemoryDraft, readMemoryDraft, rememberDraft } from '@/draft/memory';
import { IMAGE_ASPECT, IMAGE_DISPLAY_RADIUS_DP, IMAGE_MAX_PER_RECORD, addImageButtonState, draftImageActions, imagePickFailureMessage, moveDraftImage, removeDraftImage, removedImagePaths, sameImageList, takeIncomingImages } from '@/image';
import { imageDisplayUri, publishStaged, removeImages, savedImageRelative, stageCopies } from '@/images/files';
import { ImageFrame } from '@/images/frame';
import { pickRecordImages } from '@/images/pick';
import { leave, tryEnter } from '@/ui/reentry';
import { createId, nowMs } from '@/lib/id';
import { MeasureText } from '@/text/lines';
import { useSerif } from '@/theme/font';
import { dockedButtonGap, useKeyboardHeight } from '@/keyboard/dock';
import { paperBlockHeight, paperLineFallback } from '@/text/paperPitch';
import { useFontScale, useMeasuredFirstLine, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';
import type { Work } from '@guanyue/shared';

export function RecordForm({ workId, entryId }: { workId?: string; entryId?: string }) {
  const editing = Boolean(entryId);
  const db = useSQLiteContext();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const toast = useToast();
  const { timeZone, now } = usePhoneTime();
  const fontScale = useFontScale();
  const px = usePx();
  const serif = useSerif();
  const barType = useType(17, 24);
  const timeType = useType(48, 54);
  const timeCompact = useType(34, 40);
  const keyboardHeight = useKeyboardHeight();
  const keyboard = keyboardHeight > 0;
  const [work, setWork] = useState<Work | null>(null);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState('');
  const [initialNote, setInitialNote] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [initialImages, setInitialImages] = useState<string[]>([]);
  const [imageWidth, setImageWidth] = useState(0);
  const [formId, setFormId] = useState(() => entryId ?? createId());
  const [recordedAt, setRecordedAt] = useState<number | null>(editing ? null : Date.now());
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const [focused, setFocused] = useState(!editing);
  const [cursor, setCursor] = useState(0);
  const [cursorLine, setCursorLine] = useState(0);
  const [paperWidth, setPaperWidth] = useState(0);
  const allowLeave = useRef(false);
  const saving = useRef(false);
  const picking = useRef(false);
  const pending = useRef<Readonly<{ type: string }> | null>(null);
  const draftKey = editing ? `draft:entry:${entryId}` : `draft:entry:new:${workId}`;
  // 传给输入框的是设计行高 30。系统会再放大；横线用实测行高，首帧用 30×字号倍数。
  const paperFontSize = Platform.OS === 'web' ? 17 * fontScale : 17;
  const paperLineHeight = Platform.OS === 'web' ? 30 * fontScale : 30;
  const { height: linePitch, onTextLayout: onPaperLine, generation: paperLineGeneration } = useMeasuredFirstLine(paperLineFallback(30, fontScale));
  const rows = keyboard ? 3 : 7;

  useEffect(() => {
    let cancel = false;
    (async () => {
      const entry = entryId ? await getEntry(db, entryId) : null;
      const ownerId = entry?.workId ?? workId;
      const owner = ownerId ? await getWork(db, ownerId) : null;
      if (cancel) return;
      if (!owner || (editing && !entry)) {
        router.back();
        return;
      }
      setWork(owner);
      if (entry) setRecordedAt(entry.recordedAt);
      const savedImages = entry?.images ?? [];
      const draftRaw = readMemoryDraft(draftKey);
      if (draftRaw) {
        try {
          const draft = JSON.parse(draftRaw) as { id?: string; note?: string; images?: unknown };
          if (!editing && draft.id) setFormId(draft.id);
          setNote(draft.note ?? entry?.note ?? '');
          setInitialNote(entry?.note ?? '');
          const drafted = Array.isArray(draft.images) ? draft.images.filter((path): path is string => typeof path === 'string') : savedImages;
          setImages(drafted.slice(0, IMAGE_MAX_PER_RECORD));
          setInitialImages(savedImages);
        } catch {
          setNote(entry?.note ?? '');
          setInitialNote(entry?.note ?? '');
          setImages(savedImages);
          setInitialImages(savedImages);
        }
      } else {
        setNote(entry?.note ?? '');
        setInitialNote(entry?.note ?? '');
        setImages(savedImages);
        setInitialImages(savedImages);
      }
      setReady(true);
    })();
    return () => {
      cancel = true;
    };
  }, [db, draftKey, editing, entryId, workId]);

  const dirty = normalizeNote(note) !== normalizeNote(initialNote) || !sameImageList(images, initialImages);
  useEffect(() => {
    if (!ready) return;
    rememberDraft(draftKey, JSON.stringify({ id: formId, note, images }), dirty);
  }, [ready, draftKey, formId, note, images, dirty]);

  useEffect(() => {
    if (editing) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const current = Date.now();
      setRecordedAt(current);
      timer = setTimeout(arm, 60000 - (current % 60000));
    };
    arm();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [editing, timeZone, now]);

  useEffect(() => {
    const sub = navigation.addListener('beforeRemove', (event) => {
      if (allowLeave.current || !dirty) return;
      event.preventDefault();
      pending.current = event.data.action;
      setAskLeave(true);
    });
    return sub;
  }, [navigation, dirty]);

  async function save() {
    if (!tryEnter(saving)) return;
    if (!work) {
      leave(saving);
      return;
    }
    const savedAt = nowMs();
    const checked = validateNote(note);
    if (!checked.ok) {
      setOver(true);
      leave(saving);
      return;
    }
    setOver(false);
    const noteChanged = checked.note !== normalizeNote(initialNote);
    const imagesChanged = !sameImageList(images, initialImages);
    setBusy(true);
    const targetId = editing && entryId ? entryId : formId;
    let staged: string[] = [];
    let finals = images;
    try {
      if (imagesChanged) {
        staged = await stageCopies(images);
        finals = images.map((_, index) => savedImageRelative(targetId, index));
      }
      if (editing && entryId) {
        if (noteChanged || imagesChanged) await saveEntryEdit(db, entryId, checked.note, finals, savedAt);
      } else if (!(await entryExists(db, formId))) {
        await insertEntry(db, {
          id: formId,
          workId: work.id,
          note: checked.note,
          recordedAt: savedAt,
          updatedAt: savedAt,
          images: finals,
        });
      } else if (noteChanged || imagesChanged) {
        await saveEntryEdit(db, formId, checked.note, finals, savedAt);
      }
    } catch {
      await removeImages(staged);
      toast({ tone: 'err', message: '没有保存，请再试一次', detail: '文字还在' });
      setBusy(false);
      leave(saving);
      return;
    }
    try {
      if (imagesChanged) {
        await publishStaged(finals, staged);
        await removeImages([
          ...removedImagePaths(initialImages, finals),
          ...images.filter((path) => path.startsWith('images/tmp/') && !finals.includes(path)),
          ...staged,
        ]);
      }
    } catch {
      toast({ tone: 'err', message: '记录已保存，有的图片没有写入' });
    }
    clearMemoryDraft(draftKey);
    allowLeave.current = true;
    router.back();
  }

  async function addImage() {
    if (images.length >= IMAGE_MAX_PER_RECORD) {
      toast({ tone: 'err', message: '每条记录最多 3 张' });
      return;
    }
    if (!tryEnter(picking)) return;
    const room = IMAGE_MAX_PER_RECORD - images.length;
    try {
      const picked = await pickRecordImages(room);
      let added = 0;
      setImages((current) => {
        const accepted = takeIncomingImages(current.length, picked.paths);
        added = accepted.kept.length;
        return [...current, ...accepted.kept];
      });
      if (picked.failure) toast({ tone: 'err', message: imagePickFailureMessage(picked.failure) });
      else if (picked.overflow) toast({ tone: 'err', message: `已添加 ${added} 张，每条记录最多 3 张` });
    } catch {
      toast({ tone: 'err', message: imagePickFailureMessage('read') });
    } finally {
      leave(picking);
    }
  }

  function dropImage(index: number) {
    const path = images[index];
    setImages((current) => removeDraftImage(current, index));
    if (path && path.startsWith('images/tmp/') && !initialImages.includes(path)) void removeImages([path]);
  }

  if (!ready || !work || recordedAt == null) return <View style={{ flex: 1, backgroundColor: palette.bg }} />;

  const clock = formatClock(editing ? recordedAt : recordedAt, timeZone);
  const date = formatDate(recordedAt, now, timeZone);
  const count = noteLiveCount(note);
  const tooLong = noteExceedsLimit(note);
  const shownTime = keyboard ? timeCompact : timeType;
  const addButton = addImageButtonState(images.length);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE, fontScale), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={22} color={palette.accent} />
        </Pressable>
        <Text style={{ flex: 1, textAlign: 'center', color: palette.text, fontSize: barType.fontSize, fontWeight: '700' }}>{editing ? '编辑记录' : '记下这一刻'}</Text>
        <View style={{ width: 48 }} />
      </View>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }}>
      <View style={{ marginHorizontal: 16, marginTop: 8, borderRadius: 14, borderWidth: 1, borderColor: palette.cardLine, backgroundColor: palette.card, overflow: 'hidden' }}>
        <View style={{ paddingTop: 16, paddingRight: 16, paddingBottom: 14, paddingLeft: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text
                accessibilityLabel={editing ? `记录时间 ${date} ${clock}` : `当前时间 ${date} ${clock}`}
                style={{ color: palette.text, fontSize: shownTime.fontSize, lineHeight: shownTime.lineHeight, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] }}>
                {clock}
              </Text>
              <Text style={{ marginTop: 2, color: palette.text2, fontSize: px(14), lineHeight: px(20) }}>{date}</Text>
            </View>
            {keyboard ? null : <AdmissionStamp />}
          </View>
          {keyboard ? null : (
            <View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Icon name={editing ? 'lock' : 'clock'} size={13} color={palette.text2} />
              <Text style={{ flex: 1, color: palette.text2, fontSize: px(12), lineHeight: px(17) }}>
                {editing ? `记录于 ${date} ${clock}，${unbreakable('时间不可修改')}` : '点击保存时，自动记录当前时间'}
              </Text>
            </View>
          )}
        </View>
        <AdmissionPerforation color={palette.perf} edge={palette.bg} line={palette.cardLine} />
        <View style={{ paddingTop: 14, paddingHorizontal: 18, flexDirection: 'row', gap: 8 }}>
          <Text style={{ color: work.type === 'MOVIE' ? palette.movie : work.type === 'SERIES' ? palette.series : palette.manga, fontSize: px(12), fontWeight: '700' }}>{WORK_TYPE_LABEL[work.type]}</Text>
          <Text style={{ flex: 1, color: palette.text, fontFamily: serif, fontSize: px(17), lineHeight: px(24), includeFontPadding: false }}>{work.title}</Text>
        </View>
        <View style={{ marginTop: 12, paddingHorizontal: 18, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.text2, fontSize: px(12) }}>写一句话</Text>
          <Text style={{ color: palette.text2, fontSize: px(12) }}>选填</Text>
        </View>
        <View onLayout={(event) => setPaperWidth(event.nativeEvent.layout.width - 36)} style={{ marginTop: 2, marginHorizontal: 18, height: paperBlockHeight(linePitch, rows) }}>
          {Array.from({ length: rows }).map((_, index) => (
            <View
              key={index}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: linePitch * (index + 1) - 1,
                height: focused && index === cursorLine ? 1.5 : 1,
                backgroundColor: focused && index === cursorLine ? (tooLong || over ? palette.danger : palette.guideOn) : palette.guide,
              }}
            />
          ))}
          <TextInput
            accessibilityLabel="写一句话，选填，最多 1000 个字"
            multiline
            autoFocus={!editing}
            value={note}
            onChangeText={(value) => {
              setNote(value);
              setOver(false);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSelectionChange={(event) => setCursor(event.nativeEvent.selection.start)}
            placeholder="写一句话吧（可不填）"
            placeholderTextColor={palette.placeholder}
            underlineColorAndroid="transparent"
            style={{
              color: palette.text,
              fontFamily: serif,
              fontSize: paperFontSize,
              lineHeight: paperLineHeight,
              includeFontPadding: false,
              height: paperBlockHeight(linePitch, rows),
              padding: 0,
              textAlignVertical: 'top',
              backgroundColor: 'transparent',
            }}
          />
          {/* 换代只重挂这颗测量文字。TextInput 不能带这个 key，否则深浅色一切换，焦点和未保存的字就没了。 */}
          <Text
            key={paperLineGeneration}
            testID="paper-line-probe"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            onTextLayout={onPaperLine}
            style={{
              position: 'absolute',
              opacity: 0,
              left: 0,
              top: 0,
              fontFamily: serif,
              fontSize: paperFontSize,
              lineHeight: paperLineHeight,
              includeFontPadding: false,
            }}>
            字
          </Text>
          {paperWidth > 0 ? (
            <MeasureText
              text={note.slice(0, cursor) || ' '}
              width={paperWidth}
              style={{ fontFamily: serif, fontSize: paperFontSize, lineHeight: paperLineHeight, includeFontPadding: false }}
              onLines={(next) => {
                const line = Math.max(0, next.length - 1);
                setCursorLine((current) => (current === line ? current : line));
              }}
            />
          ) : null}
        </View>
        <View style={{ paddingTop: 10, paddingBottom: 14, paddingHorizontal: 18, flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, color: over ? palette.danger : palette.text2, fontSize: px(12), lineHeight: px(17) }}>
            {over ? '最多 1000 个字，请删减后再保存' : '也可以不写，只留下一次记录。'}
          </Text>
          <Text style={{ color: tooLong || over ? palette.danger : palette.text2, fontWeight: tooLong || over ? '600' : '400', fontSize: px(12) }}>{count} / 1000</Text>
        </View>
        <View onLayout={(event) => setImageWidth(event.nativeEvent.layout.width - 36)} style={{ paddingHorizontal: 18, paddingBottom: 16 }}>
          {images.map((path, index) => {
            const thumbWidth = imageWidth > 0 ? imageWidth : 0;
            const thumbHeight = thumbWidth / IMAGE_ASPECT;
            const actions = draftImageActions(index, images.length);
            const moveInk = palette.accent;
            return (
              <View key={`${path}-${index}`} style={{ marginTop: 8 }}>
                <View>
                  {thumbWidth > 0 ? (
                    <ImageFrame uri={imageDisplayUri(path)} width={thumbWidth} height={thumbHeight} radius={IMAGE_DISPLAY_RADIUS_DP} />
                  ) : (
                    <View style={{ width: '100%', height: thumbHeight, borderRadius: IMAGE_DISPLAY_RADIUS_DP, backgroundColor: palette.surface2 }} />
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`删除第 ${index + 1} 张图片`}
                    onPress={() => dropImage(index)}
                    style={{ position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: palette.text, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: palette.card, fontSize: 16, lineHeight: 18, fontWeight: '700' }}>×</Text>
                    </View>
                  </Pressable>
                </View>
                {actions.up || actions.down ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {actions.up ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="上移" onPress={() => setImages((current) => moveDraftImage(current, index, -1))} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}>
                        <Text style={{ color: moveInk, fontWeight: '600' }}>上移</Text>
                      </Pressable>
                    ) : null}
                    {actions.down ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="下移" onPress={() => setImages((current) => moveDraftImage(current, index, 1))} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}>
                        <Text style={{ color: moveInk, fontWeight: '600' }}>下移</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={addButton.accessibilityLabel}
            onPress={() => void addImage()}
            style={({ pressed }) => {
              const ink = addButton.greyed ? (pressed ? palette.text2 : palette.text3) : palette.accent;
              return {
                marginTop: 8,
                minHeight: 48,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: addButton.greyed ? ink : palette.lineField,
                backgroundColor: pressed ? palette.surfacePressed : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 6,
              };
            }}>
            {({ pressed }) => {
              const ink = addButton.greyed ? (pressed ? palette.text2 : palette.text3) : palette.accent;
              return (
                <>
                  <Icon name="image" size={18} color={ink} />
                  <Text style={{ color: ink, fontWeight: '600' }}>添加图片</Text>
                </>
              );
            }}
          </Pressable>
        </View>
      </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingBottom: dockedButtonGap(keyboardHeight, insets.bottom) }}>
        <PrimaryButton label="保存记录" icon="check" busy={busy} busyLabel="正在保存…" onPress={() => void save()} />
      </View>
      <Dialog
        visible={askLeave}
        title="放弃修改？"
        icon="pen"
        iconTone="neutral"
        body="还没有保存，离开后不会留下这些内容。"
        cancelLabel="继续编辑"
        confirmLabel="放弃"
        danger
        onCancel={() => setAskLeave(false)}
        onConfirm={() => {
          allowLeave.current = true;
          setAskLeave(false);
          clearMemoryDraft(draftKey);
          void removeImages(images.filter((path) => !initialImages.includes(path)));
          const action = pending.current;
          if (action) navigation.dispatch(action);
          else router.back();
        }}
      />
    </KeyboardAvoidingView>
  );
}

function AdmissionPerforation({ color, edge, line }: { color: string; edge: string; line: string }) {
  const [width, setWidth] = useState(0);
  const inner = Math.max(0, width - 32);
  const dots = inner > 0 ? Math.floor(inner / 5) : 0;
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: 16, justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: edge, borderWidth: 1, borderColor: line }} />
      <View style={{ position: 'absolute', right: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: edge, borderWidth: 1, borderColor: line }} />
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ marginHorizontal: 16, height: 2 }}>
        <Svg width={inner} height={2}>
          {Array.from({ length: dots }, (_, index) => (
            <Circle key={index} cx={1 + index * 5} cy={1} r={1} fill={color} />
          ))}
        </Svg>
      </View>
    </View>
  );
}

function AdmissionStamp() {
  const { palette } = useTheme();
  const fontScale = useFontScale();
  const diameter = postmarkDiameter(fontScale);
  const center = diameter / 2;
  const factor = Platform.OS === 'web' ? Math.min(fontScale, POSTMARK_MAX_FONT_MULTIPLIER) : 1;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: diameter, height: diameter, transform: [{ rotate: `${POSTMARK_ROTATION_DEG}deg` }], alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={diameter} height={diameter} style={{ position: 'absolute' }}>
        <Circle cx={center} cy={center} r={center - 1} stroke={palette.stamp} strokeWidth={1.5} fill="none" />
        <Circle cx={center} cy={center} r={center - 4} stroke={palette.stamp} strokeWidth={1} strokeOpacity={0.75} fill="none" />
      </Svg>
      <StampLine text="观阅" size={12 * factor} lineHeight={14 * factor} weight="700" color={palette.stamp} width={Math.max(24, diameter - 8)} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={POSTMARK_MIN_FONT_SCALE} maxFontSizeMultiplier={POSTMARK_MAX_FONT_MULTIPLIER} ellipsizeMode="clip" />
      <StampLine text="入场券" size={9 * factor} lineHeight={11 * factor} weight="700" color={palette.stamp} width={Math.max(24, diameter - 8)} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={POSTMARK_MIN_FONT_SCALE} maxFontSizeMultiplier={POSTMARK_MAX_FONT_MULTIPLIER} ellipsizeMode="clip" />
    </View>
  );
}
