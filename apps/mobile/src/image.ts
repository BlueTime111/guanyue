import { ASPECT_MAX, ASPECT_MIN, clampAspect, FALLBACK_IMAGE_HEIGHT, FALLBACK_IMAGE_WIDTH, type ImageSize } from '@guanyue/shared';

import { PAPER_MIN_ROWS } from '@/text/paperPitch';

export { ASPECT_MAX, ASPECT_MIN, clampAspect, FALLBACK_IMAGE_HEIGHT, FALLBACK_IMAGE_WIDTH };
export type { ImageSize };

export const IMAGE_MASTER_MAX_EDGE = 1920;
export const IMAGE_DISPLAY_RADIUS_DP = 12;
export const IMAGE_MAX_PER_RECORD = 3;
/** 详情和时间线竖排插图：从第 2 张起每张 marginTop 这么多。分享图不用这个数。 */
export const ENTRY_IMAGE_GAP = 8;
export const SHARE_CANVAS_WIDTH_PX = 1080;
export const SHARE_CANVAS_MIN_HEIGHT_PX = 1440;
/** 竖版票根正文宽，也是插图槽宽。高 = round(936 / 图框比例)，最高 2340。 */
export const SHARE_IMAGE_WIDTH_PX = 936;
export const SHARE_SLOT_MAX_HEIGHT_PX = 2340;
export const IMAGE_JPEG_QUALITY = 0.85;

export interface DraftImage {
  path: string;
  width: number;
  height: number;
}

/**
 * 详情、时间线、分享图共用的图框比例。
 * 宽高都是有效正数才用原图比例，否则整体按 16:9。
 */
export function entryImageAspect(width?: number | null, height?: number | null): number {
  return clampAspect(width ?? 0, height ?? 0);
}

/** 分享槽高。r ≥ 0.4 时 round(936 / r)，横图不设下限；更瘦则 2340。宽高缺一边或都未知时 round(936×9/16)=527。 */
export function shareSlotHeight(width?: number | null, height?: number | null): number {
  return Math.round(SHARE_IMAGE_WIDTH_PX / entryImageAspect(width, height));
}

/** r < 0.4 时图框限高，图片 contain，左右留边。宽高未知先按 16:9 铺满。 */
export function imageLetterboxed(width?: number | null, height?: number | null): boolean {
  if (width == null || height == null || !(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return false;
  return width / height < ASPECT_MIN;
}

/** 超长竖图在槽里的绘制宽。铺满时就是槽宽。 */
export function shareImageDrawWidth(width: number, height: number): number {
  if (!imageLetterboxed(width, height)) return SHARE_IMAGE_WIDTH_PX;
  return Math.round(shareSlotHeight(width, height) * (width / height));
}

/** 圆角加在图框上。框很扁时不超过框高的一半。 */
export function frameCornerRadius(specified: number, frameHeight: number): number {
  if (!(frameHeight > 0) || !Number.isFinite(frameHeight)) return 0;
  return Math.min(specified, frameHeight / 2);
}

/**
 * 只把最长边收到 1920，不改比例，也不放大。
 * 宽高按像素取整。
 */
export function planLongEdge(width: number, height: number, maxEdge = IMAGE_MASTER_MAX_EDGE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) {
    throw new Error('图片尺寸无效');
  }
  const nextWidth = Math.max(1, Math.round(width));
  const nextHeight = Math.max(1, Math.round(height));
  const longest = Math.max(nextWidth, nextHeight);
  if (longest <= maxEdge) return { width: nextWidth, height: nextHeight };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(nextWidth * scale)),
    height: Math.max(1, Math.round(nextHeight * scale)),
  };
}

export function draftFromSaved(paths: readonly string[], sizes?: readonly ImageSize[]): DraftImage[] {
  return paths.map((path, index) => ({
    path,
    width: sizes?.[index]?.width && sizes[index].width > 0 ? sizes[index].width : FALLBACK_IMAGE_WIDTH,
    height: sizes?.[index]?.height && sizes[index].height > 0 ? sizes[index].height : FALLBACK_IMAGE_HEIGHT,
  }));
}

/** 草稿里旧的纯路径，按已保存的尺寸补上；没有就 16:9。 */
export function coerceDraftImages(value: unknown, saved: readonly DraftImage[]): DraftImage[] {
  if (!Array.isArray(value)) return saved.slice();
  const known = new Map(saved.map((item) => [item.path, item]));
  const out: DraftImage[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      out.push(known.get(item) ?? { path: item, width: FALLBACK_IMAGE_WIDTH, height: FALLBACK_IMAGE_HEIGHT });
      continue;
    }
    if (!item || typeof item !== 'object' || typeof (item as { path?: unknown }).path !== 'string') continue;
    const path = (item as { path: string }).path;
    const width = (item as { width?: unknown }).width;
    const height = (item as { height?: unknown }).height;
    const fallback = known.get(path);
    out.push({
      path,
      width: typeof width === 'number' && width > 0 ? width : (fallback?.width ?? FALLBACK_IMAGE_WIDTH),
      height: typeof height === 'number' && height > 0 ? height : (fallback?.height ?? FALLBACK_IMAGE_HEIGHT),
    });
  }
  return out.slice(0, IMAGE_MAX_PER_RECORD);
}

/** 满 3 张仍可点，只变灰。读屏靠标签说「暂不可用」，不用 accessibilityState.disabled。 */
export function addImageButtonState(count: number): {
  pressable: true;
  greyed: boolean;
  accessibilityLabel: string;
} {
  if (count >= IMAGE_MAX_PER_RECORD) {
    return {
      pressable: true,
      greyed: true,
      accessibilityLabel: '添加图片，暂不可用，每条记录最多 3 张',
    };
  }
  return { pressable: true, greyed: false, accessibilityLabel: '添加图片' };
}

export const EDIT_IMAGE_COLUMNS = 3;
export const EDIT_IMAGE_GAP = 8;
export const EDIT_MOVE_HIT = 48;
export const EDIT_MOVE_PAD = 4;
/** 大于这个字号倍数才改成上下排。1.3 仍并排。 */
export const EDIT_MOVE_STACK_AFTER = 1.3;

export function draftImageActions(index: number, count: number): { earlier: boolean; later: boolean } {
  if (count < 2) return { earlier: false, later: false };
  return { earlier: index > 0, later: index < count - 1 };
}

/** 格子外层比正方形宽一个间距，左右各外扩 4，按钮行就落在这层里面。 */
export function editThumbFrame(cell: number): { width: number; marginHorizontal: number } {
  return { width: cell + EDIT_IMAGE_GAP, marginHorizontal: -EDIT_IMAGE_GAP / 2 };
}

/** 字号大于 1.3，或按钮行比两个 48 还窄，就改成上下排。 */
export function editMoveAxis(fontScale: number, cell: number): 'row' | 'column' {
  if (fontScale > EDIT_MOVE_STACK_AFTER || cell + EDIT_IMAGE_GAP < EDIT_MOVE_HIT * 2) return 'column';
  return 'row';
}

/** 并排时两个按钮平分外层，中间不留缝。只有一个，或上下排时，每个都占满整行。 */
export function editMoveSlotWidth(cell: number, buttonCount: 1 | 2, axis: 'row' | 'column' = 'row'): number {
  const row = cell + EDIT_IMAGE_GAP;
  if (axis === 'column' || buttonCount === 1) return row;
  return row / buttonCount;
}

export function editMoveButtonStyle(axis: 'row' | 'column'): {
  minWidth: number;
  minHeight: number;
  paddingHorizontal: number;
  overflow: 'hidden';
  alignItems: 'center';
  justifyContent: 'center';
  flexGrow?: 1;
  flexShrink?: 1;
  flexBasis?: 0;
  alignSelf?: 'stretch';
  width?: '100%';
} {
  const shared = {
    minWidth: EDIT_MOVE_HIT,
    minHeight: EDIT_MOVE_HIT,
    paddingHorizontal: EDIT_MOVE_PAD,
    overflow: 'hidden' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  if (axis === 'column') return { ...shared, alignSelf: 'stretch', width: '100%' };
  return { ...shared, flexGrow: 1, flexShrink: 1, flexBasis: 0 };
}

/** 编辑页图片区：一行最多三格，格子 1:1。格宽向下取整，和缩略图一致。高度按字号 1.0 的并排按钮行（48）算。 */
export function editImageBlockHeight(contentWidth: number, count: number): number {
  if (count <= 0 || !(contentWidth > 0)) return 0;
  const rows = Math.ceil(count / EDIT_IMAGE_COLUMNS);
  const cell = Math.floor((contentWidth - EDIT_IMAGE_GAP * (EDIT_IMAGE_COLUMNS - 1)) / EDIT_IMAGE_COLUMNS);
  const move = count >= 2 ? EDIT_MOVE_HIT : 0;
  return rows * (cell + move) + Math.max(0, rows - 1) * EDIT_IMAGE_GAP;
}

/** 记下这一刻的图片行。未满 3 张时添加格和缩略图同一行，不另加高度。两张及以上才有前移/后移。 */
export function recordImageRowHeight(contentWidth: number, count: number): number {
  if (!(contentWidth > 0) || count < 0) return 0;
  const cell = Math.floor((contentWidth - EDIT_IMAGE_GAP * (EDIT_IMAGE_COLUMNS - 1)) / EDIT_IMAGE_COLUMNS);
  if (!(cell > 0)) return 0;
  const move = count >= 2 ? EDIT_MOVE_HIT : 0;
  return cell + move;
}

/**
 * 字号 1.0、键盘收起、正文为空时记录页内容高（不含状态栏）。
 * 纸最少 3 行。图片行含添加格。满 3 张没有添加格，但有前移/后移。
 */
export function recordFormContentHeight(screenWidth: number, imageCount: number): number {
  const imageWidth = screenWidth - 16 * 2 - 18 * 2 - 2;
  const appBar = 52;
  const cardTop = 8;
  const time = 16 + 54 + 2 + 20 + 4 + 17 + 14;
  const perforation = 16;
  const typeRow = 14 + 24;
  const paperLabel = 12 + 12 + 2;
  const paper = 30 * PAPER_MIN_ROWS;
  const paperFoot = 22 + 18;
  const imageGap = 20;
  const images = recordImageRowHeight(imageWidth, imageCount);
  const imagePad = 16;
  const save = 16 + 52;
  return appBar + cardTop + time + perforation + typeRow + paperLabel + paper + paperFoot + imageGap + images + imagePad + save;
}

export function moveDraftImage<T>(list: readonly T[], index: number, direction: -1 | 1): T[] {
  const next = index + direction;
  if (index < 0 || next < 0 || index >= list.length || next >= list.length) return list.slice();
  const copy = list.slice();
  const item = copy[index];
  if (item === undefined) return list.slice();
  copy.splice(index, 1);
  copy.splice(next, 0, item);
  return copy;
}

export function removeDraftImage<T>(list: readonly T[], index: number): T[] {
  if (index < 0 || index >= list.length) return list.slice();
  return list.filter((_, item) => item !== index);
}

export const IMAGE_MISSING_LABEL = '图片无法显示';

export function imagePickFailureMessage(kind: 'read' | 'write'): string {
  return kind === 'write' ? '图片没能保存，请再试一次' : '无法读取这个文件，请重新选择';
}

/** 同一批里只要有一张没写进草稿，就报写失败；否则报读失败。 */
export function preferImagePickFailure(current: 'read' | 'write' | null, next: 'read' | 'write'): 'read' | 'write' {
  return current === 'write' || next === 'write' ? 'write' : 'read';
}

/** 无文字也无图的分享长图，正文区用弱化的「记录了一次」。有图或有正文则不显示这句。 */
export function shareEmptyBodyLabel(note: string, imageCount: number): string | null {
  if (note.trim() || imageCount > 0) return null;
  return '记录了一次';
}

/** 选择器若多返回了，只留选择顺序里的前几张。 */
export function takeIncomingImages<T>(current: number, incoming: readonly T[]): { kept: T[]; overflow: boolean } {
  const room = Math.max(0, IMAGE_MAX_PER_RECORD - current);
  return { kept: incoming.slice(0, room), overflow: incoming.length > room };
}

export function sameImageList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((path, index) => path === right[index]);
}

/** 保存后不再引用的相对路径，用来删私有文件。 */
export function removedImagePaths(before: readonly string[], after: readonly string[]): string[] {
  const keep = new Set(after);
  return before.filter((path) => !keep.has(path));
}
