import { WORK_TYPE_LABEL, formatClock, formatDate, type WorkType } from '@guanyue/shared';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Icon } from '@/components/Icon';
import { PrimaryButton, QuietButton, useToast } from '@/components/ui';
import { SHARE_CANVAS_WIDTH_PX } from '@/image';
import { ShareTicket } from '@/share/ShareTicket';
import { shareClipboardText } from '@/share/text';
import { layoutShareBody, type ShareBodyLayout } from '@/share/truncate';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';

/** 预览和导出用同一棵票根。分享不写数据库，也不改 updatedAt。 */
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
  const [layout, setLayout] = useState<ShareBodyLayout | null>(() => (note.trim() ? null : { lines: [], fullInApp: false }));
  const [loaded, setLoaded] = useState(0);
  const [height, setHeight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [slowPreview, setSlowPreview] = useState(false);
  const [slowCapture, setSlowCapture] = useState(false);
  const clock = formatClock(recordedAt, timeZone);
  const date = formatDate(recordedAt, now, timeZone);

  const ready = layout != null && loaded >= images.length;
  useEffect(() => {
    if (!visible || ready) {
      setSlowPreview(false);
      return;
    }
    const timer = setTimeout(() => setSlowPreview(true), 400);
    return () => clearTimeout(timer);
  }, [visible, ready]);
  const scale = (Math.min(screen.width, 480) - 48) / SHARE_CANVAS_WIDTH_PX;
  const previewWidth = SHARE_CANVAS_WIDTH_PX * scale;
  const previewHeight = height * scale;

  function measure(lines: readonly string[]) {
    setLayout((current) => current ?? layoutShareBody(lines));
    setLoaded(0);
  }

  async function copyText() {
    try {
      await Clipboard.setStringAsync(shareClipboardText({ title, typeLabel: WORK_TYPE_LABEL[type], when: `${date} ${clock}`, note }));
      toast({ tone: 'ok', message: '已复制' });
    } catch {
      toast({ tone: 'err', message: '没有复制，请再试一次' });
    }
  }

  async function sharePng() {
    if (!shot.current || !ready || busy) return;
    setBusy(true);
    setSlowCapture(false);
    const slowTimer = setTimeout(() => setSlowCapture(true), 400);
    try {
      const uri = await captureRef(shot, { format: 'png', quality: 1, result: 'tmpfile' });
      clearTimeout(slowTimer);
      setSlowCapture(false);
      const dest = new File(Paths.cache, 'guanyue-share.png');
      if (dest.exists) dest.delete();
      await new File(uri).copy(dest);
      console.log(`GuanyueSmoke SHARE_PNG ${dest.uri}`);
      if (!(await Sharing.isAvailableAsync())) {
        toast({ tone: 'err', message: '这台设备不能分享' });
        return;
      }
      try {
        await Sharing.shareAsync(dest.uri, { mimeType: 'image/png', dialogTitle: '分享', UTI: 'public.png' });
      } catch {
        // 关掉系统分享面板不算失败，数据也不改。
      }
    } catch {
      toast({ tone: 'err', message: '没有生成分享图，请再试一次' });
    } finally {
      clearTimeout(slowTimer);
      setSlowCapture(false);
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
          {layout && height > 0 ? (
            <View style={{ width: previewWidth, height: previewHeight, overflow: 'hidden' }}>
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
          <QuietButton label="复制文字" disabled={!ready || busy} onPress={() => void copyText()} />
        </View>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -4000, top: 0 }}>
          <View ref={shot} collapsable={false} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
            {visible ? ticket(true) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}
