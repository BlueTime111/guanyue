import { splitGraphemes } from './grapheme.ts';
import { trimTitleEdges } from './title.ts';

/** 分享页脚落款。没存过、或旧备份没有这个字段时用它。 */
export const DEFAULT_SHARE_SLOGAN = '拾忆';

/**
 * 显示宽度上限。汉字和 emoji 记 1，ASCII 字母和数字记 0.5。
 * 内部按半格计数，上限是 16 个半格。
 */
export const SHARE_SLOGAN_MAX_WIDTH = 8;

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

/** 制表符、单独的零宽字符、双向控制符。emoji 里的 ZWJ 跟字素簇留在一起，不拆。 */
function isInvisibleCode(code: number): boolean {
  if (code === 0x09 || code === 0x0b || code === 0x0c) return true;
  if (code === 0xfeff || code === 0x180e || code === 0x2060) return true;
  if (code >= 0x200b && code <= 0x200f) return true;
  if (code >= 0x202a && code <= 0x202e) return true;
  if (code >= 0x2061 && code <= 0x2069) return true;
  return false;
}

function isInvisibleGrapheme(grapheme: string): boolean {
  if (!grapheme) return false;
  for (const char of grapheme) {
    const code = char.codePointAt(0);
    if (code == null || !isInvisibleCode(code)) return false;
  }
  return true;
}

/**
 * 换行改成空格。去掉制表符、单独的零宽字符和双向控制符。
 * 不在这里去掉首尾空白，否则正在输入的空格会被吃掉。
 */
export function sanitizeSloganInput(raw: string): string {
  const singleLine = raw.replace(/\r\n|\n|\r/g, ' ');
  let out = '';
  for (const grapheme of splitGraphemes(singleLine)) {
    if (isInvisibleGrapheme(grapheme)) continue;
    out += grapheme;
  }
  return out;
}

function truncateSlogan(value: string, maxWidth: number = SHARE_SLOGAN_MAX_WIDTH): string {
  const limit = maxWidth * 2;
  let halves = 0;
  let out = '';
  for (const grapheme of splitGraphemes(value)) {
    const next = sloganGraphemeHalves(grapheme);
    if (halves + next > limit) break;
    halves += next;
    out += grapheme;
  }
  return out;
}

function graphemeDiff(previous: string, incoming: string): { removed: string[]; added: string[] } {
  const prev = splitGraphemes(previous);
  const next = splitGraphemes(incoming);
  let start = 0;
  while (start < prev.length && start < next.length && prev[start] === next[start]) start += 1;
  let endPrev = prev.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev -= 1;
    endNext -= 1;
  }
  return { removed: prev.slice(start, endPrev), added: next.slice(start, endNext) };
}

function isSingleGraphemeOverflow(previous: string, incoming: string): boolean {
  const { removed, added } = graphemeDiff(sanitizeSloganInput(previous), incoming);
  if (added.length !== 1) return false;
  return removed.length === 0 || removed.length === 1;
}

/**
 * 拼音还在组合：相对已提交的文本，新上来的是 1 到 8 个 ASCII 字母，
 * 并且已经超宽，或者正在替换已有的字。没超宽的逐字输入不算。
 * 一次粘进很长的一串字母（超过 8 个）按粘贴处理。
 */
export function sloganInputIsComposing(committed: string, incoming: string, maxWidth: number = SHARE_SLOGAN_MAX_WIDTH): boolean {
  const base = sanitizeSloganInput(committed);
  const cleaned = sanitizeSloganInput(incoming);
  const { removed, added } = graphemeDiff(base, cleaned);
  if (added.length === 0 || added.length > 8) return false;
  if (!added.every((grapheme) => /^[A-Za-z]$/.test(grapheme))) return false;
  if (sloganWidth(cleaned) > maxWidth) return true;
  return removed.length > 0;
}

export interface SloganDraftOptions {
  /**
   * 输入法还在组合时为 true。这时只做清洗，不截断、也不退回上一份。
   * 受控 value 一旦比原生缓冲短，搜狗和讯飞会丢掉正在输入的拼音。
   */
  composing?: boolean;
  /** 显示宽度上限。落款是 8，分类名称是 6。不传仍是 8。 */
  maxWidth?: number;
}

/**
 * 编辑框的下一份草稿。
 * 逐字输入（插入或替换一个字素）超出 8 时退回 previous，不从末尾截断。
 * 插在已满 8 字的中间不会吃掉最后一个字。
 * 一次粘进超长文本时仍从末尾截到 8。没传 previous 的旧调用走粘贴截断。
 */
export function nextSloganDraft(previous: string, incoming: string, options?: SloganDraftOptions): string {
  const maxWidth = options?.maxWidth ?? SHARE_SLOGAN_MAX_WIDTH;
  const cleaned = sanitizeSloganInput(incoming);
  if (options?.composing) return cleaned;
  if (sloganWidth(cleaned) <= maxWidth) return cleaned;
  if (isSingleGraphemeOverflow(previous, cleaned)) return previous;
  return truncateSlogan(cleaned, maxWidth);
}

/**
 * 没有上一份文本时按粘贴截断。保存和备份导入走这里。
 * 换行改成空格，超出 8 的字素整段丢掉，不拆开 emoji。
 */
export function clampSloganInput(raw: string, maxWidth: number = SHARE_SLOGAN_MAX_WIDTH): string {
  return truncateSlogan(sanitizeSloganInput(raw), maxWidth);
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
