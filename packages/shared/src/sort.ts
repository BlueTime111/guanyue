import { pinyin } from 'pinyin-pro';

/**
 * 名称排序键在排序时现算，不写入数据库。
 * 拼音库锁定 pinyin-pro 3.29.4，多音字用它的默认读音。
 */

export type SortOrigin = 'digit' | 'latin' | 'han' | 'other';

export interface SortUnit {
  /** 0 数字，1 字母，2 其他。数字在字母前，其他在字母后。 */
  rank: 0 | 1 | 2;
  value: number;
  origin: SortOrigin;
}

const NAME_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** 「0–9」用 en dash，与 PRD 文案一致。 */
export const NAME_GROUP_DIGITS = '0–9';
export const NAME_GROUP_OTHER = '#';

export const NAME_GROUPS = [NAME_GROUP_DIGITS, ...NAME_LETTERS, NAME_GROUP_OTHER] as const;

export type NameGroup = (typeof NAME_GROUPS)[number];

const syllableCache = new Map<string, string>();

function hanSyllable(char: string): string {
  const cached = syllableCache.get(char);
  if (cached !== undefined) return cached;
  const raw = pinyin(char, { toneType: 'none', type: 'array', nonZh: 'removed', v: true });
  const syllable = (Array.isArray(raw) ? raw.join('') : String(raw)).toLowerCase().replace(/[^a-z]/g, '');
  syllableCache.set(char, syllable);
  return syllable;
}

function halfwidth(char: string): string {
  const code = char.codePointAt(0);
  if (code === undefined) return char;
  if (code >= 0xff10 && code <= 0xff19) return String.fromCharCode(code - 0xff10 + 0x30);
  if (code >= 0xff21 && code <= 0xff3a) return String.fromCharCode(code - 0xff21 + 0x41);
  if (code >= 0xff41 && code <= 0xff5a) return String.fromCharCode(code - 0xff41 + 0x61);
  return char;
}

function isHan(char: string): boolean {
  return /\p{Script=Han}/u.test(char);
}

/** 排序键。空格（含全角空格）不进入键。 */
export function nameSortUnits(title: string): SortUnit[] {
  const units: SortUnit[] = [];
  for (const raw of Array.from(title)) {
    if (/^\s$/u.test(raw)) continue;
    const char = halfwidth(raw);
    if (/^[0-9]$/.test(char)) {
      units.push({ rank: 0, value: char.charCodeAt(0), origin: 'digit' });
      continue;
    }
    if (/^[A-Za-z]$/.test(char)) {
      units.push({ rank: 1, value: char.toLowerCase().charCodeAt(0), origin: 'latin' });
      continue;
    }
    if (isHan(char)) {
      const syllable = hanSyllable(char);
      if (syllable.length > 0) {
        for (const letter of syllable) {
          units.push({ rank: 1, value: letter.charCodeAt(0), origin: 'han' });
        }
        continue;
      }
    }
    const code = char.codePointAt(0) ?? 0;
    units.push({ rank: 2, value: code, origin: 'other' });
  }
  return units;
}

const ORIGIN_RANK: Record<SortOrigin, number> = {
  latin: 0,
  han: 1,
  digit: 2,
  other: 3,
};

export function compareSortUnits(a: readonly SortUnit[], b: readonly SortUnit[]): number {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (!left || !right) break;
    if (left.rank !== right.rank) return left.rank - right.rank;
    if (left.value !== right.value) return left.value - right.value;
  }
  if (a.length !== b.length) return a.length - b.length;
  for (let index = 0; index < a.length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (!left || !right) break;
    const origin = ORIGIN_RANK[left.origin] - ORIGIN_RANK[right.origin];
    if (origin !== 0) return origin;
  }
  return 0;
}

export interface NameSortable {
  title: string;
  createdAt: number;
  id: string;
}

/** 名称升序。键相同则添加时间早的在前，再按 id 升序。 */
export function compareByName(a: NameSortable, b: NameSortable): number {
  const byKey = compareSortUnits(nameSortUnits(a.title), nameSortUnits(b.title));
  if (byKey !== 0) return byKey;
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

export function nameGroup(title: string): NameGroup {
  const first = nameSortUnits(title)[0];
  if (!first || first.rank === 2) return NAME_GROUP_OTHER;
  if (first.rank === 0) return NAME_GROUP_DIGITS;
  const letter = String.fromCharCode(first.value).toUpperCase();
  if (/^[A-Z]$/.test(letter)) return letter as NameGroup;
  return NAME_GROUP_OTHER;
}

export function groupByName<T>(items: readonly T[], titleOf: (item: T) => string): { name: NameGroup; items: T[] }[] {
  const buckets = new Map<NameGroup, T[]>();
  for (const item of items) {
    const group = nameGroup(titleOf(item));
    const list = buckets.get(group);
    if (list) list.push(item);
    else buckets.set(group, [item]);
  }
  return NAME_GROUPS.filter((name) => buckets.has(name)).map((name) => ({
    name,
    items: buckets.get(name) ?? [],
  }));
}
