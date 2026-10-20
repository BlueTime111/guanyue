/** 与 app.json 里 expo-splash-screen 的 imageWidth 相同。 */
export const SPLASH_MARK_WIDTH = 132;

/** 「正在打开…」与标志的间距。字号不封顶，间距不跟着放大。 */
export const BOOT_CAPTION_GAP = 16;

/** splash-icon.png 与 splash-icon-dark.png 的像素尺寸，两张一致。 */
export const SPLASH_MARK_SOURCE = { width: 1024, height: 1024 };

export function splashMarkSize(): { width: number; height: number } {
  return {
    width: SPLASH_MARK_WIDTH,
    height: (SPLASH_MARK_WIDTH * SPLASH_MARK_SOURCE.height) / SPLASH_MARK_SOURCE.width,
  };
}
