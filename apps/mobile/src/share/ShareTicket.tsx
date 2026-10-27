import { DEFAULT_SHARE_SLOGAN, UNKNOWN_CATEGORY_LABEL, WORK_TYPE_LABEL, isWorkType, saveSlogan } from '@guanyue/shared';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { SERIF } from '@/components/Ticket';
import { SHARE_CANVAS_WIDTH_PX, SHARE_IMAGE_WIDTH_PX, frameCornerRadius, imageLetterboxed, shareSlotHeight } from '@/image';
import { imageDisplayUri } from '@/images/files';
import { ImageFrame } from '@/images/frame';
import { withImageRevision } from '@/images/uriRevision';
import {
  SHARE_BODY_GAP_PX,
  SHARE_BODY_LINE_PX,
  SHARE_BRAND_BLOCK_PX,
  SHARE_BRAND_FONT_PX,
  SHARE_BRAND_LINE_PX,
  SHARE_BRAND_TOP_PX,
  SHARE_BRAND_TRACKING_PX,
  SHARE_FULL_BLOCK_PX,
  SHARE_IMAGE_GAP_BEFORE_PX,
  SHARE_IMAGE_GAP_PX,
  SHARE_MARGIN_PX,
  SHARE_STUB_DATE_LINE_PX,
  SHARE_STUB_DATE_TOP_PX,
  SHARE_STUB_HEIGHT_PX,
  SHARE_STUB_LINE_PX,
  SHARE_STUB_META_TOP_PX,
  SHARE_TITLE_LINE_PX,
  SHARE_TITLE_TOP_PX,
  SHARE_TYPE_GAP_PX,
  SHARE_TYPE_LINE_PX,
  mixHex,
  shareCanvasMetrics,
} from '@/share/canvas';
import { SHARE_BRAND_DOT_GAP_PX, shareFooterLayout } from '@/share/brandLayout';
import { sharePerforationXs, shareTicketOutline } from '@/share/outline';
import type { ShareBodyLayout } from '@/share/truncate';
import type { Palette } from '@/theme/palette';

const locked = { allowFontScaling: false, maxFontSizeMultiplier: 1 } as const;
const STAMP = 216;
const STAMP_SCALE = STAMP / 58;

function postmarkParts(date: string): { year?: string; day: string } {
  const match = /^(\d{4}年)(.+)$/.exec(date);
  if (!match) return { day: date };
  return { year: match[1], day: match[2] ?? date };
}

function wavePath(centerY: number, width: number): string {
  const amplitude = 8;
  const period = 52;
  let path = `M 0 ${centerY + amplitude * Math.sin(0)}`;
  for (let x = 2; x <= width; x += 2) {
    const y = centerY + amplitude * Math.sin((x / period) * Math.PI * 2);
    path += ` L ${x} ${y}`;
  }
  return path;
}

function SharePostmark({ palette, date }: { palette: Palette; date: string }) {
  const parts = postmarkParts(date);
  const center = STAMP / 2;
  const textWidth = STAMP - 8 * STAMP_SCALE;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: SHARE_MARGIN_PX, top: 72, width: STAMP, height: STAMP, transform: [{ rotate: '-8deg' }], alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={STAMP} height={STAMP} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Circle cx={center} cy={center} r={center - STAMP_SCALE} stroke={palette.accent} strokeWidth={1.5 * STAMP_SCALE} fill="none" />
        <Circle cx={center} cy={center} r={center - 4 * STAMP_SCALE} stroke={palette.accent} strokeWidth={STAMP_SCALE} strokeOpacity={0.75} fill="none" />
      </Svg>
      <View style={{ width: textWidth, alignItems: 'center' }}>
        {parts.year ? (
          <Text {...locked} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ width: textWidth, textAlign: 'center', color: palette.accent, fontWeight: '600', fontSize: 9 * STAMP_SCALE, lineHeight: 11 * STAMP_SCALE }}>
            {parts.year}
          </Text>
        ) : null}
        <Text {...locked} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ width: textWidth, textAlign: 'center', color: palette.accent, fontWeight: '700', fontSize: (parts.year ? 11 : 12) * STAMP_SCALE, lineHeight: (parts.year ? 13 : 14) * STAMP_SCALE }}>
          {parts.day}
        </Text>
      </View>
    </View>
  );
}

const WAVE_LEFT = 308;
const WAVE_RIGHT = 1008;
const WAVE_AMPLITUDE = 8;
const WAVE_STROKE = 4;
const WAVE_CENTERS = [162, 180, 198] as const;

function ShareWaves({ palette }: { palette: Palette }) {
  const width = WAVE_RIGHT - WAVE_LEFT;
  const color = mixHex(palette.bg, palette.accent, 0.45);
  // 盒子盖住整组波：中心跨度 + 振幅×2 + 线宽。上下各留半个线宽。
  const inset = WAVE_AMPLITUDE + WAVE_STROKE / 2;
  const top = WAVE_CENTERS[0] - inset;
  const height = WAVE_CENTERS[WAVE_CENTERS.length - 1] + inset - top;
  return (
    <Svg accessibilityElementsHidden width={width} height={height} style={{ position: 'absolute', left: WAVE_LEFT, top }}>
      {WAVE_CENTERS.map((canvasY) => (
        <Path key={canvasY} d={wavePath(canvasY - top, width)} stroke={color} strokeWidth={WAVE_STROKE} fill="none" />
      ))}
    </Svg>
  );
}

function perforationDots(): number[] {
  return sharePerforationXs(SHARE_MARGIN_PX);
}

function ShareTear({ palette }: { palette: Palette }) {
  const dots = perforationDots();
  return (
    <Svg accessibilityElementsHidden width={SHARE_CANVAS_WIDTH_PX} height={60} style={{ position: 'absolute', left: 0, top: -30 }}>
      {dots.map((x) => (
        <Circle key={x} cx={x} cy={30} r={3.5} fill={palette.perf} />
      ))}
    </Svg>
  );
}

export function ShareTicket({
  palette,
  title,
  type,
  typeLabel,
  clock,
  date,
  note,
  layout,
  images,
  imageSizes,
  imageRevision,
  onMeasure,
  onImageLoad,
  onImageError,
  imageEpoch = 0,
  slogan = DEFAULT_SHARE_SLOGAN,
}: {
  palette: Palette;
  title: string;
  type: string;
  /** 分类名称。不传时，内置类型仍用原来的名字。 */
  typeLabel?: string;
  clock: string;
  date: string;
  note: string;
  layout: ShareBodyLayout | null;
  images: readonly string[];
  imageSizes?: readonly ({ width?: number | null; height?: number | null } | null)[];
  /** 只改显示地址。文件读写仍用 images 里的原路径。 */
  imageRevision?: number | string | null;
  onMeasure?: (lines: readonly string[]) => void;
  onImageLoad?: (slotKey: string) => void;
  onImageError?: (slotKey: string) => void;
  /** 重试时加一，让图片重新挂载并再等一轮 onLoad。 */
  imageEpoch?: number;
  /** 已经按保存规则整理过。空字符串只画「回首」。 */
  slogan?: string;
}) {
  const [titleLines, setTitleLines] = useState(1);
  const [stubHeight, setStubHeight] = useState(SHARE_STUB_HEIGHT_PX);
  const showNote = Boolean(note.trim());
  const bodyLines = showNote && layout ? layout.lines.length : 0;
  const imageHeights = images.map((_, index) => shareSlotHeight(imageSizes?.[index]?.width, imageSizes?.[index]?.height));
  const metrics = shareCanvasMetrics({
    titleLines,
    bodyLines,
    fullInApp: Boolean(showNote && layout?.fullInApp),
    imageHeights,
    stubHeight,
  });
  const shownType = typeLabel ?? (isWorkType(type) ? WORK_TYPE_LABEL[type] : UNKNOWN_CATEGORY_LABEL);
  const brandSlogan = saveSlogan(slogan);
  const dateLine = `${date}  ${clock}`;
  const footer = shareFooterLayout(dateLine, brandSlogan);
  const brandText = {
    color: palette.shareBrand,
    fontFamily: 'sans-serif',
    fontSize: SHARE_BRAND_FONT_PX,
    lineHeight: SHARE_BRAND_LINE_PX,
    letterSpacing: SHARE_BRAND_TRACKING_PX,
  } as const;
  // Android 把 letterSpacing 算进末字后面，那截是空的。负 marginRight 只抵消这截空位。
  // 中点两侧另用固定宽度，不跟这截空位混在一起，放不下时也不缩小。
  const trimTracking = { marginRight: -SHARE_BRAND_TRACKING_PX } as const;
  const dotGap = { width: SHARE_BRAND_DOT_GAP_PX, flexShrink: 0 } as const;

  return (
    <View testID="share-canvas" style={{ width: SHARE_CANVAS_WIDTH_PX, height: metrics.height, backgroundColor: palette.shareMat }}>
      <Svg pointerEvents="none" width={SHARE_CANVAS_WIDTH_PX} height={metrics.height} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Path testID="share-outline" d={shareTicketOutline(metrics.height, metrics.stubTop)} fill={palette.bg} stroke={palette.shareEdge} strokeWidth={2} />
      </Svg>
      <View testID="share-header" style={{ height: SHARE_TITLE_TOP_PX }}>
        <SharePostmark palette={palette} date={date} />
        <ShareWaves palette={palette} />
      </View>
      <Text
        {...locked}
        onTextLayout={(event) => {
          const next = Math.max(1, event.nativeEvent.lines.length);
          setTitleLines((current) => (current === next ? current : next));
        }}
        style={{ marginHorizontal: SHARE_MARGIN_PX, color: palette.text, fontFamily: SERIF, fontSize: 96, lineHeight: SHARE_TITLE_LINE_PX }}>
        {title}
      </Text>
      <Text {...locked} style={{ marginTop: SHARE_TYPE_GAP_PX, marginHorizontal: SHARE_MARGIN_PX, height: SHARE_TYPE_LINE_PX, color: palette.accent, fontSize: 40, lineHeight: SHARE_TYPE_LINE_PX, fontWeight: '700', letterSpacing: 6 }}>
        {shownType}
      </Text>
      {showNote ? (
        <View style={{ marginTop: SHARE_BODY_GAP_PX, marginHorizontal: SHARE_MARGIN_PX, width: SHARE_IMAGE_WIDTH_PX }}>
          {layout ? (
            layout.lines.map((line, index) => (
              <Text key={`${index}-${line}`} {...locked} style={{ color: palette.text, fontFamily: SERIF, fontSize: 46, lineHeight: SHARE_BODY_LINE_PX }}>
                {line || ' '}
              </Text>
            ))
          ) : (
            <Text
              {...locked}
              onTextLayout={(event) => onMeasure?.(event.nativeEvent.lines.map((line) => line.text))}
              style={{ color: palette.text, fontFamily: SERIF, fontSize: 46, lineHeight: SHARE_BODY_LINE_PX }}>
              {note}
            </Text>
          )}
          {layout?.fullInApp ? (
            <Text {...locked} style={{ marginTop: 8, height: SHARE_FULL_BLOCK_PX - 8, color: palette.accent, fontSize: 36, lineHeight: 52, fontWeight: '700' }}>全文见 App</Text>
          ) : null}
        </View>
      ) : null}
      {images.map((path, index) => {
        const size = imageSizes?.[index];
        const slotHeight = imageHeights[index] ?? shareSlotHeight();
        const letterbox = imageLetterboxed(size?.width, size?.height);
        return (
          <View key={path} style={{ marginTop: index === 0 ? SHARE_IMAGE_GAP_BEFORE_PX : SHARE_IMAGE_GAP_PX, marginHorizontal: SHARE_MARGIN_PX }}>
            <ImageFrame
              key={imageEpoch}
              uri={withImageRevision(imageDisplayUri(path), imageRevision)}
              width={SHARE_IMAGE_WIDTH_PX}
              height={slotHeight}
              radius={frameCornerRadius(32, slotHeight)}
              resizeMode={letterbox ? 'contain' : 'cover'}
              mat={letterbox ? palette.imgMat : undefined}
              imageWidth={size?.width}
              imageHeight={size?.height}
              fadeDuration={0}
              onLoaded={() => onImageLoad?.(`${path}-${index}`)}
              onFail={() => onImageError?.(`${path}-${index}`)}
            />
          </View>
        );
      })}
      <View testID="share-stub" style={{ position: 'absolute', left: 0, width: SHARE_CANVAS_WIDTH_PX, top: metrics.stubTop, height: stubHeight }}>
        <ShareTear palette={palette} />
        <Text testID="share-date" {...locked} style={{ position: 'absolute', left: SHARE_MARGIN_PX, top: SHARE_STUB_DATE_TOP_PX, color: palette.text, fontSize: 40, lineHeight: SHARE_STUB_DATE_LINE_PX, fontWeight: '700' }}>{dateLine}</Text>
        <Text
          testID="share-meta"
          {...locked}
          onTextLayout={(event) => {
            const next = SHARE_STUB_HEIGHT_PX + Math.max(0, event.nativeEvent.lines.length - 1) * SHARE_STUB_LINE_PX;
            setStubHeight((current) => (current === next ? current : next));
          }}
          style={{ position: 'absolute', left: SHARE_MARGIN_PX, right: footer.metaRight, top: SHARE_STUB_META_TOP_PX, color: palette.text2, fontSize: 30, lineHeight: SHARE_STUB_LINE_PX }}>
          {`${title} · ${shownType}`}
        </Text>
        <View testID="share-brand" style={{ position: 'absolute', right: SHARE_MARGIN_PX, top: SHARE_BRAND_TOP_PX, height: SHARE_BRAND_BLOCK_PX, maxWidth: footer.brandMaxWidth, justifyContent: 'center', alignItems: 'flex-end' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', maxWidth: footer.brandMaxWidth }}>
            <Text testID="share-brand-name" {...locked} style={{ ...brandText, fontWeight: '500', flexShrink: 0, ...trimTracking }}>回首</Text>
            {brandSlogan ? (
              <>
                <View testID="share-brand-gap" style={dotGap} />
                <Text
                  testID="share-brand-dot"
                  {...locked}
                  style={{
                    color: palette.shareBrand,
                    fontFamily: 'sans-serif',
                    fontSize: SHARE_BRAND_FONT_PX,
                    lineHeight: SHARE_BRAND_LINE_PX,
                    letterSpacing: 0,
                    fontWeight: '400',
                    flexShrink: 0,
                  }}>
                  ·
                </Text>
                <View testID="share-brand-gap" style={dotGap} />
                <Text testID="share-brand-slogan" {...locked} numberOfLines={1} ellipsizeMode="tail" style={{ ...brandText, flexShrink: 1, minWidth: 0, fontWeight: '400', ...trimTracking }}>{brandSlogan}</Text>
              </>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}
