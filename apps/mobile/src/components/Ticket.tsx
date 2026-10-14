import {
  LIST_STUB_WIDTH,
  LIST_TEAR_RADIUS,
  MINI_TEAR_RADIUS,
  PERFORATION_CENTER_SPACING,
  PERFORATION_DIAMETER,
  POSTMARK_DATE_FONT,
  POSTMARK_MAX_FONT_MULTIPLIER,
  POSTMARK_MIN_FONT_SCALE,
  POSTMARK_PREVIOUS_DATE_FONT,
  POSTMARK_ROTATION_DEG,
  TEAR_RADIUS,
  postmarkDiameter,
  recordStubWidth,
  ticketScale,
} from '@guanyue/shared';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Text, View, type TextStyle } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import {
  EMPTY_SKETCH,
  LIST_PERFORATION_INSET,
  MINI_PERFORATION_INSET,
  RECORD_PERFORATION_INSET,
  bottomShadowNotch,
  perforationYs,
  ticketOutline,
} from '@/components/ticketOutline';

import type { Palette } from '@/theme/palette';
import { POSTMARK_LINE_TEXT } from '@/text/postmarkLine';
import { ticketElevation } from '@/theme/elevation';
import { useFontScale } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';

export const SERIF = 'GySerif';

export type TicketVariant = 'record' | 'mini' | 'list';

function metrics(variant: TicketVariant, fontScale: number) {
  const scale = ticketScale(fontScale);
  if (variant === 'list') {
    return { stub: LIST_STUB_WIDTH, radius: LIST_TEAR_RADIUS, corner: 10, inset: LIST_PERFORATION_INSET, minHeight: 65 };
  }
  if (variant === 'mini') {
    return { stub: recordStubWidth(scale), radius: MINI_TEAR_RADIUS, corner: 10, inset: MINI_PERFORATION_INSET, minHeight: 40 * scale };
  }
  return { stub: recordStubWidth(scale), radius: TEAR_RADIUS, corner: 12, inset: RECORD_PERFORATION_INSET, minHeight: 0 };
}

function Perforation({ height, inset, color }: { height: number; inset: number; color: string }) {
  const dots = perforationYs(height, inset, PERFORATION_CENTER_SPACING).map((y) => (
    <Circle key={y} cx={PERFORATION_DIAMETER / 2} cy={y} r={PERFORATION_DIAMETER / 2} fill={color} />
  ));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ pointerEvents: 'none' }}>
      <Svg width={PERFORATION_DIAMETER} height={height}>
        {dots}
      </Svg>
    </View>
  );
}

export function TicketCard({
  variant,
  palette,
  stub,
  body,
  accessibilityLabel,
  backgroundColor,
}: {
  variant: TicketVariant;
  palette: Palette;
  stub: ReactNode;
  body: ReactNode;
  accessibilityLabel?: string;
  /** 按下时整张票根（存根和正文）换成 surface-pressed。缺口、描边、打孔、阴影不跟它走。 */
  backgroundColor?: string;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { scheme } = useTheme();
  const fontScale = useFontScale();
  const { stub: stubWidth, radius, corner, inset, minHeight } = metrics(variant, fontScale);
  const miniPad = 11 * ticketScale(fontScale);
  const fill = backgroundColor ?? palette.card;
  const ready = size.width > 0 && size.height > 0;
  const dy = ticketElevation(scheme);
  const outline = ready ? ticketOutline(size.width, size.height, stubWidth, radius, corner) : '';
  const shadowNotch = ready ? bottomShadowNotch(stubWidth, size.height, radius + dy) : '';
  return (
    <View style={{ minHeight }}>
      {/* 投影、轮廓、缺口盖层必须在正文前面。安卓上整卡填色的 Svg 若留在卡片里或作为最后一个子节点，正文不会画出来。 */}
      <View testID="ticket-decor" pointerEvents="none" collapsable={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0, width: ready ? size.width : 0, height: ready ? size.height + dy : 0, zIndex: 0 }}>
        {ready ? (
          <Svg width={size.width} height={size.height + dy} pointerEvents="none" style={{ zIndex: 0 }}>
            <Path testID="ticket-shadow" d={outline} fill={palette.ticketShadow} transform={`translate(0 ${dy})`} />
            {/* 盖层填 palette.bg，假定票根放在页面底色上。若放在别的背景上，改传那个父级背景色。 */}
            <Path testID="ticket-shadow-notch" d={shadowNotch} fill={palette.bg} />
            <Path testID="ticket-outline" d={outline} fill={fill} stroke={palette.cardLine} strokeWidth={1} />
          </Svg>
        ) : null}
      </View>
      <View
        testID="ticket-card"
        collapsable={false}
        accessibilityLabel={accessibilityLabel}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
        }}
        style={{
          position: 'relative',
          zIndex: 1,
          borderRadius: corner,
          overflow: ready ? 'visible' : 'hidden',
          minHeight,
          ...(ready ? {} : { backgroundColor: fill, borderWidth: 1, borderColor: palette.cardLine }),
        }}>
        <View testID="ticket-body" style={{ flexDirection: 'row', minHeight, padding: ready ? 1 : 0 }}>
          <View style={{ width: stubWidth, alignItems: 'center', justifyContent: variant === 'mini' ? 'center' : 'flex-start', paddingTop: variant === 'mini' ? 0 : 12, paddingBottom: variant === 'mini' ? 0 : 10 }}>
            {stub}
          </View>
          <View style={{ flex: 1, justifyContent: variant === 'mini' ? 'center' : 'flex-start', paddingTop: variant === 'mini' ? miniPad : 10, paddingRight: 14, paddingBottom: variant === 'mini' ? miniPad : 11, paddingLeft: 12 }}>{body}</View>
        </View>
        <View style={{ position: 'absolute', left: stubWidth - PERFORATION_DIAMETER / 2, top: 0, bottom: 0, pointerEvents: 'none' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {ready ? <Perforation height={size.height} inset={inset} color={palette.perf} /> : null}
        </View>
      </View>
    </View>
  );
}

/** 「我的作品」空状态的线描票根。轮廓、分界和星绕中心转 −6°；同心圆和底部虚线不转。 */
export function EmptyTicketSketch() {
  const { palette } = useTheme();
  const sketch = EMPTY_SKETCH;
  const ink = {
    fill: 'none' as const,
    stroke: palette.stamp,
    strokeWidth: sketch.stroke,
    strokeLinecap: sketch.lineCap,
    strokeLinejoin: sketch.lineJoin,
  };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: sketch.width, height: sketch.height, marginBottom: 18 }}>
      <Svg testID="empty-ticket-sketch" width={sketch.width} height={sketch.height} pointerEvents="none">
        <G testID="empty-ticket-rotate" transform={`rotate(${sketch.rotation} ${sketch.originX} ${sketch.originY})`}>
          <Path testID="empty-ticket-outline" d={sketch.outline} {...ink} />
          <Path testID="empty-ticket-stub" d={sketch.stub} strokeDasharray={sketch.stubDash} {...ink} />
          <Path testID="empty-ticket-star" d={sketch.star} {...ink} />
        </G>
        <Circle testID="empty-ticket-ring" cx={sketch.ring.x} cy={sketch.ring.y} r={sketch.ring.outer} {...ink} />
        <Circle testID="empty-ticket-ring" cx={sketch.ring.x} cy={sketch.ring.y} r={sketch.ring.inner} {...ink} />
        <Path testID="empty-ticket-mark" d={sketch.mark} strokeDasharray={sketch.markDash} {...ink} />
      </Svg>
    </View>
  );
}

export function Postmark({
  palette,
  date,
  year,
}: {
  palette: Palette;
  date: string;
  year?: string;
}) {
  const fontScale = useFontScale();
  const diameter = postmarkDiameter(fontScale);
  const center = diameter / 2;
  const dateSize = year ? POSTMARK_PREVIOUS_DATE_FONT : POSTMARK_DATE_FONT;
  const dateLine = year ? 13 : 14;
  const webFactor = Platform.OS === 'web' ? Math.min(fontScale, POSTMARK_MAX_FONT_MULTIPLIER) : 1;
  const textWidth = Math.max(24, diameter - 8);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: diameter, height: diameter, transform: [{ rotate: `${POSTMARK_ROTATION_DEG}deg` }], alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={diameter} height={diameter} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
        <Circle cx={center} cy={center} r={center - 1} stroke={palette.stamp} strokeWidth={1.5} fill="none" />
        <Circle cx={center} cy={center} r={center - 4} stroke={palette.stamp} strokeWidth={1} strokeOpacity={0.75} fill="none" />
      </Svg>
      <View style={{ width: textWidth, alignItems: 'center' }}>
        {year ? <StampLine text={year} size={9 * webFactor} lineHeight={11 * webFactor} weight="600" color={palette.stamp} width={textWidth} /> : null}
        <StampLine text={date} size={dateSize * webFactor} lineHeight={dateLine * webFactor} weight="700" color={palette.stamp} width={textWidth} />
      </View>
    </View>
  );
}

/** 邮戳里的一行字。缩到 0.8 还放不下就按内圈裁切，任何情况下都不出现省略号。 */
export function StampLine({
  text,
  size,
  lineHeight,
  weight,
  color,
  width,
  ...stampText
}: {
  text: string;
  size: number;
  lineHeight: number;
  weight: '600' | '700';
  color: string;
  width: number;
} & Record<string, unknown>) {
  const ref = useRef<Text>(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node || width <= 0) return;
    node.style.whiteSpace = 'nowrap';
    node.style.textOverflow = 'clip';
    node.style.overflow = 'hidden';
    node.style.fontSize = `${size}px`;
    const needed = node.scrollWidth;
    const raw = needed > width && needed > 0 ? Math.min(1, width / needed) : 1;
    const ratio = Math.max(POSTMARK_MIN_FONT_SCALE, raw);
    setFit((current) => (Math.abs(current - ratio) < 0.005 ? current : ratio));
  }, [size, text, width]);
  const shown = Platform.OS === 'web' ? fit : 1;
  return (
    <Text
      ref={ref}
      {...POSTMARK_LINE_TEXT}
      {...stampText}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={POSTMARK_MIN_FONT_SCALE}
      maxFontSizeMultiplier={POSTMARK_MAX_FONT_MULTIPLIER}
      ellipsizeMode="clip"
      style={
        {
          width,
          overflow: 'hidden',
          color,
          fontWeight: weight,
          textAlign: 'center',
          fontSize: size * shown,
          lineHeight: lineHeight * shown,
          textOverflow: 'clip',
          whiteSpace: 'nowrap',
        } as TextStyle
      }>
      {text}
    </Text>
  );
}

export function WaveRule({ palette, width }: { palette: Palette; width: number }) {
  const amplitude = 1.5;
  const pathAt = (y: number) => {
    const cycles = 8;
    const step = width / (cycles * 2);
    let path = `M 0 ${y}`;
    for (let index = 0; index < cycles * 2; index += 1) {
      const x = (index + 1) * step;
      const control = y + (index % 2 === 0 ? -amplitude : amplitude);
      path += ` Q ${x - step / 2} ${control} ${x} ${y}`;
    }
    return path;
  };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ pointerEvents: 'none' }}>
    <Svg width={Math.max(width, 1)} height={18}>
      <Path d={pathAt(4)} stroke={palette.stamp} strokeWidth={1.2} strokeOpacity={0.45} fill="none" />
      <Path d={pathAt(9)} stroke={palette.stamp} strokeWidth={1.2} strokeOpacity={0.45} fill="none" />
      <Path d={pathAt(14)} stroke={palette.stamp} strokeWidth={1.2} strokeOpacity={0.45} fill="none" />
    </Svg>
    </View>
  );
}
