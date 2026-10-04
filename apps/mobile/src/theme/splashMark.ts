import { ticketScale } from '@guanyue/shared';

/** 与 app.json 里 expo-splash-screen 的 imageWidth 相同。 */
export const SPLASH_MARK_WIDTH = 132;

/** splash-icon.png 与 splash-icon-dark.png 的像素尺寸，两张一致。 */
export const SPLASH_MARK_SOURCE = { width: 526, height: 259 };

export function splashMarkSize(): { width: number; height: number } {
  return {
    width: SPLASH_MARK_WIDTH,
    height: (SPLASH_MARK_WIDTH * SPLASH_MARK_SOURCE.height) / SPLASH_MARK_SOURCE.width,
  };
}

/**
 * 把标志放在整块屏幕的正中（含状态栏），与 expo-splash-screen 的居中一致。
 * viewX / viewY 是当前视图相对屏幕原点的位置；安全区域不参与计算。
 */
export function splashMarkOffset(
  screenWidth: number,
  screenHeight: number,
  viewX: number,
  viewY: number,
): { width: number; height: number; left: number; top: number } {
  const { width, height } = splashMarkSize();
  return {
    width,
    height,
    left: (screenWidth - width) / 2 - viewX,
    top: (screenHeight - height) / 2 - viewY,
  };
}

/** 「正在打开…」跟系统字号走，k = clamp(fontScale, 1, 1.3)。标志尺寸不进这里。 */
export function bootCaptionMetrics(fontScale: number): { fontSize: number; gap: number } {
  const k = ticketScale(fontScale);
  return { fontSize: 13 * k, gap: 16 * k };
}
