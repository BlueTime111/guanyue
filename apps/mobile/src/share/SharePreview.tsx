import { WORK_TYPE_LABEL, formatClock, formatDate, formatDateTime, type WorkType } from '@guanyue/shared';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Icon } from '@/components/Icon';
import { SERIF } from '@/components/Ticket';
import { PrimaryButton, QuietButton, useToast } from '@/components/ui';
import { SHARE_CANVAS_WIDTH_PX, SHARE_IMAGE_WIDTH_PX, shareEmptyBodyLabel } from '@/image';
import { clearShareTemps } from '@/images/files';
import { sharePngFileName } from '@/share/name';
import { ShareTicket } from '@/share/ShareTicket';
import { shareClipboardText, sharePreviewAccessibilityLabel } from '@/share/text';
import { layoutShareBody, type ShareBodyLayout } from '@/share/truncate';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';

function sameLines(current: readonly string[] | null, next: readonly string[]): boolean {
  if (!current || current.length !== next.length) return false;
  return current.every((line, index) => line === next[index]);
}

/** 预览和导出用同一棵票根。打开预览就开始出图。分享不写数据库，也不改 updatedAt。 */
export function SharePreview({
  visible,
  onClose,
  title,
  type,
  note,
  recordedAt,
  images,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  type: WorkType;
  note: string;
  recordedAt: number;
  images: readonly string[];
}) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { now, timeZone } = usePhoneTime();
  const screen = useWindowDimensions();
  const shot = useRef<View>(null);
  const measuredBox = useRef({ width: 0, height: 0 });
  const inflight = useRef<Promise<string | null> | null>(null);
  const toasted = useRef(false);
  const generation = useRef(0);
  const toastRef = useRef(toast);
  const timeZoneRef = useRef(timeZone);
  toastRef.current = toast;
  timeZoneRef.current = timeZone;
  const [measured, setMeasured] = useState<readonly string[] | null>(null);
  const [ellipsisFits, setEllipsisFits] = useState(true);
  const [probeDone, setProbeDone] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [height, setHeight] = useState(0);
  const [fittedKey, setFittedKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [slowPreview, setSlowPreview] = useState(false);
  const [slowCapture, setSlowCapture] = useState(false);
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
  const sized = layout != null && fittedKey === layoutKey && height > 0;
  const ready = sized && loaded >= images.length;

  useEffect(() => {
    if (!visible || ready) {
      setSlowPreview(false);
      return;
    }
    const timer = setTimeout(() => setSlowPreview(true), 400);
    return () => clearTimeout(timer);
  }, [visible, ready]);

  useEffect(() => () => {
    generation.current += 1;
  }, []);

  const startCaptureRef = useRef<() => Promise<string | null>>(async () => null);
  startCaptureRef.current = () => {
    if (inflight.current) return inflight.current;
    const ticket = generation.current;
    const slowTimer = setTimeout(() => setSlowCapture(true), 400);
    const promise = (async () => {
      try {
        if (!shot.current) {
          inflight.current = null;
          return null;
        }
        await new Promise((resolve) => setTimeout(resolve, 32));
        if (ticket !== generation.current || !shot.current) return null;
        const box = measuredBox.current;
        const outputHeight = box.width > 0 && box.height > 0 ? Math.round((box.height * SHARE_CANVAS_WIDTH_PX) / box.width) : 0;
        if (!(outputHeight > 0)) {
          inflight.current = null;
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
        const dest = new File(Paths.cache, sharePngFileName(Date.now(), timeZoneRef.current));
        if (dest.exists) dest.delete();
        await new File(uri).copy(dest);
        if (ticket !== generation.current) {
          try {
            if (dest.exists) dest.delete();
          } catch {
            // 预览已经关掉，这张临时图下一次冷启动再清。
          }
          return null;
        }
        console.log(`GuanyueSmoke SHARE_PNG ${dest.uri}`);
        return dest.uri;
      } catch {
        inflight.current = null;
        if (ticket === generation.current && !toasted.current) {
          toasted.current = true;
          toastRef.current({ tone: 'err', message: '没有生成分享图，请再试一次' });
        }
        return null;
      } finally {
        clearTimeout(slowTimer);
        if (ticket === generation.current) setSlowCapture(false);
      }
    })();
    inflight.current = promise;
    return promise;
  };

  useEffect(() => {
    if (!visible || !ready) return;
    void startCaptureRef.current();
  }, [visible, ready]);

  const scale = (Math.min(screen.width, 480) - 48) / SHARE_CANVAS_WIDTH_PX;
  const previewWidth = SHARE_CANVAS_WIDTH_PX * scale;
  const previewHeight = height * scale;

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
      await Clipboard.setStringAsync(shareClipboardText({ title, typeLabel: WORK_TYPE_LABEL[type], displayTime: when, note }));
      toast({ tone: 'ok', message: '已复制' });
    } catch {
      toast({ tone: 'err', message: '没有复制，请再试一次' });
    }
  }

  async function sharePng() {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const uri = await startCaptureRef.current();
      if (!uri) {
        if (!toasted.current) {
          toasted.current = true;
          toast({ tone: 'err', message: '没有生成分享图，请再试一次' });
        }
        return;
      }
      if (!(await Sharing.isAvailableAsync())) {
        toast({ tone: 'err', message: '这台设备不能分享' });
        return;
      }
      try {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: '分享', UTI: 'public.png' });
      } catch {
        // 关掉系统分享面板不算失败，数据也不改。
      }
    } finally {
      setBusy(false);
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
      clock={clock}
      date={date}
      note={note}
      layout={layout}
      images={layout ? images : []}
      onMeasure={listen && layout == null && note.trim() ? measure : undefined}
      onImageLoad={listen && layout ? () => setLoaded((count) => count + 1) : undefined}
    />
  );

  const previewLabel = sharePreviewAccessibilityLabel({
    title,
    typeLabel: WORK_TYPE_LABEL[type],
    displayTime: when,
    lines: layout?.lines ?? [],
    fullInApp: layout?.fullInApp ?? false,
    imageCount: images.length,
    emptyBody: shareEmptyBodyLabel(note, images.length),
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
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
          {sized ? (
            <View accessible accessibilityLabel={previewLabel} style={{ width: previewWidth, height: previewHeight, overflow: 'hidden' }}>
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
        <View style={{ backgroundColor: palette.bg, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), gap: 10 }}>
          <PrimaryButton label="分享" icon="share" busy={busy} disabled={!ready} onPress={() => void sharePng()} />
          <QuietButton label="复制文字" disabled={busy} onPress={() => void copyText()} />
        </View>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -4000, top: 0, width: SHARE_CANVAS_WIDTH_PX }}>
          <View
            key={layout ? layoutKey : 'measure'}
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
              style={{ position: 'absolute', left: 0, top: 0, width: SHARE_IMAGE_WIDTH_PX, opacity: 0, fontFamily: SERIF, fontSize: 44, lineHeight: 72 }}>
              {`${eighth}…`}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
