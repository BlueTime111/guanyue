import { POSTMARK_MAX_FONT_MULTIPLIER, POSTMARK_MIN_FONT_SCALE } from '@guanyue/shared';

/** 邮戳每一行：单行缩小，最小 0.8，最多 1.15 倍。再放不下就裁切，不出现省略号。 */
export const POSTMARK_LINE_TEXT = {
  numberOfLines: 1 as const,
  adjustsFontSizeToFit: true,
  minimumFontScale: POSTMARK_MIN_FONT_SCALE,
  maxFontSizeMultiplier: POSTMARK_MAX_FONT_MULTIPLIER,
  ellipsizeMode: 'clip' as const,
};
