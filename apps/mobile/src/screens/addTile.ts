/** 添加格里的图标。不跟系统字号变。 */
export const ADD_TILE_ICON = 24;
/** 格子里只写这两个字。读屏仍是「添加图片」。 */
export const ADD_TILE_LABEL = '添加';
export const ADD_TILE_FONT = 13;
export const ADD_TILE_LINE = 18;
export const ADD_TILE_GAP = 4;
/** 文字最多放大到这里。再大就不画字，只留图标。 */
export const ADD_TILE_FONT_CAP = 1.3;

/**
 * 字号 1 显示图标和「添加」。
 * 系统字号超过文字上限，或按未封顶的字号量下来装不进固定格子，就只留图标。
 */
export function addTileShowsLabel(fontScale: number, tile: number): boolean {
  const scale = fontScale > 0 && Number.isFinite(fontScale) ? fontScale : 1;
  if (scale > ADD_TILE_FONT_CAP) return false;
  if (!(tile > 0)) return true;
  const inner = tile - 16;
  const labelWidth = ADD_TILE_FONT * scale * ADD_TILE_LABEL.length;
  const blockHeight = ADD_TILE_ICON + ADD_TILE_GAP + ADD_TILE_LINE * scale;
  return labelWidth <= inner && blockHeight <= inner;
}
