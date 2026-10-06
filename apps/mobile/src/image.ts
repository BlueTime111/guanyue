/** SHARE.md 规定的常量。记录内展示和分享长图共用同一份主图。 */
export const IMAGE_ASPECT = 16 / 9;
export const IMAGE_MASTER_MAX_EDGE = 1920;
export const IMAGE_DISPLAY_RADIUS_DP = 12;
export const IMAGE_MAX_PER_RECORD = 3;
export const SHARE_CANVAS_WIDTH_PX = 1080;
export const SHARE_CANVAS_MIN_HEIGHT_PX = 1440;
/** 竖版票根正文宽，也是插图槽宽。16:9 → 936×526。 */
export const SHARE_IMAGE_WIDTH_PX = 936;
export const SHARE_IMAGE_HEIGHT_PX = 526;
export const IMAGE_JPEG_QUALITY = 0.85;

export interface CropPlan {
  originX: number;
  originY: number;
  width: number;
  height: number;
  outputWidth: number;
  outputHeight: number;
}

/**
 * 16:9 居中裁切，再把最长边收到 1920 以内。原图更小则不放大。
 * 宽高按像素取整，裁切框不超出原图。
 */
export function planCenterCrop(srcWidth: number, srcHeight: number): CropPlan {
  if (!(srcWidth > 0) || !(srcHeight > 0) || !Number.isFinite(srcWidth) || !Number.isFinite(srcHeight)) {
    throw new Error('图片尺寸无效');
  }
  const width = Math.floor(srcWidth);
  const height = Math.floor(srcHeight);
  const target = IMAGE_ASPECT;
  let cropW: number;
  let cropH: number;
  let originX: number;
  let originY: number;
  if (width / height > target) {
    cropH = height;
    cropW = Math.min(width, Math.round(height * target));
    originX = Math.floor((width - cropW) / 2);
    originY = 0;
  } else {
    cropW = width;
    cropH = Math.min(height, Math.round(width / target));
    originX = 0;
    originY = Math.floor((height - cropH) / 2);
  }
  const longest = Math.max(cropW, cropH);
  if (longest <= IMAGE_MASTER_MAX_EDGE) {
    return { originX, originY, width: cropW, height: cropH, outputWidth: cropW, outputHeight: cropH };
  }
  const outputWidth = cropW >= cropH ? IMAGE_MASTER_MAX_EDGE : Math.max(1, Math.round(IMAGE_MASTER_MAX_EDGE * target));
  const outputHeight = cropW >= cropH ? Math.max(1, Math.round(IMAGE_MASTER_MAX_EDGE / target)) : IMAGE_MASTER_MAX_EDGE;
  return { originX, originY, width: cropW, height: cropH, outputWidth, outputHeight };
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

export function draftImageActions(index: number, count: number): { up: boolean; down: boolean } {
  if (count < 2) return { up: false, down: false };
  return { up: index > 0, down: index < count - 1 };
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
