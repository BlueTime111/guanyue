import { formatClock, formatDate, formatDateTime } from '@guanyue/shared';
import * as Clipboard from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { useCategoryPresentation } from '@/category/catalog';
import { Icon, type IconName } from '@/components/Icon';
import { SERIF } from '@/components/Ticket';
import { PrimaryButton, ToastProvider, useToast } from '@/components/ui';
import { SHARE_CANVAS_WIDTH_PX, SHARE_IMAGE_WIDTH_PX, shareEmptyBodyLabel } from '@/image';
import { clearShareTemps } from '@/images/files';
import { createId } from '@/lib/id';
import { sharePngFileName } from '@/share/name';
import { saveToGallery } from '@/share/gallery';
import { ShareTicket } from '@/share/ShareTicket';
import { useShareSlogan } from '@/share/sloganStore';
import { shareClipboardText, sharePreviewAccessibilityLabel } from '@/share/text';
import { layoutShareBody, type ShareBodyLayout } from '@/share/truncate';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';

function sameLines(current: readonly string[] | null, next: readonly string[]): boolean {
  if (!current || current.length !== next.length) return false;
  return current.every((line, index) => line === next[index]);
}

function imageSlotKey(path: string, index: number): string {
  return `${path}-${index}`;
}

/** 这一轮图片超过这个时间还没全部 onLoad，算失败，不截图。 */
export const SHARE_IMAGE_LOAD_TIMEOUT_MS = 8000;

export const SHARE_IMAGE_MISSING_BANNER = '有图片没加载出来';

export const SHARE_IMAGE_RETRY_LABEL = '重试';

export const SHARE_IMAGE_FAILED_BANNER = '有图片加载失败，可以先去掉这张图再分享';

/** 删掉这一代分享图所在的缓存目录。只认 share- 开头的目录，避免误删整个缓存。 */
function deleteShareDir(fileUri: string): void {
  const cut = fileUri.lastIndexOf('/');
  if (cut <= 0) return;
  const dirUri = fileUri.slice(0, cut);
  const name = dirUri.slice(dirUri.lastIndexOf('/') + 1);
  if (!name.startsWith('share-')) return;
  try {
    const dir = new Directory(dirUri);
    if (dir.exists) dir.delete();
  } catch {
    // 删不掉的目录下次冷启动再清。
  }
}

function holdCount(held: Map<string, number>, fileUri: string): number {
  return held.get(fileUri) ?? 0;
}

function acquireHold(held: Map<string, number>, fileUri: string): void {
  held.set(fileUri, holdCount(held, fileUri) + 1);
}

function dropOwnedUri(fileUri: string | null, held: Map<string, number>, doomed: Set<string>, shared: Set<string>): void {
  if (!fileUri) return;
  if (holdCount(held, fileUri) > 0) {
    doomed.add(fileUri);
    return;
  }
  if (shared.has(fileUri)) return;
  deleteShareDir(fileUri);
}

function finishHeldUri(fileUri: string, held: Map<string, number>, doomed: Set<string>, shared: Set<string>): void {
  const next = holdCount(held, fileUri) - 1;
  if (next > 0) {
    held.set(fileUri, next);
    return;
  }
  held.delete(fileUri);
  if (!doomed.delete(fileUri) || shared.has(fileUri)) return;
  deleteShareDir(fileUri);
}

type LoadedSlots = { shotKey: string; slots: ReadonlySet<string> };

/** 只留下新列表里还在的槽。路径或序号变了的要重新加载。 */
function retainLoadedSlots(loaded: ReadonlySet<string>, images: readonly string[]): ReadonlySet<string> {
  const next = new Set<string>();
  images.forEach((path, index) => {
    const slot = imageSlotKey(path, index);
    if (loaded.has(slot)) next.add(slot);
  });
  return next;
}

function recordLoadedSlot(current: LoadedSlots, shotKey: string, slot: string): LoadedSlots {
  // 已迁到别的节点时，丢掉旧回调；初始 '' 仍允许采纳。
  if (current.shotKey !== '' && current.shotKey !== shotKey) return current;
  const slots = current.shotKey === shotKey ? new Set(current.slots) : new Set<string>();
  if (current.shotKey === shotKey && slots.has(slot)) return current;
  slots.add(slot);
  return { shotKey, slots };
}

/** 预览和导出用同一棵票根。打开预览就开始出图。分享不写数据库，也不改 updatedAt。 */
export function SharePreview(props: {
  visible: boolean;
  onClose: () => void;
  title: string;
  type: string;
  note: string;
  recordedAt: number;
  images: readonly string[];
  imageSizes?: readonly { width: number; height: number }[];
  /** 显示地址上的 ?v=。不写进票根文字，也不改文件路径。 */
  imageRevision?: number | string | null;
}) {
  const [barHeight, setBarHeight] = useState(0);
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose}>
      <ToastProvider bottom={barHeight + 20}>
        <SharePreviewBody {...props} onBarHeight={setBarHeight} />
      </ToastProvider>
    </Modal>
  );
}

function SharePreviewBody({
  visible,
  onClose,
  title,
  type,
  note,
  recordedAt,
  images,
  imageSizes,
  imageRevision,
  onBarHeight,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  type: string;
  note: string;
  recordedAt: number;
  images: readonly string[];
  imageSizes?: readonly { width: number; height: number }[];
  imageRevision?: number | string | null;
  onBarHeight: (height: number) => void;
}) {
  const { palette, scheme } = useTheme();
  const typeName = useCategoryPresentation(type).label;
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { now, timeZone } = usePhoneTime();
  const screen = useWindowDimensions();
  const shot = useRef<View>(null);
  const measuredBox = useRef({ width: 0, height: 0 });
  const exported = useRef<{ uri: string; fileName: string } | null>(null);
  const savedUri = useRef<string | null>(null);
  const saving = useRef(false);
  const closed = useRef(false);
  const pendingReady = useRef<Array<() => void>>([]);
  const inflight = useRef<Promise<string | null> | null>(null);
  const toasted = useRef(false);
  const generation = useRef(0);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastRef = useRef(toast);
  const timeZoneRef = useRef(timeZone);
  toastRef.current = toast;
  timeZoneRef.current = timeZone;
  const [measured, setMeasured] = useState<readonly string[] | null>(null);
  const [ellipsisFits, setEllipsisFits] = useState(true);
  const [probeDone, setProbeDone] = useState(false);
  const [loadedSlots, setLoadedSlots] = useState<LoadedSlots>({ shotKey: '', slots: new Set() });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadPhase, setLoadPhase] = useState<'wait' | 'fail'>('wait');
  const [height, setHeight] = useState(0);
  const [fittedKey, setFittedKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [slowPreview, setSlowPreview] = useState(false);
  const [slowCapture, setSlowCapture] = useState(false);
  const slogan = useShareSlogan();
  const clock = formatClock(recordedAt, timeZone);
  const date = formatDate(recordedAt, now, timeZone);
  const when = formatDateTime(recordedAt, now, timeZone);
  const emptyNote = note.trim().length === 0;
  const eighth = measured && measured.length > 8 ? (measured[7] ?? '') : null;
  const needsProbe = !emptyNote && eighth != null && eighth.trim().length > 0;
  const layout: ShareBodyLayout | null = emptyNote
    ? { lines: [], fullInApp: false }
    : measured && (!needsProbe || probeDone)
      ? layoutShareBody(measured, ellipsisFits)
      : null;
  const layoutKey = layout ? layout.lines.join('\n') : '';
  const shotKey = layout ? `layout:${layoutKey}` : 'measure';
  if (loadedSlots.shotKey !== shotKey) {
    setLoadedSlots({ shotKey, slots: new Set() });
  }
  const sized = layout != null && fittedKey === layoutKey && height > 0;
  const slotsMatch = loadedSlots.shotKey === shotKey;
  const ready = loadPhase === 'wait' && sized && slotsMatch && images.every((path, index) => loadedSlots.slots.has(imageSlotKey(path, index)));
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const imageKey = images.join('\n');
  const captureKey = `${scheme}\n${title}\n${type}\n${note}\n${recordedAt}\n${imageKey}\n${slogan}`;
  const seenCapture = useRef(captureKey);
  const seenNote = useRef(note);
  const seenImages = useRef(imageKey);
  const retireUri = useRef<string | null>(null);
  const heldUris = useRef(new Map<string, number>());
  const doomedUris = useRef(new Set<string>());
  const sharedUris = useRef(new Set<string>());

  useEffect(() => {
    const noteChanged = seenNote.current !== note;
    const imagesChanged = seenImages.current !== imageKey;
    if (seenCapture.current === captureKey) return;
    seenCapture.current = captureKey;
    seenNote.current = note;
    seenImages.current = imageKey;
    // 正文、版面输入或配色变了，旧图不能再拿去保存或分享。
    generation.current += 1;
    inflight.current = null;
    if (exported.current?.uri) retireUri.current = exported.current.uri;
    exported.current = null;
    savedUri.current = null;
    toasted.current = false;
    setSlowCapture(false);
    if (noteChanged) {
      setMeasured(null);
      setEllipsisFits(true);
      setProbeDone(false);
    }
    if (imagesChanged) {
      setLoadedSlots((current) => ({ shotKey: current.shotKey, slots: retainLoadedSlots(current.slots, images) }));
      setLoadAttempt(0);
      setLoadPhase('wait');
    }
  }, [captureKey, imageKey, note]);

  useEffect(() => {
    if (!visible || ready) {
      setSlowPreview(false);
      return;
    }
    const timer = setTimeout(() => setSlowPreview(true), 400);
    return () => clearTimeout(timer);
  }, [visible, ready]);

  const imageCountRef = useRef(images.length);
  imageCountRef.current = images.length;

  useEffect(() => {
    if (!visible || ready || loadPhase !== 'wait' || imageCountRef.current === 0) return;
    const timer = setTimeout(() => {
      if (readyRef.current) return;
      setLoadPhase('fail');
    }, SHARE_IMAGE_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [visible, ready, imageKey, loadAttempt, loadPhase]);

  useEffect(() => {
    if (loadPhase !== 'fail') return;
    pendingReady.current.splice(0).forEach((resume) => resume());
  }, [loadPhase]);

  useEffect(() => {
    if (!ready) return;
    const waiters = pendingReady.current.splice(0);
    waiters.forEach((resume) => resume());
  }, [ready]);

  useEffect(() => () => {
    closed.current = true;
    generation.current += 1;
    pendingReady.current.splice(0).forEach((resume) => resume());
    if (slowTimer.current) {
      clearTimeout(slowTimer.current);
      slowTimer.current = null;
    }
    const current = exported.current?.uri ?? null;
    dropOwnedUri(current, heldUris.current, doomedUris.current, sharedUris.current);
    if (retireUri.current && retireUri.current !== current) dropOwnedUri(retireUri.current, heldUris.current, doomedUris.current, sharedUris.current);
    exported.current = null;
    retireUri.current = null;
  }, []);

  function whenReady(): Promise<void> {
    if (readyRef.current) return Promise.resolve();
    return new Promise((resolve) => {
      pendingReady.current.push(resolve);
    });
  }

  const startCaptureRef = useRef<() => Promise<string | null>>(async () => null);
  startCaptureRef.current = () => {
    if (!readyRef.current) return Promise.resolve(null);
    if (inflight.current) return inflight.current;
    if (!shot.current) return Promise.resolve(null);
    const ticket = generation.current;
    const slowHandle = setTimeout(() => setSlowCapture(true), 400);
    slowTimer.current = slowHandle;
    const promise = (async (): Promise<string | null> => {
      try {
        // onLoad 提交白底之后再等一帧，避免截到垫白之前的画面。
        await new Promise((resolve) => setTimeout(resolve, 32));
        if (ticket !== generation.current || !shot.current) return null;
        const box = measuredBox.current;
        const outputHeight = box.width > 0 && box.height > 0 ? Math.round((box.height * SHARE_CANVAS_WIDTH_PX) / box.width) : 0;
        if (!(outputHeight > 0)) {
          if (ticket === generation.current && !toasted.current) {
            toasted.current = true;
            toastRef.current({ tone: 'err', message: '没有生成分享图，请再试一次' });
          }
          return null;
        }
        clearShareTemps();
        const uri = await captureRef(shot, {
          format: 'png',
          quality: 1,
          result: 'tmpfile',
          width: SHARE_CANVAS_WIDTH_PX,
          height: outputHeight,
        });
        if (ticket !== generation.current) return null;
        const fileName = sharePngFileName(Date.now(), timeZoneRef.current);
        const folder = new Directory(Paths.cache, `share-${createId()}`);
        folder.create({ intermediates: true, idempotent: true });
        const dest = new File(folder, fileName);
        if (dest.exists) dest.delete();
        const ownedUri = dest.uri;
        await new File(uri).copy(dest);
        if (ticket !== generation.current) {
          dropOwnedUri(ownedUri, heldUris.current, doomedUris.current, sharedUris.current);
          return null;
        }
        const previous = retireUri.current;
        retireUri.current = null;
        exported.current = { uri: ownedUri, fileName };
        if (previous && previous !== ownedUri) dropOwnedUri(previous, heldUris.current, doomedUris.current, sharedUris.current);
        console.log(`GuanyueSmoke SHARE_PNG ${dest.uri}`);
        return dest.uri;
      } catch {
        if (ticket === generation.current && !toasted.current) {
          toasted.current = true;
          toastRef.current({ tone: 'err', message: '没有生成分享图，请再试一次' });
        }
        return null;
      } finally {
        clearTimeout(slowHandle);
        if (slowTimer.current === slowHandle) slowTimer.current = null;
        if (ticket === generation.current) setSlowCapture(false);
      }
    })();
    inflight.current = promise;
    void promise.then((uri) => {
      if (uri == null && inflight.current === promise) inflight.current = null;
    });
    return promise;
  };

  useEffect(() => {
    if (!visible || !ready) return;
    void startCaptureRef.current();
  }, [visible, ready]);

  const scale = (screen.width - 48) / SHARE_CANVAS_WIDTH_PX;
  const previewWidth = SHARE_CANVAS_WIDTH_PX * scale;
  const previewHeight = height * scale;
  const showSave = Platform.OS === 'android' && Number(Platform.Version) >= 29;

  function measure(lines: readonly string[]) {
    const cleaned = lines.map((line) => line.replace(/\n$/, ''));
    if (sameLines(measured, cleaned)) return;
    const line = cleaned.length > 8 ? (cleaned[7] ?? '') : '';
    setEllipsisFits(true);
    setProbeDone(!(cleaned.length > 8 && line.trim().length > 0));
    setMeasured(cleaned);
  }

  async function copyText() {
    try {
      await Clipboard.setStringAsync(shareClipboardText({ title, typeLabel: typeName, displayTime: when, note }));
      toast({ tone: 'ok', message: '已复制' });
    } catch {
      toast({ tone: 'err', message: '没有复制，请再试一次' });
    }
  }

  async function captureForUser(): Promise<string | null> {
    const seen = generation.current;
    let uri = await startCaptureRef.current();
    const current = () => Boolean(uri && exported.current?.uri === uri);
    if (current() || closed.current || generation.current === seen) return uri;
    await whenReady();
    if (closed.current || !readyRef.current) return null;
    uri = await startCaptureRef.current();
    return uri;
  }

  async function saveAlbum() {
    // 没就绪或失败时不排队。等重试成功后再点，才保存。
    if (saving.current || !readyRef.current) return;
    // 保存不写数据库，也不改 updatedAt。在途锁挡住连点。
    saving.current = true;
    setSaveBusy(true);
    toasted.current = false;
    try {
      if (closed.current || !readyRef.current) return;
      const uri = await captureForUser();
      if (closed.current) return;
      const file = exported.current;
      if (!uri || !file || file.uri !== uri) {
        if (!toasted.current) {
          toasted.current = true;
          toastRef.current({ tone: 'err', message: '没有生成分享图，请再试一次' });
        }
        return;
      }
      if (savedUri.current === uri) {
        toast({ tone: 'ok', message: '已保存到相册' });
        return;
      }
      acquireHold(heldUris.current, uri);
      try {
        await saveToGallery(uri, file.fileName);
      } finally {
        finishHeldUri(uri, heldUris.current, doomedUris.current, sharedUris.current);
      }
      if (closed.current) return;
      savedUri.current = uri;
      toast({ tone: 'ok', message: '已保存到相册' });
    } catch {
      if (!closed.current) toast({ tone: 'err', message: '没有保存成功，请再试一次' });
    } finally {
      saving.current = false;
      if (!closed.current) setSaveBusy(false);
    }
  }

  async function sharePng() {
    if (!ready || busy) return;
    setBusy(true);
    toasted.current = false;
    try {
      const uri = await captureForUser();
      if (closed.current) return;
      if (!uri) {
        if (!toasted.current) {
          toasted.current = true;
          toast({ tone: 'err', message: '没有生成分享图，请再试一次' });
        }
        return;
      }
      sharedUris.current.add(uri);
      acquireHold(heldUris.current, uri);
      let handed = false;
      try {
        const available = await Sharing.isAvailableAsync();
        if (closed.current || !available) {
          if (!closed.current) toast({ tone: 'err', message: '这台设备不能分享' });
          return;
        }
        handed = true;
        try {
          await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: '分享', UTI: 'public.png' });
        } catch {
          // 关掉系统分享面板不算失败，数据也不改。交给对方的文件留给冷启动再清。
        }
      } finally {
        if (!handed) sharedUris.current.delete(uri);
        finishHeldUri(uri, heldUris.current, doomedUris.current, sharedUris.current);
      }
    } finally {
      if (!closed.current) setBusy(false);
    }
  }

  const spinner = (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="正在生成分享图" style={{ minHeight: 240, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={palette.accent} size="large" />
    </View>
  );

  const ticket = (listen: boolean) => (
    <ShareTicket
      palette={palette}
      title={title}
      type={type}
      typeLabel={typeName}
      clock={clock}
      date={date}
      note={note}
      layout={layout}
      images={layout ? images : []}
      imageSizes={layout ? imageSizes : undefined}
      imageRevision={imageRevision}
      onMeasure={listen && layout == null && note.trim() ? measure : undefined}
      imageEpoch={loadAttempt}
      slogan={slogan}
      onImageLoad={
        listen && layout
          ? (key: string) => {
              setLoadedSlots((current) => recordLoadedSlot(current, shotKey, key));
            }
          : undefined
      }
      onImageError={
        listen && layout
          ? () => {
              setLoadPhase('fail');
            }
          : undefined
      }
    />
  );

  function retryImages() {
    if (loadPhase !== 'fail' || loadAttempt !== 0) return;
    setLoadedSlots({ shotKey, slots: new Set() });
    setLoadAttempt(1);
    setLoadPhase('wait');
  }

  const loadBanner = loadPhase !== 'fail' ? null : loadAttempt >= 1 ? SHARE_IMAGE_FAILED_BANNER : SHARE_IMAGE_MISSING_BANNER;

  const previewLabel = sharePreviewAccessibilityLabel({
    title,
    typeLabel: typeName,
    displayTime: when,
    lines: layout?.lines ?? [],
    fullInApp: layout?.fullInApp ?? false,
    imageCount: images.length,
    emptyBody: shareEmptyBodyLabel(note, images.length),
  });

  return (
      <View style={{ flex: 1, backgroundColor: palette.scrim }}>
        <View style={{ backgroundColor: palette.bg, paddingTop: insets.top, height: insets.top + 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭" onPress={onClose} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={22} color={palette.text} />
          </Pressable>
          <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: palette.text, fontSize: 17, lineHeight: 24, fontWeight: '700' }}>
            分享预览
          </Text>
          <View style={{ width: 48 }} />
        </View>
        <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: 12, flexGrow: 1, justifyContent: 'center' }}>
          {loadBanner ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={{
                alignSelf: 'stretch',
                marginHorizontal: 24,
                marginBottom: 12,
                paddingVertical: 10,
                paddingLeft: 14,
                paddingRight: 8,
                borderRadius: 12,
                backgroundColor: palette.dangerSoft,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}>
              <Text style={{ flex: 1, color: palette.danger, fontSize: 14, lineHeight: 20 }}>{loadBanner}</Text>
              {loadAttempt === 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={SHARE_IMAGE_RETRY_LABEL} onPress={retryImages} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}>
                  <Text style={{ color: palette.accent, fontSize: 15, lineHeight: 20, fontWeight: '600' }}>{SHARE_IMAGE_RETRY_LABEL}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {sized ? (
            <View
              testID="share-preview-frame"
              accessible
              accessibilityLabel={previewLabel}
              style={{
                width: previewWidth,
                height: previewHeight,
                borderRadius: 8,
                overflow: 'hidden',
                backgroundColor: palette.shareMat,
              }}>
              <View
                style={{
                  width: SHARE_CANVAS_WIDTH_PX,
                  transform: [
                    { translateX: -((1 - scale) * SHARE_CANVAS_WIDTH_PX) / 2 },
                    { translateY: -((1 - scale) * height) / 2 },
                    { scale },
                  ],
                }}>
                {ticket(false)}
              </View>
              {slowCapture ? (
                <View accessible accessibilityRole="progressbar" accessibilityLabel="正在生成分享图" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
                  <ActivityIndicator color={palette.accent} size="large" />
                </View>
              ) : null}
            </View>
          ) : slowPreview ? (
            spinner
          ) : (
            <View style={{ minHeight: 240 }} />
          )}
        </ScrollView>
        <View onLayout={(event) => onBarHeight(event.nativeEvent.layout.height)} style={{ backgroundColor: palette.card, borderTopWidth: 1, borderTopColor: palette.cardLine, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), gap: 10 }}>
          <PrimaryButton label="分享" icon="share" busy={busy} disabled={loadPhase === 'fail' || !ready} onPress={() => void sharePng()} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {showSave ? <OutlineButton label="保存到相册" icon="download" busy={saveBusy} disabled={loadPhase === 'fail' || !ready} onPress={() => void saveAlbum()} /> : null}
            <OutlineButton label="复制文字" icon="copy" onPress={() => void copyText()} />
          </View>
        </View>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -4000, top: 0, width: SHARE_CANVAS_WIDTH_PX }}>
          <View
            key={shotKey}
            ref={shot}
            collapsable={false}
            style={{ width: SHARE_CANVAS_WIDTH_PX }}
            onLayout={(event) => {
              const nextWidth = event.nativeEvent.layout.width;
              const next = event.nativeEvent.layout.height;
              if (next > 0 && nextWidth > 0) measuredBox.current = { width: nextWidth, height: next };
              if (next > 0) setHeight(next);
              if (layout) setFittedKey(layoutKey);
            }}>
            {visible ? ticket(true) : null}
          </View>
          {needsProbe && eighth ? (
            <Text
              accessible={false}
              allowFontScaling={false}
              onTextLayout={(event) => {
                setEllipsisFits(event.nativeEvent.lines.length < 2);
                setProbeDone(true);
              }}
              style={{ position: 'absolute', left: 0, top: 0, width: SHARE_IMAGE_WIDTH_PX, opacity: 0, fontFamily: SERIF, fontSize: 46, lineHeight: 80 }}>
              {`${eighth}…`}
            </Text>
          ) : null}
        </View>
      </View>
  );
}

function OutlineButton({ label, icon, onPress, busy, disabled }: { label: string; icon: IconName; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const { palette } = useTheme();
  const locked = Boolean(busy || disabled);
  const ink = disabled ? palette.text4 : palette.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: Boolean(busy), disabled: locked }}
      accessibilityLabel={busy ? '正在保存' : label}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        height: 52,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: palette.cardLine,
        backgroundColor: pressed && !locked ? palette.accentSoft : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 6,
      })}>
      {busy ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={palette.accent} />
        </View>
      ) : null}
      <Icon name={icon} size={18} color={ink} style={busy ? { opacity: 0 } : undefined} />
      <Text style={{ opacity: busy ? 0 : 1, color: ink, fontSize: 15, lineHeight: 20, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
