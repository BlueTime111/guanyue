import {
  LIST_STUB_WIDTH,
  LIST_TEAR_RADIUS,
  MINI_TEAR_RADIUS,
  PERFORATION_CENTER_SPACING,
  PERFORATION_DIAMETER,
  POSTMARK_ROTATION_DEG,
  TEAR_RADIUS,
  postmarkDiameter,
  recordStubWidth,
  ticketScale,
} from '@guanyue/shared';
import { useState, type ReactNode } from 'react';
import { PixelRatio, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { Palette } from '@/theme/palette';

export const SERIF = 'GySerif';

export type TicketVariant = 'record' | 'mini' | 'list';

function metrics(variant: TicketVariant) {
  const scale = ticketScale(PixelRatio.getFontScale());
  if (variant === 'list') {
    return { stub: LIST_STUB_WIDTH, radius: LIST_TEAR_RADIUS, corner: 10, inset: LIST_TEAR_RADIUS + 3, minHeight: 65 };
  }
  if (variant === 'mini') {
    return { stub: recordStubWidth(scale), radius: MINI_TEAR_RADIUS, corner: 10, inset: MINI_TEAR_RADIUS + 2, minHeight: 40 * scale };
  }
  return { stub: recordStubWidth(scale), radius: TEAR_RADIUS, corner: 12, inset: TEAR_RADIUS + 3, minHeight: 0 };
}

function Perforation({ height, inset, color }: { height: number; inset: number; color: string }) {
  const start = inset;
  const end = height - inset;
  const dots = [];
  for (let y = start; y <= end; y += PERFORATION_CENTER_SPACING) {
    dots.push(<Circle key={y} cx={PERFORATION_DIAMETER / 2} cy={y} r={PERFORATION_DIAMETER / 2} fill={color} />);
  }
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ pointerEvents: 'none' }}>
      <Svg width={PERFORATION_DIAMETER} height={height}>
        {dots}
      </Svg>
    </View>
  );
}

function Notch({ radius, stub, edge, palette }: { radius: number; stub: number; edge: 'top' | 'bottom'; palette: Palette }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        pointerEvents: 'none',
        position: 'absolute',
        width: radius * 2,
        height: radius * 2,
        borderRadius: radius,
        backgroundColor: palette.bg,
        borderWidth: 1,
        borderColor: palette.cardLine,
        left: stub - radius,
        top: edge === 'top' ? -radius : undefined,
        bottom: edge === 'bottom' ? -radius : undefined,
      }}
    />
  );
}

export function TicketCard({
  variant,
  palette,
  stub,
  body,
  accessibilityLabel,
}: {
  variant: TicketVariant;
  palette: Palette;
  stub: ReactNode;
  body: ReactNode;
  accessibilityLabel?: string;
}) {
  const [height, setHeight] = useState(0);
  const { stub: stubWidth, radius, corner, inset, minHeight } = metrics(variant);
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={{
        backgroundColor: palette.card,
        borderRadius: corner,
        borderWidth: 1,
        borderColor: palette.cardLine,
        overflow: 'hidden',
        minHeight,
        boxShadow: '0 1px 2px rgba(60, 50, 30, 0.06)',
        elevation: 1,
      }}>
      <View style={{ flexDirection: 'row', minHeight }}>
        <View style={{ width: stubWidth, alignItems: 'center', justifyContent: variant === 'mini' ? 'center' : 'flex-start', paddingTop: variant === 'mini' ? 0 : 12, paddingBottom: 10 }}>
          {stub}
        </View>
        <View style={{ flex: 1, paddingTop: 10, paddingRight: 14, paddingBottom: 11, paddingLeft: 12 }}>{body}</View>
      </View>
      <View style={{ position: 'absolute', left: stubWidth - PERFORATION_DIAMETER / 2, top: 0, bottom: 0, pointerEvents: 'none' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {height > 0 ? <Perforation height={height} inset={inset} color={palette.perf} /> : null}
      </View>
      <Notch radius={radius} stub={stubWidth} edge="top" palette={palette} />
      <Notch radius={radius} stub={stubWidth} edge="bottom" palette={palette} />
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
  const diameter = postmarkDiameter(PixelRatio.getFontScale());
  const center = diameter / 2;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: diameter, height: diameter, transform: [{ rotate: `${POSTMARK_ROTATION_DEG}deg` }], alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={diameter} height={diameter} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
        <Circle cx={center} cy={center} r={center - 1} stroke={palette.stamp} strokeWidth={1.5} fill="none" />
        <Circle cx={center} cy={center} r={center - 4} stroke={palette.stamp} strokeWidth={1} strokeOpacity={0.75} fill="none" />
      </Svg>
      <View style={{ alignItems: 'center' }}>
        {year ? (
          <Text maxFontSizeMultiplier={1.15} style={{ color: palette.stamp, fontSize: 9, lineHeight: 11, fontWeight: '600' }}>
            {year}
          </Text>
        ) : null}
        <Text maxFontSizeMultiplier={1.15} style={{ color: palette.stamp, fontSize: 12, lineHeight: 14, fontWeight: '700' }}>
          {date}
        </Text>
      </View>
    </View>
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
