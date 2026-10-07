import type { Action } from 'expo-image-manipulator';

import { IMAGE_MASTER_MAX_EDGE } from '@/image';

/**
 * 解码器（iOS ImageIO、安卓 Glide）加载时已经按 EXIF 转正。
 * 这里不再追加旋转或翻转，两边都一样。
 */
export function orientationActions(): Action[] {
  return [];
}

export type SingleSideResize = { resize: { width: number } } | { resize: { height: number } };

/**
 * 按已经解码的宽高，只缩最长边，不放大。
 * 横图只传 width，竖图只传 height，另一边由解码器按比例计算，避免拉变形。
 */
export function singleSideResize(width: number, height: number, maxEdge = IMAGE_MASTER_MAX_EDGE): SingleSideResize | null {
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return null;
  const nextWidth = Math.round(width);
  const nextHeight = Math.round(height);
  if (Math.max(nextWidth, nextHeight) <= maxEdge) return null;
  if (nextWidth >= nextHeight) return { resize: { width: maxEdge } };
  return { resize: { height: maxEdge } };
}

/** 单边缩放后的像素。比例与解码后的宽高相同，最长边不超过上限。 */
export function sizeAfterSingleSideResize(width: number, height: number, maxEdge = IMAGE_MASTER_MAX_EDGE): { width: number; height: number } {
  const nextWidth = Math.max(1, Math.round(width));
  const nextHeight = Math.max(1, Math.round(height));
  const action = singleSideResize(nextWidth, nextHeight, maxEdge);
  if (!action) return { width: nextWidth, height: nextHeight };
  if ('width' in action.resize) {
    const edge = action.resize.width;
    return { width: edge, height: Math.max(1, Math.round((nextHeight * edge) / nextWidth)) };
  }
  const edge = action.resize.height;
  return { width: Math.max(1, Math.round((nextWidth * edge) / nextHeight)), height: edge };
}
