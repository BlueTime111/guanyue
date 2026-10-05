import { zonedParts } from '@guanyue/shared';

/** 手机时区的分享图文件名。同一秒里先删掉旧的再写。 */
export function sharePngFileName(ms: number, timeZone: string): string {
  const parts = zonedParts(ms, timeZone);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `观阅-分享-${parts.year}-${pad(parts.month)}-${pad(parts.day)}-${pad(parts.hour)}${pad(parts.minute)}${pad(parts.second)}.png`;
}
