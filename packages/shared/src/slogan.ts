import { splitGraphemes } from './grapheme.ts';
import { trimTitleEdges } from './title.ts';

/** 分享页脚落款。没存过、或旧备份没有这个字段时用它。 */
export const DEFAULT_SHARE_SLOGAN = '拾忆';

/**
 * 显示宽度上限。汉字和 emoji 记 1，ASCII 字母和数字记 0.5。
 * 内部按半格计数，上限是 16 个半格。
 */
export const SHARE_SLOGAN_MAX_WIDTH = 8;

const SHARE_SLOGAN_MAX_HALVES = SHARE_SLOGAN_MAX_WIDTH * 2;

/** 一个字素簇的半格数。字母数字是 1，其余（含汉字、空格、emoji、ZWJ 序列）是 2。 */
export function sloganGraphemeHalves(grapheme: string): number {
  return /^[A-Za-z0-9]$/.test(grapheme) ? 1 : 2;
}

/** 显示宽度。emoji 按完整字素簇计 1，不会把 ZWJ 序列拆开。 */
export function sloganWidth(value: string): number {
  let halves = 0;
  for (const grapheme of splitGraphemes(value)) halves += sloganGraphemeHalves(grapheme);
  return halves / 2;
}

/**
 * 输入过程用。换行改成空格，超出 8 的字素整段丢掉，不拆开 emoji。
 * 不在这里去掉首尾空白，否则正在输入的空格会被吃掉。
 */
export function clampSloganInput(raw: string): string {
  const singleLine = raw.replace(/\r\n|\n|\r/g, ' ');
  let halves = 0;
  let out = '';
  for (const grapheme of splitGraphemes(singleLine)) {
    const next = sloganGraphemeHalves(grapheme);
    if (halves + next > SHARE_SLOGAN_MAX_HALVES) break;
    halves += next;
    out += grapheme;
  }
  return out;
}

/** 保存时去掉首尾空白（含全角空格）。空字符串表示页脚只留「回首」。 */
export function saveSlogan(raw: string): string {
  return trimTitleEdges(clampSloganInput(raw));
}

/** 备份里的落款。缺字段或类型不对时返回 undefined，导入端用默认「拾忆」，不因此拒绝整份备份。 */
export function shareSloganFromBackup(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return saveSlogan(value);
}
