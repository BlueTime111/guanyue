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

/** 网页不会自动放大 Text，字号和行高都乘系统倍数。
 *  原生的 fontSize 走 sp，系统会乘，这里不再乘。显式 lineHeight 是 dp，系统不乘，所以这里乘。 */
export function useType(size: number, lineHeight?: number): { fontSize: number; lineHeight?: number } {
  const scale = useFontScale();
  const scaledLine = lineHeight == null ? undefined : lineHeight * scale;
  if (Platform.OS !== 'web') return { fontSize: size, lineHeight: scaledLine };
  return { fontSize: size * scale, lineHeight: scaledLine };
}

/** 没有走 useType 的字号。网页按系统倍数放大，原生保持 1× 值交给系统。 */
export function usePx(): (size: number) => number {
  const scale = useFontScale();
  return (size: number) => (Platform.OS === 'web' ? size * scale : size);
}
