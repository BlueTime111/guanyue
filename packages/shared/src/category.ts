import { splitGraphemes } from './grapheme.ts';
import { clampSloganInput, nextSloganDraft, sanitizeSloganInput, sloganInputIsComposing, sloganWidth, type SloganDraftOptions } from './slogan.ts';
import { trimTitleEdges } from './title.ts';
import { WORK_TYPES, WORK_TYPE_LABEL, type WorkType } from './types.ts';

/** 自定义分类名称的显示宽度上限。规则同落款，上限是 6。 */
export const CATEGORY_NAME_MAX_WIDTH = 6;

/** 自定义分类最多 12 个。恢复备份可以超过，只是不能再新建。 */
export const CATEGORY_MAX_CUSTOM = 12;

export const CATEGORY_COLOR_IDS = ['brick', 'ginger', 'olive', 'teal', 'lake', 'indigo', 'rouge', 'slate'] as const;
export type CategoryColorId = (typeof CATEGORY_COLOR_IDS)[number];

export const BUILTIN_COLOR_IDS = ['manga', 'movie', 'series', 'game'] as const;
export type BuiltinColorId = (typeof BUILTIN_COLOR_IDS)[number];

export type CategoryColor = CategoryColorId | BuiltinColorId;

export const CATEGORY_COLOR_LABEL: Record<CategoryColorId, string> = {
  brick: '砖红',
  ginger: '姜黄',
  olive: '橄榄',
  teal: '青碧',
  lake: '湖蓝',
  indigo: '靛蓝',
  rouge: '胭脂',
  slate: '墨灰',
};

/** 浅色字、浅色底、深色字、深色底（深色底是字色 16%）。 */
export const CATEGORY_COLOR_HEX: Record<CategoryColorId, { lightFg: string; lightBg: string; darkFg: string; darkBg: string }> = {
  brick: { lightFg: '#844647', lightBg: '#FBE7E7', darkFg: '#F1B1B0', darkBg: 'rgba(241,177,176,0.16)' },
  ginger: { lightFg: '#6D5817', lightBg: '#F2EDDD', darkFg: '#D7C38C', darkBg: 'rgba(215,195,140,0.16)' },
  olive: { lightFg: '#596022', lightBg: '#ECEFDE', darkFg: '#C2CA92', darkBg: 'rgba(194,202,146,0.16)' },
  teal: { lightFg: '#006A61', lightBg: '#DDF2EF', darkFg: '#8BD4CA', darkBg: 'rgba(139,212,202,0.16)' },
  lake: { lightFg: '#006775', lightBg: '#DDF1F5', darkFg: '#89D2DF', darkBg: 'rgba(137,210,223,0.16)' },
  indigo: { lightFg: '#43598B', lightBg: '#E6EDFC', darkFg: '#ACC4F6', darkBg: 'rgba(172,196,246,0.16)' },
  rouge: { lightFg: '#7E4661', lightBg: '#F9E7EF', darkFg: '#EBB1CB', darkBg: 'rgba(235,177,203,0.16)' },
  slate: { lightFg: '#5F5A54', lightBg: '#EFECE9', darkFg: '#C8C3BD', darkBg: 'rgba(200,195,189,0.16)' },
};

export const CUSTOM_CATEGORY_ICONS = [
  { id: 'bookmark', label: '书签' },
  { id: 'library', label: '书架' },
  { id: 'notes', label: '音乐' },
  { id: 'mic', label: '播客' },
  { id: 'ticket', label: '演出' },
  { id: 'palette', label: '展览' },
  { id: 'camera', label: '摄影' },
  { id: 'dice', label: '桌游' },
  { id: 'football', label: '运动' },
  { id: 'restaurant', label: '美食' },
  { id: 'airplane', label: '旅行' },
  { id: 'leaf', label: '户外' },
] as const;

export type CustomCategoryIconId = (typeof CUSTOM_CATEGORY_ICONS)[number]['id'];

export const DEFAULT_CATEGORY_ICON: CustomCategoryIconId = 'bookmark';
export const DEFAULT_CATEGORY_COLOR: CategoryColorId = 'brick';

/** 库里已经没有这个分类时，界面上不露出原始 id。 */
export const UNKNOWN_CATEGORY_LABEL = '未知分类';

const BUILTIN_ICON: Record<WorkType, string> = {
  MANGA: 'manga',
  MOVIE: 'film',
  SERIES: 'tv',
  GAME: 'gamepad',
};

const BUILTIN_COLOR: Record<WorkType, BuiltinColorId> = {
  MANGA: 'manga',
  MOVIE: 'movie',
  SERIES: 'series',
  GAME: 'game',
};

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  builtin: boolean;
  hidden: boolean;
  createdAt: number;
}

export function builtinCategories(): Category[] {
  return WORK_TYPES.map((id, index) => ({
    id,
    name: WORK_TYPE_LABEL[id],
    color: BUILTIN_COLOR[id],
    icon: BUILTIN_ICON[id],
    builtin: true,
    hidden: false,
    createdAt: index,
  }));
}

export function isBuiltinCategoryId(id: string): id is WorkType {
  return (WORK_TYPES as readonly string[]).includes(id);
}

export function isCategoryColorId(value: string): value is CategoryColorId {
  return (CATEGORY_COLOR_IDS as readonly string[]).includes(value);
}

export function isCustomCategoryIcon(value: string): value is CustomCategoryIconId {
  return CUSTOM_CATEGORY_ICONS.some((icon) => icon.id === value);
}

export function customIconLabel(id: string): string {
  return CUSTOM_CATEGORY_ICONS.find((icon) => icon.id === id)?.label ?? '书签';
}

/** 编辑框。逐字超宽退回，粘贴截断，组合中不截。上限 6。 */
export function nextCategoryNameDraft(previous: string, incoming: string, options?: Pick<SloganDraftOptions, 'composing'>): string {
  return nextSloganDraft(previous, incoming, { ...options, maxWidth: CATEGORY_NAME_MAX_WIDTH });
}

export function categoryNameIsComposing(committed: string, incoming: string): boolean {
  return sloganInputIsComposing(committed, incoming, CATEGORY_NAME_MAX_WIDTH);
}

/** 保存用。去掉首尾空白。空字符串表示没填。 */
export function saveCategoryName(raw: string): string {
  return trimTitleEdges(clampSloganInput(raw, CATEGORY_NAME_MAX_WIDTH));
}

/** 比较用。先 NFKC（全角字母数字转半角），再去首尾空白，再忽略大小写。 */
export function categoryNameKey(name: string): string {
  return trimTitleEdges(name.normalize('NFKC')).toLowerCase();
}

/** 重名时返回已有分类的原名。编辑时排除自己。只改大小写、或只改全角半角，不算另一个名字。 */
export function duplicateCategoryName(categories: readonly Category[], name: string, exceptId?: string): string | null {
  const key = categoryNameKey(name);
  if (!key) return null;
  const found = categories.find((category) => category.id !== exceptId && categoryNameKey(category.name) === key);
  return found ? found.name : null;
}

/** 内置固定在前，自定义按创建时间从早到晚。 */
export function sortCategories(categories: readonly Category[]): Category[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const builtins = WORK_TYPES.map((id) => byId.get(id)).filter((category): category is Category => category != null);
  const custom = categories
    .filter((category) => !category.builtin)
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [...builtins, ...custom];
}

/** 筛选条、时间线面板、新建作品下拉：跳过已隐藏。 */
export function selectableCategories(categories: readonly Category[]): Category[] {
  return sortCategories(categories).filter((category) => !category.hidden);
}

/** 「全部挪到…」：不列自己，也不列已隐藏。 */
export function moveTargetCategories(categories: readonly Category[], fromId: string): Category[] {
  return selectableCategories(categories).filter((category) => category.id !== fromId);
}

export function customCategoryCount(categories: readonly Category[]): number {
  return categories.filter((category) => !category.builtin).length;
}

export function canCreateCategory(categories: readonly Category[]): boolean {
  return customCategoryCount(categories) < CATEGORY_MAX_CUSTOM;
}

/** 新建时选第一个还没被自定义分类用过的颜色。都用过了就用砖红。 */
export function defaultCategoryColor(categories: readonly Category[]): CategoryColorId {
  const used = new Set(categories.filter((category) => !category.builtin).map((category) => category.color));
  return CATEGORY_COLOR_IDS.find((id) => !used.has(id)) ?? DEFAULT_CATEGORY_COLOR;
}

/** 关掉开关会让可选分类变成 0 时，不允许隐藏。打开隐藏的分类始终可以。 */
export function canHideCategory(categories: readonly Category[], id: string): boolean {
  const category = categories.find((item) => item.id === id);
  if (!category?.builtin || category.hidden) return false;
  return categories.some((item) => item.id !== id && !item.hidden);
}

/** 删掉之后还要留下至少一个可选分类。内置不能删。 */
export function canDeleteCategory(categories: readonly Category[], id: string): boolean {
  const category = categories.find((item) => item.id === id);
  if (!category || category.builtin) return false;
  return categories.some((item) => item.id !== id && !item.hidden);
}

/**
 * 时间线存根。显示宽度 ≤ 3 一行；更长按字素对半折两行，第一行放 ⌈n/2⌉ 个。
 */
export function categoryStubLines(name: string): [string] | [string, string] {
  if (sloganWidth(name) <= 3) return [name];
  const graphemes = splitGraphemes(name);
  const head = Math.ceil(graphemes.length / 2);
  return [graphemes.slice(0, head).join(''), graphemes.slice(head).join('')];
}

export function categoryFilterItems(categories: readonly Category[]): { id: string; label: string }[] {
  return [{ id: 'ALL', label: '全部' }, ...selectableCategories(categories).map((category) => ({ id: category.id, label: category.name }))];
}

/**
 * 草稿或当前选择。仍停在作品原来的隐藏分类时可以保留。
 * 改去别的分类之后，以及新建草稿里已经隐藏或删掉的分类，都不能再留着。
 */
export function restoreWorkType(categories: readonly Category[], candidate: string | null, savedId: string | null): string | null {
  const usable = (id: string | null, allowHidden: boolean) => {
    if (id == null) return null;
    const category = categories.find((item) => item.id === id);
    if (!category || (category.hidden && !allowHidden)) return null;
    return id;
  };
  return usable(candidate, candidate != null && candidate === savedId) ?? usable(savedId, true);
}

/** 编辑已隐藏分类里的作品时，下拉仍带上当前分类。改走之后不要再传这个 id。 */
export function workTypeChoices(categories: readonly Category[], currentId?: string | null): Category[] {
  const visible = selectableCategories(categories);
  if (!currentId || visible.some((category) => category.id === currentId)) return visible;
  const current = categories.find((category) => category.id === currentId);
  return current ? [...visible, current] : visible;
}

const CATEGORY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export type CategoryBackupIssue = 'incomplete' | 'bad-schema' | 'duplicate' | 'too-long' | 'bad-title';

/** 校验 schema 3 的分类列表。内置四个必须在，名字颜色图标不能改。 */
export function parseBackupCategoryList(value: unknown): { ok: true; categories: Category[] } | { ok: false; code: CategoryBackupIssue } {
  if (!Array.isArray(value)) return { ok: false, code: 'incomplete' };
  const categories: Category[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'object' || item == null || Array.isArray(item)) return { ok: false, code: 'incomplete' };
    const row = item as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.color !== 'string' || typeof row.icon !== 'string') {
      return { ok: false, code: 'incomplete' };
    }
    if (typeof row.builtin !== 'boolean' || typeof row.hidden !== 'boolean' || !isNonNegativeInt(row.createdAt)) {
      return { ok: false, code: 'incomplete' };
    }
    if (row.id === 'ALL' || !CATEGORY_ID_PATTERN.test(row.id) || ids.has(row.id)) {
      return { ok: false, code: ids.has(row.id) ? 'duplicate' : 'bad-schema' };
    }
    if (/[\r\n]/.test(row.name)) return { ok: false, code: 'bad-title' };
    const name = saveCategoryName(row.name);
    if (!name) return { ok: false, code: 'bad-title' };
    if (sloganWidth(sanitizeSloganInput(row.name)) > CATEGORY_NAME_MAX_WIDTH || name !== trimTitleEdges(sanitizeSloganInput(row.name))) {
      return { ok: false, code: 'too-long' };
    }
    const key = categoryNameKey(name);
    if (names.has(key)) return { ok: false, code: 'duplicate' };
    if (row.builtin) {
      if (!isBuiltinCategoryId(row.id)) return { ok: false, code: 'bad-schema' };
      if (name !== WORK_TYPE_LABEL[row.id] || row.color !== BUILTIN_COLOR[row.id] || row.icon !== BUILTIN_ICON[row.id]) {
        return { ok: false, code: 'bad-schema' };
      }
    } else {
      if (isBuiltinCategoryId(row.id) || row.hidden) return { ok: false, code: 'bad-schema' };
      if (!isCategoryColorId(row.color) || !isCustomCategoryIcon(row.icon)) return { ok: false, code: 'bad-schema' };
    }
    ids.add(row.id);
    names.add(key);
    categories.push({
      id: row.id,
      name,
      color: row.color,
      icon: row.icon,
      builtin: row.builtin,
      hidden: row.hidden,
      createdAt: row.createdAt,
    });
  }
  for (const id of WORK_TYPES) {
    if (!ids.has(id)) return { ok: false, code: 'incomplete' };
  }
  if (!categories.some((category) => !category.hidden)) return { ok: false, code: 'bad-schema' };
  return { ok: true, categories };
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
