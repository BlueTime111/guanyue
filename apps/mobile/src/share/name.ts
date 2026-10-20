import { zonedParts } from '@guanyue/shared';

/** 手机时区的分享图文件名。同一秒里名字相同，缓存要分开目录，不能按这个名字互删。 */
export function sharePngFileName(ms: number, timeZone: string): string {
  const parts = zonedParts(ms, timeZone);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `回首-分享-${parts.year}-${pad(parts.month)}-${pad(parts.day)}-${pad(parts.hour)}${pad(parts.minute)}${pad(parts.second)}.png`;
}
