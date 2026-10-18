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
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ADMISSION_CORNER, ADMISSION_DOT_MARGIN, ADMISSION_NOTCH_RADIUS, admissionPerforationXs, sideNotchOutline } from '@/components/ticketOutline';

import { Icon } from '@/components/Icon';
import { StampLine } from '@/components/Ticket';
import { unbreakable } from '@/list/miniTail';
import { Dialog, PrimaryButton, useToast } from '@/components/ui';
import { entryExists, getEntry, getWork, readImageCacheRevision } from '@/db/repository';
import { clearMemoryDraft, readMemoryDraft, rememberDraft } from '@/draft/memory';
import { IMAGE_MAX_PER_RECORD, coerceDraftImages, draftFromSaved, imagePickFailureMessage, sameImageList, takeIncomingImages, type DraftImage } from '@/image';
import { EntryImageCleanupError, commitEntryImages } from '@/images/commit';
import { removeImages } from '@/images/files';
import { createImageIntake, type IntakeSlot } from '@/images/intake';
import { imageContentRevision } from '@/images/uriRevision';
import { debugImportCachedStills, debugStageCachedStills } from '@/screens/debugImport';
import { debugSeedImages } from '@/screens/debugSeed';
import { DraftThumbs } from '@/screens/DraftThumbs';
import { launchRecordImagePicker, storePickedStill } from '@/images/pick';
import { leave, tryEnter } from '@/ui/reentry';
import { createId, nowMs } from '@/lib/id';
import { MeasureText } from '@/text/lines';
import { useSerif } from '@/theme/font';
import { caretRevealScroll, caretTopInPage, dockedButtonGap, keyboardRevealOffset, useKeyboardHeight } from '@/keyboard/dock';
import { PAPER_MAX_ROWS, paperBlockHeight, paperLineFallback, paperRowCount } from '@/text/paperPitch';
import { useFontScale, useMeasuredFirstLine, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';
import type { Work } from '@guanyue/shared';

type FormImage = DraftImage & { pending?: boolean; id?: string };

function imagesFromSlots(slots: readonly IntakeSlot[]): FormImage[] {
  return slots.map((slot) =>
    slot.phase === 'pending'
      ? { id: slot.id, pending: true, path: '', width: 0, height: 0 }
      : { id: slot.id, path: slot.image.path, width: slot.image.width, height: slot.image.height },
  );
}

export function RecordForm({ workId, entryId, debugImages, importStill, stageStill }: { workId?: string; entryId?: string; debugImages?: number; importStill?: string; stageStill?: string }) {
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
  const [images, setImages] = useState<FormImage[]>([]);
  const [initialImages, setInitialImages] = useState<DraftImage[]>([]);
  const [imageRevision, setImageRevision] = useState('0-0');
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
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const intakeRef = useRef<ReturnType<typeof createImageIntake> | null>(null);
  if (intakeRef.current == null) {
    intakeRef.current = createImageIntake({
      store: (asset) => storePickedStill(asset.uri, asset.width, asset.height),
      removeFiles: (paths) => removeImages(paths),
      onFailed: (message) => {
        toastRef.current({ tone: 'err', message });
      },
      onChange: (slots) => {
        setImages(imagesFromSlots(slots));
      },
    });
  }
  const draftKey = editing ? `draft:entry:${entryId}` : `draft:entry:new:${workId}`;
  // 传给输入框的是设计行高 30。系统会再放大；横线用实测行高，首帧用 30×字号倍数。
  const paperFontSize = Platform.OS === 'web' ? 17 * fontScale : 17;
  const paperLineHeight = Platform.OS === 'web' ? 30 * fontScale : 30;
  const { height: linePitch, onTextLayout: onPaperLine, generation: paperLineGeneration } = useMeasuredFirstLine(paperLineFallback(30, fontScale));
  const [noteLines, setNoteLines] = useState(1);
  const [noteScrollLine, setNoteScrollLine] = useState(0);
  const [viewport, setViewport] = useState(0);
  const [cardHeight, setCardHeight] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const pageScroll = useRef(0);
  const contentRef = useRef<View>(null);
  const labelRef = useRef<View>(null);
  const paperRef = useRef<View>(null);
  const imageRef = useRef<View>(null);
  const rows = paperRowCount(noteLines);
  const activeGuide = cursorLine - noteScrollLine;

  useEffect(() => {
    if (!keyboard || viewport <= 0) return;
    const paper = paperRef.current;
    const content = contentRef.current;
    const image = imageRef.current;
    const label = labelRef.current;
    const scroller = scrollRef.current;
    if (!paper || !content || !image || !label || !scroller || typeof paper.measureLayout !== 'function') return;
    label.measureLayout(
      content,
      (_lx, labelTop) => {
        paper.measureLayout(
          content,
          (_x, y) => {
            const cursorY = caretTopInPage(y, cursorLine, rows, linePitch, noteScrollLine);
            image.measureLayout(
              content,
              (_ix, iy, _iw, ih) => {
                const next = keyboardRevealOffset({
                  cursorY,
                  lineHeight: linePitch,
                  imageTop: iy,
                  imageBottom: iy + ih,
                  viewport,
                  labelTop,
                  current: pageScroll.current,
                });
                if (next === pageScroll.current) return;
                pageScroll.current = next;
                scroller.scrollTo({ y: next, animated: false });
              },
              () => {},
            );
          },
          () => {},
        );
      },
      () => {},
    );
  }, [keyboard, linePitch, viewport, images.length, cursorLine, noteScrollLine, rows, cardHeight]);

  useEffect(() => {
    if (!keyboard || viewport <= 0) return;
    const paper = paperRef.current;
    const content = contentRef.current;
    const label = labelRef.current;
    const scroller = scrollRef.current;
    if (!paper || !content || !scroller || typeof paper.measureLayout !== 'function') return;
    const reveal = (labelTop?: number) => {
      paper.measureLayout(
        content,
        (_x, y) => {
          const cursorY = caretTopInPage(y, cursorLine, rows, linePitch, noteScrollLine);
          const apply = (imageTop?: number, imageBottom?: number) => {
            const next = caretRevealScroll({
              current: pageScroll.current,
              cursorTop: cursorY,
              lineHeight: linePitch,
              viewport,
              labelTop,
              imageTop,
              imageBottom,
            });
            if (next === pageScroll.current) return;
            pageScroll.current = next;
            scroller.scrollTo({ y: next, animated: false });
          };
          const image = imageRef.current;
          if (image && typeof image.measureLayout === 'function') {
            image.measureLayout(content, (_ix, iy, _iw, ih) => apply(iy, iy + ih), () => apply());
            return;
          }
          apply();
        },
        () => {},
      );
    };
    if (label && typeof label.measureLayout === 'function') {
      label.measureLayout(content, (_x, labelTop) => reveal(labelTop), () => reveal());
      return;
    }
    reveal();
  }, [keyboard, cursorLine, noteScrollLine, linePitch, viewport, rows, cardHeight]);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const entry = entryId ? await getEntry(db, entryId) : null;
      const generation = await readImageCacheRevision(db);
      const ownerId = entry?.workId ?? workId;
      const owner = ownerId ? await getWork(db, ownerId) : null;
      if (cancel) return;
      if (!owner || (editing && !entry)) {
        router.back();
        return;
      }
      setWork(owner);
      if (entry) setRecordedAt(entry.recordedAt);
      setImageRevision(imageContentRevision(generation, entry?.updatedAt));
      const savedImages = draftFromSaved(entry?.images ?? [], entry?.imageSizes);
      const draftRaw = readMemoryDraft(draftKey);
      let nextNote = entry?.note ?? '';
      let nextInitialNote = entry?.note ?? '';
      let nextImages: DraftImage[] = savedImages;
      let nextInitial = savedImages;
      let nextFormId: string | null = null;
      if (draftRaw) {
        try {
          const draft = JSON.parse(draftRaw) as { id?: string; note?: string; images?: unknown };
          if (!editing && draft.id) nextFormId = draft.id;
          nextNote = draft.note ?? entry?.note ?? '';
          nextImages = coerceDraftImages(draft.images, savedImages);
        } catch {
          nextNote = entry?.note ?? '';
          nextImages = savedImages;
        }
      }
      const seeded = debugSeedImages(editing ? undefined : debugImages);
      if (seeded.length > 0) {
        nextNote = '';
        nextInitialNote = '';
        nextImages = seeded;
        nextInitial = seeded;
      } else {
        let imported: DraftImage[] = [];
        try {
          imported = await debugImportCachedStills(editing ? undefined : importStill);
        } catch {
          imported = [];
        }
        if (imported.length > 0) {
          nextNote = '';
          nextInitialNote = '';
          nextImages = takeIncomingImages(0, imported).kept;
          nextInitial = [];
        }
      }
      if (cancel) return;
      if (nextFormId) setFormId(nextFormId);
      setNote(nextNote);
      setInitialNote(nextInitialNote);
      setInitialImages(nextInitial);
      intakeRef.current?.seed(nextImages);
      const staged = debugStageCachedStills(editing ? undefined : stageStill);
      if (staged.length > 0) intakeRef.current?.accept(staged, Date.now());
      setReady(true);
    })();
    return () => {
      cancel = true;
    };
  }, [db, draftKey, debugImages, importStill, stageStill, editing, entryId, workId]);

  useEffect(() => {
    const intake = intakeRef.current;
    return () => {
      intake?.release();
    };
  }, []);

  const storedImages = useMemo(() => images.filter((image) => !image.pending && image.path.length > 0), [images]);
  const imagePaths = storedImages.map((image) => image.path);
  const initialPaths = initialImages.map((image) => image.path);
  const hasPending = images.some((image) => image.pending);
  const dirty = normalizeNote(note) !== normalizeNote(initialNote) || !sameImageList(imagePaths, initialPaths) || hasPending;
  useEffect(() => {
    if (!ready) return;
    rememberDraft(draftKey, JSON.stringify({ id: formId, note, images: storedImages.map(({ path, width, height }) => ({ path, width, height })) }), dirty);
  }, [ready, draftKey, formId, note, images, storedImages, dirty]);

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
    setBusy(true);
    const targetId = editing && entryId ? entryId : formId;
    try {
      const failedBefore = intakeRef.current?.failures() ?? 0;
      await intakeRef.current?.waitIdle();
      if ((intakeRef.current?.failures() ?? 0) > failedBefore) {
        setBusy(false);
        leave(saving);
        return;
      }
      const ready = intakeRef.current?.readyImages() ?? [];
      const draft = ready.map((image) => image.path);
      const imagesChanged = !sameImageList(draft, initialPaths);
      const exists = Boolean(editing && entryId) || (await entryExists(db, formId));
      await commitEntryImages({
        db,
        entryId: targetId,
        workId: work.id,
        note: checked.note,
        previous: initialPaths,
        draft,
        draftSizes: ready.map((image) => ({ width: image.width, height: image.height })),
        updatedAt: savedAt,
        recordedAt: savedAt,
        exists,
        noteChanged,
        imagesChanged,
      });
    } catch (error) {
      if (error instanceof EntryImageCleanupError) {
        toast({ tone: 'err', message: '记录已保存，有的图片没有写入' });
      } else {
        toast({ tone: 'err', message: '没有保存，请再试一次', detail: '文字还在' });
        setBusy(false);
        leave(saving);
        return;
      }
    }
    clearMemoryDraft(draftKey);
    allowLeave.current = true;
    router.back();
  }

  async function addImage() {
    const count = intakeRef.current?.slots().length ?? images.length;
    if (count >= IMAGE_MAX_PER_RECORD) {
      toast({ tone: 'err', message: '每条记录最多 3 张' });
      return;
    }
    if (hasPending) return;
    if (!tryEnter(picking)) return;
    const room = IMAGE_MAX_PER_RECORD - count;
    try {
      const picked = await launchRecordImagePicker(room);
      if (picked.canceled) return;
      const before = intakeRef.current?.slots().length ?? 0;
      const placed = intakeRef.current?.accept(picked.assets, Date.now());
      const added = (intakeRef.current?.slots().length ?? before) - before;
      if (placed?.overflow) toast({ tone: 'err', message: `已添加 ${added} 张，每条记录最多 3 张` });
    } catch {
      toast({ tone: 'err', message: imagePickFailureMessage('read') });
    } finally {
      leave(picking);
    }
  }

  function dropImage(index: number) {
    const path = intakeRef.current?.removeAt(index)?.path;
    if (path && path.startsWith('images/tmp/') && !initialPaths.includes(path)) void removeImages([path]);
  }

  if (!ready || !work || recordedAt == null) return <View style={{ flex: 1, backgroundColor: palette.bg }} />;

  const clock = formatClock(editing ? recordedAt : recordedAt, timeZone);
  const date = formatDate(recordedAt, now, timeZone);
  const count = noteLiveCount(note);
  const tooLong = noteExceedsLimit(note);
  const shownTime = keyboard ? timeCompact : timeType;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE, fontScale), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={22} color={palette.accent} />
        </Pressable>
        <Text style={{ flex: 1, textAlign: 'center', color: palette.text, fontSize: barType.fontSize, fontWeight: '700' }}>{editing ? '编辑记录' : '记下这一刻'}</Text>
        <View style={{ width: 48 }} />
      </View>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(event) => {
          pageScroll.current = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event) => {
          const next = event.nativeEvent.layout.height;
          setViewport((current) => (current === next ? current : next));
        }}
        contentContainerStyle={{ paddingBottom: 16 }}>
      <View ref={contentRef} collapsable={false}>
      <AdmissionCard palette={palette} onHeight={setCardHeight}>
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
        <AdmissionPerforation color={palette.perf} />
        <View style={{ paddingTop: 14, paddingHorizontal: 18, flexDirection: 'row', gap: 8 }}>
          <Text style={{ color: work.type === 'MOVIE' ? palette.movie : work.type === 'SERIES' ? palette.series : palette.manga, fontSize: px(12), fontWeight: '700' }}>{WORK_TYPE_LABEL[work.type]}</Text>
          <Text style={{ flex: 1, color: palette.text, fontFamily: serif, fontSize: px(17), lineHeight: px(24), includeFontPadding: false }}>{work.title}</Text>
        </View>
        <View ref={labelRef} collapsable={false} style={{ marginTop: 12, paddingHorizontal: 18, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.text2, fontSize: px(12) }}>写一句话</Text>
          <Text style={{ color: palette.text2, fontSize: px(12) }}>选填</Text>
        </View>
        <View ref={paperRef} collapsable={false} onLayout={(event) => setPaperWidth(event.nativeEvent.layout.width - 36)} style={{ marginTop: 2, marginHorizontal: 18, height: paperBlockHeight(linePitch, rows) }}>
          {Array.from({ length: rows }).map((_, index) => (
            <View
              key={index}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: linePitch * (index + 1) - 1,
                height: focused && index === activeGuide ? 1.5 : 1,
                backgroundColor: focused && index === activeGuide ? (tooLong || over ? palette.danger : palette.guideOn) : palette.guide,
              }}
            />
          ))}
          <TextInput
            accessibilityLabel="写一句话，选填，最多 1000 个字"
            multiline
            scrollEnabled={noteLines > PAPER_MAX_ROWS}
            autoFocus={!editing}
            value={note}
            onChangeText={(value) => {
              setNote(value);
              setOver(false);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSelectionChange={(event) => setCursor(event.nativeEvent.selection.start)}
            onScroll={(event) => {
              const next = linePitch > 0 ? Math.round(event.nativeEvent.contentOffset.y / linePitch) : 0;
              setNoteScrollLine((current) => (current === next ? current : next));
            }}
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
          <MeasureText
            testID="paper-note-lines"
            text={note.length > 0 ? note : ' '}
            width={paperWidth > 0 ? paperWidth : undefined}
            style={{ fontFamily: serif, fontSize: paperFontSize, lineHeight: paperLineHeight, includeFontPadding: false }}
            onLines={(next) => {
              const countLines = note.length === 0 ? 1 : Math.max(1, next.length);
              setNoteLines((current) => (current === countLines ? current : countLines));
              if (countLines <= PAPER_MAX_ROWS) setNoteScrollLine(0);
            }}
          />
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
        <View style={{ paddingTop: 22, paddingHorizontal: 18, flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, color: over ? palette.danger : palette.text3, fontSize: px(13), lineHeight: px(18) }}>
            {over ? '最多 1000 个字，请删减后再保存' : '也可以不写，只留下一次记录。'}
          </Text>
          <Text style={{ color: tooLong || over ? palette.danger : palette.text3, fontWeight: tooLong || over ? '600' : '400', fontSize: px(13), lineHeight: px(18) }}>{count} / 1000</Text>
        </View>
        <View
          ref={imageRef}
          collapsable={false}
          onLayout={(event) => setImageWidth(event.nativeEvent.layout.width - 36)}
          style={{ marginTop: 20, paddingHorizontal: 18, paddingBottom: 16 }}>
          <DraftThumbs
            images={images}
            width={imageWidth}
            ink={palette.accent}
            revision={imageRevision}
            addDisabled={hasPending}
            onMove={(index, direction) => intakeRef.current?.move(index, direction)}
            onRemove={dropImage}
            onAdd={() => void addImage()}
          />
        </View>
      </AdmissionCard>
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
          const intake = intakeRef.current;
          const extras = (intake?.readyImages() ?? storedImages)
            .map((image) => image.path)
            .filter((path) => path.startsWith('images/tmp/') && !initialPaths.includes(path));
          void intake?.discard();
          void removeImages(extras);
          const action = pending.current;
          if (action) navigation.dispatch(action);
          else router.back();
        }}
      />
    </KeyboardAvoidingView>
  );
}

function AdmissionCard({ palette, children, onHeight }: { palette: { card: string; cardLine: string }; children: ReactNode; onHeight?: (height: number) => void }) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [tearY, setTearY] = useState(0);
  const ready = box.width > 0 && box.height > 0 && tearY > 0;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 8 }}>
      <View testID="admission-decor" pointerEvents="none" collapsable={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0, width: ready ? box.width : 0, height: ready ? box.height : 0, zIndex: 0 }}>
        {ready ? (
          <Svg key={`${box.width}x${box.height}`} width={box.width} height={box.height} pointerEvents="none" style={{ zIndex: 0 }}>
            <Path testID="admission-outline" d={sideNotchOutline(box.width, box.height, tearY, ADMISSION_NOTCH_RADIUS, ADMISSION_CORNER)} fill={palette.card} stroke={palette.cardLine} strokeWidth={1} />
          </Svg>
        ) : null}
      </View>
      <View
        testID="admission-card"
        collapsable={false}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setBox((current) => (current.width === width && current.height === height ? current : { width, height }));
          onHeight?.(height);
        }}
        style={{
          position: 'relative',
          zIndex: 1,
          borderRadius: ADMISSION_CORNER,
          overflow: ready ? 'visible' : 'hidden',
          ...(ready ? {} : { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.cardLine }),
        }}>
        <View testID="admission-body" style={{ padding: ready ? 1 : 0 }}>
          <AdmissionTearContext.Provider value={setTearY}>{children}</AdmissionTearContext.Provider>
        </View>
      </View>
    </View>
  );
}

const AdmissionTearContext = createContext<(y: number) => void>(() => {});

function AdmissionPerforation({ color }: { color: string }) {
  const setTearY = useContext(AdmissionTearContext);
  const [width, setWidth] = useState(0);
  const dots = admissionPerforationXs(width, ADMISSION_DOT_MARGIN);
  const inner = Math.max(0, width - ADMISSION_DOT_MARGIN * 2);
  return (
    <View
      onLayout={(event) => {
        const { y, height, width: nextWidth } = event.nativeEvent.layout;
        setWidth(nextWidth);
        const center = y + height / 2;
        setTearY(center);
      }}
      style={{ height: 16, justifyContent: 'center' }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ marginHorizontal: ADMISSION_DOT_MARGIN, height: 2 }}>
        <Svg width={inner} height={2}>
          {dots.map((cx) => (
            <Circle key={cx} cx={cx} cy={1} r={1} fill={color} />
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
