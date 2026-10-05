import { ticketScale } from '@guanyue/shared';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, PixelRatio, Platform, useWindowDimensions } from 'react-native';

import { useTheme } from '@/theme/Theme';

const FontScaleContext = createContext<number | null>(null);

/** 截图和测试可以强制字号倍数。平时读系统。 */
export function FontScaleProvider({ forced, children }: { forced?: number | null; children: ReactNode }) {
  return <FontScaleContext.Provider value={forced ?? null}>{children}</FontScaleContext.Provider>;
}

export function useFontScale(): number {
  const forced = useContext(FontScaleContext);
  const [scale, setScale] = useState(() => (forced != null && Number.isFinite(forced) ? forced : PixelRatio.getFontScale()));

  useEffect(() => {
    if (forced != null && Number.isFinite(forced)) {
      setScale(forced);
      return;
    }
    const read = () => setScale(PixelRatio.getFontScale());
    read();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => app.remove();
  }, [forced]);

  return scale;
}

export function useStructuralScale(): number {
  return ticketScale(useFontScale());
}

/** 图标或单选圈相对第一行文字顶部的偏移。lineHeight 传设计行高；按系统字号倍数估算。 */
export function firstLineIconOffset(lineHeight: number, iconSize: number, fontScale: number): number {
  return (lineHeight * fontScale - iconSize) / 2;
}

/** 用第一行实际渲染高度算偏移。Android 14 的字号不是线性的，2× 下 20sp 约 34dp，不是 40。 */
export function firstLineIconOffsetFromRendered(renderedLineHeight: number, iconSize: number): number {
  return (renderedLineHeight - iconSize) / 2;
}

export function resolvedFirstLineOffset(platform: string, measured: number | null, fallback: number): number {
  if (platform !== 'android' || measured == null) return fallback;
  return measured;
}

export type FirstLineLayoutEvent = { nativeEvent: { lines?: Array<{ height?: number }> } };

/**
 * 还没有实测时保持 null。和回退值差不到 0.5 不写入。
 * 写过一次就锁住。acceptNew 只在字号、窗口宽度或深浅色变了之后打开一次：
 * 新值和旧值差不到 0.5 就原样返回，避免 setState 打转。
 */
export function nextMeasuredLineHeight(prev: number | null, fallback: number, measured: number, acceptNew = false): number | null {
  if (!(measured > 0)) return prev;
  if (prev != null && !acceptNew) return prev;
  if (prev != null && Math.abs(measured - prev) < 0.5) return prev;
  if (Math.abs(measured - fallback) < 0.5) return null;
  return measured;
}

/**
 * Android 首帧用 fallbackHeight，onTextLayout 的 lines[0].height 到来后改用实测，只跳一帧。
 * 系统字号、窗口宽度或深浅色变化时清空已测值，先退回公式，并换一代。
 * 这一代之前发出的 onTextLayout（布局先于字号到达，或旧事件晚到）对不上代数，直接丢掉。
 * Android 14 在只改深浅色或宽度时，行高数字没变就不会再发 onTextLayout。
 * 调用方要把 generation 当作测量 Text 的 key，换代就重新挂载，才能再量到一次。
 * 图标偏移和信纸横线都走这里。iOS 保持 fallbackHeight，不挂 onTextLayout。
 */
export function useMeasuredFirstLine(fallbackHeight: number): {
  height: number;
  generation: number;
  onTextLayout?: (event: FirstLineLayoutEvent) => void;
} {
  const fontScale = useFontScale();
  const windowWidth = useWindowDimensions().width;
  const { scheme } = useTheme();
  const [measured, setMeasured] = useState<number | null>(null);
  const fallbackRef = useRef(fallbackHeight);
  fallbackRef.current = fallbackHeight;
  const resetKey = `${fallbackHeight}|${fontScale}|${windowWidth}|${scheme}`;
  const keyRef = useRef(resetKey);
  const generationRef = useRef(0);
  if (keyRef.current !== resetKey) {
    keyRef.current = resetKey;
    generationRef.current += 1;
    if (measured !== null) setMeasured(null);
  }
  const generation = generationRef.current;
  const onTextLayout = useCallback((event: FirstLineLayoutEvent) => {
    const height = event.nativeEvent.lines?.[0]?.height;
    if (height == null) return;
    setMeasured((prev) => {
      if (generationRef.current !== generation) return prev;
      // 清空后的第一帧 prev 是 null，会收下新值；同一代里再来的事件仍然锁住。
      return nextMeasuredLineHeight(prev, fallbackRef.current, height, false);
    });
  }, [generation]);
  if (Platform.OS !== 'android') return { height: fallbackHeight, generation };
  return { height: measured ?? fallbackHeight, generation, onTextLayout };
}

/**
 * Android 用第一行实测高度算图标偏移；还没量到时用倍数公式。
 * iOS 的字号按倍数线性放大，继续用公式。
 */
export function useFirstLineIconOffset(designLineHeight: number, iconSize: number): {
  offset: number;
  generation: number;
  onTextLayout?: (event: FirstLineLayoutEvent) => void;
} {
  const fontScale = useFontScale();
  const fallback = firstLineIconOffset(designLineHeight, iconSize, fontScale);
  const { height, onTextLayout, generation } = useMeasuredFirstLine(designLineHeight * fontScale);
  if (Platform.OS !== 'android') return { offset: fallback, generation };
  return { offset: firstLineIconOffsetFromRendered(height, iconSize), generation, onTextLayout };
}

/** 网页不会自动放大 Text，字号和行高都乘系统倍数。
 *  原生 Android / iOS 会按系统字号放大 fontSize 和 lineHeight，这里不再乘，避免 2× 变成 4×。 */
export function useType(size: number, lineHeight?: number): { fontSize: number; lineHeight?: number } {
  const scale = useFontScale();
  if (Platform.OS === 'web') {
    return { fontSize: size * scale, lineHeight: lineHeight == null ? undefined : lineHeight * scale };
  }
  return { fontSize: size, lineHeight };
}

/** 没有走 useType 的字号。网页按系统倍数放大，原生保持 1× 值交给系统。 */
export function usePx(): (size: number) => number {
  const scale = useFontScale();
  return (size: number) => (Platform.OS === 'web' ? size * scale : size);
}
