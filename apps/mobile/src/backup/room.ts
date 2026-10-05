/**
 * 恢复前看剩余空间够不够放下自动备份里的图片和解出来的图片。
 * 读数不是非负整数时不拦截，交给后面的写入失败。
 */
export function restoreHasRoom(freeBytes: number, neededBytes: number): boolean {
  if (!Number.isSafeInteger(neededBytes) || neededBytes <= 0) return true;
  if (!Number.isSafeInteger(freeBytes) || freeBytes < 0) return true;
  return freeBytes >= neededBytes;
}
