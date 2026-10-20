import { splitGraphemes } from '@guanyue/shared';

import { SHARE_BRAND_FONT_PX, SHARE_BRAND_TRACKING_PX, SHARE_MARGIN_PX, SHARE_PX_PER_DP } from '@/share/canvas';
import { SHARE_CANVAS_WIDTH_PX } from '@/image';

/** 中点两侧各 6dp。分享图按 3 倍像素绘制。放不下时省略口号，不压缩这两侧。 */
export const SHARE_BRAND_DOT_GAP_PX = 6 * SHARE_PX_PER_DP;
/** 落款和日期之间至少 16dp。放不下时缩短落款，不缩短日期。 */
export const SHARE_BRAND_CLEARANCE_PX = 16 * SHARE_PX_PER_DP;

export const SHARE_BRAND_NAME = '回首';
export const SHARE_DATE_FONT_PX = 40;

function glyphEm(grapheme: string, asciiEm: number): number {
  const code = grapheme.codePointAt(0) ?? 0;
  if (grapheme.length === 1 && code < 128) return asciiEm;
  return 1;
}

/** 偏宽估计。日期用粗体，ASCII 按 0.62em，避免真机略宽时落到日期上。 */
export function estimateTextWidth(text: string, fontSize: number, letterSpacing: number, asciiEm: number): number {
  const parts = splitGraphemes(text);
  let width = 0;
  parts.forEach((grapheme, index) => {
    width += glyphEm(grapheme, asciiEm) * fontSize;
    if (index < parts.length - 1) width += letterSpacing;
  });
  return width;
}

export function shareDateLineWidth(dateText: string): number {
  return estimateTextWidth(dateText, SHARE_DATE_FONT_PX, 0, 0.62);
}

/** 落款自然宽度。空落款只有「回首」，没有中点。字距只算在字与字之间，末字后的那截由视图负边距抵消。 */
export function shareBrandNaturalWidth(slogan: string): number {
  const name = estimateTextWidth(SHARE_BRAND_NAME, SHARE_BRAND_FONT_PX, SHARE_BRAND_TRACKING_PX, 0.56);
  if (!slogan) return name;
  const dot = estimateTextWidth('·', SHARE_BRAND_FONT_PX, 0, 0.56);
  const tail = estimateTextWidth(slogan, SHARE_BRAND_FONT_PX, SHARE_BRAND_TRACKING_PX, 0.56);
  return name + SHARE_BRAND_DOT_GAP_PX * 2 + dot + tail;
}

export interface ShareFooterLayout {
  canvasWidth: number;
  dateWidth: number;
  brandMaxWidth: number;
  brandWidth: number;
  ellipsized: boolean;
  /** 作品名那一行的 right，给落款和 16dp 空隙让路。 */
  metaRight: number;
}

/**
 * 画布宽默认 1080（360dp）。日期永远按全文占位。
 * 落款最大宽度是日期右缘再让出 16dp 之后、到右页边之前的剩余。
 */
export function shareFooterLayout(dateText: string, slogan: string, canvasWidth = SHARE_CANVAS_WIDTH_PX): ShareFooterLayout {
  const dateWidth = shareDateLineWidth(dateText);
  const dateRight = SHARE_MARGIN_PX + dateWidth;
  const brandMaxWidth = Math.max(0, canvasWidth - dateRight - SHARE_BRAND_CLEARANCE_PX - SHARE_MARGIN_PX);
  const natural = shareBrandNaturalWidth(slogan);
  const brandWidth = Math.min(natural, brandMaxWidth);
  return {
    canvasWidth,
    dateWidth,
    brandMaxWidth,
    brandWidth,
    ellipsized: natural > brandMaxWidth + 0.5,
    metaRight: SHARE_MARGIN_PX + brandWidth + SHARE_BRAND_CLEARANCE_PX,
  };
}
