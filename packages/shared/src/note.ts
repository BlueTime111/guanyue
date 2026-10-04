import { countGraphemes } from './grapheme.ts';

/**
 * 去掉首尾空格和首尾空行，保留中间换行。
 * 只剩空白时视为没有写文字。
 */
export function normalizeNote(input: string): string {
  return input.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

/** 输入框右侧计数：按处理前的原文计字素簇。 */
export function noteLiveCount(input: string): number {
  return countGraphemes(input);
}

/**
 * 是否超限按去掉首尾空白之后判断。
 * 实时计数仍用 {@link noteLiveCount}。
 */
export function noteExceedsLimit(input: string): boolean {
  return countGraphemes(normalizeNote(input)) > 1000;
}

/** 编辑保存：原正文和输入两边都去掉首尾空白后再逐字比较。大小写或中间空白不同算改了。 */
export function isNoteUnchanged(original: string, input: string): boolean {
  return normalizeNote(original) === normalizeNote(input);
}

export function validateNote(input: string): { ok: true; note: string } | { ok: false; message: string } {
  if (noteExceedsLimit(input)) return { ok: false, message: '最多 1000 个字，请删减后再保存' };
  return { ok: true, note: normalizeNote(input) };
}
