import { ticketScale } from '@guanyue/shared';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, PixelRatio, Platform } from 'react-native';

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

/** 图标或单选圈相对第一行文字顶部的偏移。lineHeight 传设计行高；实际行高是它乘系统字号。 */
export function firstLineIconOffset(lineHeight: number, iconSize: number, fontScale: number): number {
  return (lineHeight * fontScale - iconSize) / 2;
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
