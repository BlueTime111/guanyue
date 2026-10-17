/**
 * 安卓按 URI 缓存图片。`cache: 'reload'` 只在 iOS 上生效。
 * 同一路径被盖住时（恢复备份会写回原来的文件名），必须换查询串。
 */
export function withImageRevision(uri: string, revision?: number | string | null): string {
  if (revision == null || revision === '') return uri;
  const hash = uri.indexOf('#');
  const base = hash >= 0 ? uri.slice(0, hash) : uri;
  const suffix = hash >= 0 ? uri.slice(hash) : '';
  const join = base.includes('?') ? '&' : '?';
  return `${base}${join}v=${revision}${suffix}`;
}

/**
 * generation 在文件被覆盖后 +1，和记录的 updatedAt 一起组成修订号。
 * 时间戳没变、路径也没变时，仍然能和上一张区分开。
 */
/** 开发版把交给图片组件的地址打到日志，用来核对 ?v=。正式包不会留下这行。 */
export function logDisplayedImage(uri: string): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.log(`GuanyueImage ${uri}`);
}

export function imageContentRevision(generation: number | null | undefined, updatedAt?: number | null): string {
  const gen = typeof generation === 'number' && Number.isFinite(generation) && generation > 0 ? Math.floor(generation) : 0;
  const at = typeof updatedAt === 'number' && Number.isFinite(updatedAt) ? Math.floor(updatedAt) : 0;
  return `${gen}-${at}`;
}
