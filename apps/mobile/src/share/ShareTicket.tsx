import { WORK_TYPE_LABEL, type WorkType } from '@guanyue/shared';
import { Text, View } from 'react-native';

import { SERIF } from '@/components/Ticket';
import { SHARE_CANVAS_WIDTH_PX, SHARE_IMAGE_HEIGHT_PX, SHARE_IMAGE_WIDTH_PX, shareEmptyBodyLabel } from '@/image';
import { imageDisplayUri } from '@/images/files';
import { ImageFrame } from '@/images/frame';
import type { ShareBodyLayout } from '@/share/truncate';
import type { Palette } from '@/theme/palette';

const PAGE = 64;
const STUB = 156;
const PAD_L = 48;
const PAD_R = 44;

const locked = { allowFontScaling: false, maxFontSizeMultiplier: 1 } as const;

function typeColor(palette: Palette, type: WorkType): string {
  if (type === 'MOVIE') return palette.movie;
  if (type === 'SERIES') return palette.series;
  return palette.manga;
}

export function ShareTicket({
  palette,
  title,
  type,
  clock,
  date,
  note,
  layout,
  images,
  onMeasure,
  onImageLoad,
}: {
  palette: Palette;
  title: string;
  type: WorkType;
  clock: string;
  date: string;
  note: string;
  layout: ShareBodyLayout | null;
  images: readonly string[];
  onMeasure?: (lines: readonly string[]) => void;
  onImageLoad?: () => void;
}) {
  const accent = typeColor(palette, type);
  const showNote = Boolean(note.trim());
  const emptyBody = shareEmptyBodyLabel(note, images.length);
  return (
    <View style={{ width: SHARE_CANVAS_WIDTH_PX, backgroundColor: palette.bg, paddingHorizontal: PAGE, paddingTop: 72, paddingBottom: 64 }}>
      <View style={{ borderRadius: 28, borderWidth: 2, borderColor: palette.cardLine, backgroundColor: palette.card, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ width: STUB, alignItems: 'center', justifyContent: 'center', paddingVertical: 36, paddingHorizontal: 12 }}>
            <Text {...locked} style={{ color: palette.text, fontSize: 40, lineHeight: 48, fontWeight: '700', textAlign: 'center' }}>{clock}</Text>
            <Text {...locked} style={{ marginTop: 8, color: palette.text2, fontSize: 24, lineHeight: 32, textAlign: 'center' }}>{date}</Text>
          </View>
          <View style={{ width: 2, backgroundColor: palette.perf, opacity: 0.9 }} />
          <View style={{ width: SHARE_IMAGE_WIDTH_PX + PAD_L + PAD_R, paddingLeft: PAD_L, paddingRight: PAD_R, paddingTop: 36, paddingBottom: 28 }}>
            <Text {...locked} style={{ color: palette.text, fontFamily: SERIF, fontSize: 52, lineHeight: 70 }}>{title}</Text>
            <Text {...locked} style={{ marginTop: 8, color: accent, fontSize: 28, lineHeight: 36, fontWeight: '700' }}>{WORK_TYPE_LABEL[type]}</Text>
            {showNote ? (
              <View style={{ marginTop: 28, width: SHARE_IMAGE_WIDTH_PX }}>
                {layout ? (
                  layout.lines.map((line, index) => (
                    <Text
                      key={`${index}-${line}`}
                      {...locked}
                      style={{ color: palette.text, fontFamily: SERIF, fontSize: 44, lineHeight: 72 }}>
                      {line || ' '}
                    </Text>
                  ))
                ) : (
                  <Text
                    {...locked}
                    onTextLayout={(event) => onMeasure?.(event.nativeEvent.lines.map((line) => line.text))}
                    style={{ color: palette.text, fontFamily: SERIF, fontSize: 44, lineHeight: 72 }}>
                    {note}
                  </Text>
                )}
                {layout?.fullInApp ? (
                  <Text {...locked} style={{ color: palette.accent, fontSize: 36, lineHeight: 52, fontWeight: '700' }}>全文见 App</Text>
                ) : null}
              </View>
            ) : emptyBody ? (
              <Text {...locked} style={{ marginTop: 28, color: palette.text3, fontSize: 44, lineHeight: 72 }}>{emptyBody}</Text>
            ) : null}
            {images.map((path, index) => (
              <View key={`${path}-${index}`} style={{ marginTop: 28 }}>
                <ImageFrame
                  uri={imageDisplayUri(path)}
                  width={SHARE_IMAGE_WIDTH_PX}
                  height={SHARE_IMAGE_HEIGHT_PX}
                  radius={16}
                  onSettle={onImageLoad}
                />
              </View>
            ))}
          </View>
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: palette.cardLine, paddingVertical: 28, alignItems: 'center' }}>
          <Text {...locked} style={{ color: palette.text3, fontSize: 26, lineHeight: 36 }}>观阅 · 票根手账</Text>
        </View>
      </View>
    </View>
  );
}
