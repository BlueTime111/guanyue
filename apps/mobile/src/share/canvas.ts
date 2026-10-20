import { SHARE_CANVAS_MIN_HEIGHT_PX } from '@/image';
import { SHARE_OUTER_PX } from '@/share/outline';

/** 左右页边。内容宽 936，与插图槽同宽。 */
export const SHARE_MARGIN_PX = 72;
export const SHARE_TITLE_TOP_PX = 344;
export const SHARE_TITLE_LINE_PX = 128;
export const SHARE_TYPE_GAP_PX = 8;
export const SHARE_TYPE_LINE_PX = 56;
export const SHARE_BODY_GAP_PX = 36;
export const SHARE_BODY_LINE_PX = 80;
/** 「全文见 App」占位：上距 8 含在这 60 里。 */
export const SHARE_FULL_BLOCK_PX = 60;
export const SHARE_IMAGE_GAP_BEFORE_PX = 40;
export const SHARE_IMAGE_GAP_PX = 28;
export const SHARE_STUB_HEIGHT_PX = 220;
export const SHARE_STUB_LINE_PX = 40;
/** 存根第一行日期。页脚跟这两行合成一块来居中。 */
export const SHARE_STUB_DATE_TOP_PX = 54;
export const SHARE_STUB_DATE_LINE_PX = 48;
export const SHARE_STUB_META_TOP_PX = 112;
/** 1080 宽的分享图按 360dp 的 3 倍绘制。字号固定，不跟系统字号走。 */
export const SHARE_PX_PER_DP = 3;
/** 页脚「回首」Medium，落款 Regular。设计字号 13、行高 17、字距 0.15em。中点两侧各 6dp。 */
export const SHARE_BRAND_FONT_PX = 13 * SHARE_PX_PER_DP;
/** 1.3 × 13。行盒加高，避免汉字被行盒裁切。日期块的位置和垂直居中不因此改。 */
export const SHARE_BRAND_LINE_PX = 17 * SHARE_PX_PER_DP;
export const SHARE_BRAND_TRACKING_PX = 0.15 * SHARE_BRAND_FONT_PX;
export const SHARE_BRAND_TOP_PX = SHARE_STUB_DATE_TOP_PX;
export const SHARE_BRAND_BLOCK_PX = SHARE_STUB_META_TOP_PX + SHARE_STUB_LINE_PX - SHARE_STUB_DATE_TOP_PX;
/** 最后一块内容（图片、正文、「全文见 App」或类型）到撕线至少留 64。同 draw_A 的 content_h = y + 64 + stub。 */
export const SHARE_BEFORE_STUB_PX = 64;

export interface ShareCanvasInput {
  titleLines: number;
  bodyLines: number;
  fullInApp: boolean;
  imageHeights: readonly number[];
  stubHeight?: number;
}

/** 画布高 = max(内容底 + 64 + 存根高 + 外圈 32, 1440)。存根贴票根底边，底下再留 32 外圈。 */
export function shareCanvasMetrics(input: ShareCanvasInput): { height: number; stubTop: number; contentBottom: number } {
  const titleLines = Math.max(1, input.titleLines);
  const stub = input.stubHeight ?? SHARE_STUB_HEIGHT_PX;
  let y = SHARE_TITLE_TOP_PX + titleLines * SHARE_TITLE_LINE_PX;
  y += SHARE_TYPE_GAP_PX + SHARE_TYPE_LINE_PX;
  if (input.bodyLines > 0) {
    y += SHARE_BODY_GAP_PX + input.bodyLines * SHARE_BODY_LINE_PX;
    if (input.fullInApp) y += SHARE_FULL_BLOCK_PX;
  }
  if (input.imageHeights.length > 0) {
    y += SHARE_IMAGE_GAP_BEFORE_PX;
    const stacked = input.imageHeights.reduce((sum, height) => sum + height, 0);
    y += stacked + Math.max(0, input.imageHeights.length - 1) * SHARE_IMAGE_GAP_PX;
  }
  const contentBottom = y;
  const height = Math.max(contentBottom + SHARE_BEFORE_STUB_PX + stub + SHARE_OUTER_PX, SHARE_CANVAS_MIN_HEIGHT_PX);
  return { height, stubTop: height - SHARE_OUTER_PX - stub, contentBottom };
}

/** accent 以 t 叠在 bg 上。波浪线用 0.45。 */
export function mixHex(base: string, tint: string, amount: number): string {
  const read = (hex: string) => {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };
  const from = read(base);
  const to = read(tint);
  const mixed = from.map((channel, index) => Math.round(channel * (1 - amount) + (to[index] ?? channel) * amount));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}
