import { countGraphemes } from './grapheme.ts';
import type { WorkType } from './types.ts';

/**
 * 同名判定，沿用 WatchLog `isSameTitle`：
 * 去掉首尾空白（含 U+3000），只把 ASCII 大写折成小写。
 * 中间空格、全角半角、繁简都视为不同。
 */
export function isSameTitle(a: string, b: string): boolean {
  return foldTitle(a) === foldTitle(b);
}

function foldTitle(value: string): string {
  const trimmed = value.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
  let folded = '';
  for (const char of trimmed) {
    const code = char.charCodeAt(0);
    folded += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : char;
  }
  return folded;
}

/** 只去掉首尾空白（含 U+3000），不动中间的换行和空格。 */
export function trimTitleEdges(value: string): string {
  return value.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
}

/** 粘贴进来的换行先换成一个空格，再去掉首尾空白。 */
export function normalizeTitle(input: string): string {
  const singleLine = input.replace(/\r\n|\n|\r/g, ' ');
  return trimTitleEdges(singleLine);
}

export function titleGraphemeCount(input: string): number {
  return countGraphemes(normalizeTitle(input));
}

/**
 * 编辑保存：原名只去首尾空白，输入再按保存规则把换行转成空格，然后逐字比较，且类型未变。
 * 只改大小写或中间空白算改了。首尾空白相同则不写，库里的原名保持原样。
 */
export function isWorkUnchanged(originalTitle: string, originalType: WorkType, nextTitle: string, nextType: WorkType): boolean {
  return normalizeTitle(nextTitle) === trimTitleEdges(originalTitle) && nextType === originalType;
}

/** 保存前的名称校验。通过时返回整理后的名称。 */
export function validateTitle(input: string): { ok: true; title: string } | { ok: false; message: string } {
  const title = normalizeTitle(input);
  if (title.length === 0) return { ok: false, message: '请填写作品名称' };
  if (countGraphemes(title) > 100) return { ok: false, message: '名称最多 100 个字' };
  return { ok: true, title };
}
