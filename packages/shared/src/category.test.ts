import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseBackup } from './backup.ts';
import {
  CATEGORY_COLOR_HEX,
  CATEGORY_COLOR_IDS,
  builtinCategories,
  canCreateCategory,
  canDeleteCategory,
  canHideCategory,
  categoryFilterItems,
  categoryNameKey,
  categoryStubLines,
  defaultCategoryColor,
  duplicateCategoryName,
  moveTargetCategories,
  nextCategoryNameDraft,
  restoreWorkType,
  saveCategoryName,
  selectableCategories,
  sortCategories,
  workTypeChoices,
  type Category,
} from './category.ts';

function custom(partial: Partial<Category> & Pick<Category, 'id' | 'name'>): Category {
  return {
    color: 'teal',
    icon: 'bookmark',
    builtin: false,
    hidden: false,
    createdAt: 10,
    ...partial,
  };
}

test('分类名最多 6 个显示宽度，逐字超宽退回，粘贴截断', () => {
  assert.equal(nextCategoryNameDraft('桌游', '桌游啊'), '桌游啊');
  assert.equal(nextCategoryNameDraft('一二三四五六', '一二三四五六七'), '一二三四五六');
  assert.equal(nextCategoryNameDraft('', '一二三四五六七八'), '一二三四五六');
  assert.equal(nextCategoryNameDraft('ABCDEFGHIJKL', 'ABCDEFGHIJKLM'), 'ABCDEFGHIJKL');
  assert.equal(saveCategoryName('  城市徒步  '), '城市徒步');
  assert.equal(saveCategoryName('一二三四五六七'), '一二三四五六');
  assert.equal(categoryNameKey('  ABC '), 'abc');
  assert.equal(categoryNameKey('ＡＢ'), 'ab');
  assert.equal(categoryNameKey('\u3000Ａｂ\u3000'), 'ab');
});

test('重名忽略大小写，隐藏的内置也算，只改大小写可以', () => {
  const categories = [...builtinCategories(), custom({ id: 'c1', name: '桌游' })];
  assert.equal(duplicateCategoryName(categories, ' 桌游 '), '桌游');
  assert.equal(duplicateCategoryName(categories, '漫画'), '漫画');
  assert.equal(duplicateCategoryName(categories, 'ABC', 'c1'), null);
  const renamed = [...categories, custom({ id: 'c2', name: 'abc' })];
  assert.equal(duplicateCategoryName(renamed, 'ABC', 'c2'), null);
  assert.equal(duplicateCategoryName(renamed, 'ABC', 'c1'), 'abc');
  const hidden = builtinCategories().map((category) => (category.id === 'SERIES' ? { ...category, hidden: true } : category));
  assert.equal(duplicateCategoryName(hidden, '剧集'), '剧集');
  const latin = [...builtinCategories(), custom({ id: 'ab', name: 'AB' })];
  assert.equal(duplicateCategoryName(latin, 'ＡＢ'), 'AB');
  assert.equal(duplicateCategoryName(latin, 'ab'), 'AB');
});

test('顺序、筛选、挪动目标和默认颜色', () => {
  const series = builtinCategories().map((category) => (category.id === 'SERIES' ? { ...category, hidden: true } : category));
  const categories = [
    ...series,
    custom({ id: 'late', name: '播客', createdAt: 20, icon: 'mic', color: 'teal' }),
    custom({ id: 'early', name: '桌游', createdAt: 5, icon: 'dice', color: 'ginger' }),
  ];
  assert.deepEqual(sortCategories(categories).map((category) => category.id), ['MANGA', 'MOVIE', 'SERIES', 'GAME', 'early', 'late']);
  assert.deepEqual(selectableCategories(categories).map((category) => category.id), ['MANGA', 'MOVIE', 'GAME', 'early', 'late']);
  assert.deepEqual(categoryFilterItems(categories).map((item) => item.label), ['全部', '漫画', '电影', '游戏', '桌游', '播客']);
  assert.deepEqual(moveTargetCategories(categories, 'early').map((category) => category.name), ['漫画', '电影', '游戏', '播客']);
  assert.equal(defaultCategoryColor(categories), 'brick');
  assert.equal(defaultCategoryColor([...categories, custom({ id: 'b', name: '砖', color: 'brick', createdAt: 1 })]), 'olive');
});

test('至少留一个可选分类：最后一个不能藏，也不能删', () => {
  const onlyManga = builtinCategories().map((category) => ({ ...category, hidden: category.id !== 'MANGA' }));
  assert.equal(canHideCategory(onlyManga, 'MANGA'), false);
  assert.equal(canHideCategory(builtinCategories(), 'SERIES'), true);
  const lastCustom = [...onlyManga, custom({ id: 'c1', name: '桌游' })];
  assert.equal(canHideCategory(lastCustom, 'MANGA'), true);
  assert.equal(canDeleteCategory(lastCustom.map((category) => ({ ...category, hidden: category.builtin })), 'c1'), false);
  assert.equal(canDeleteCategory(lastCustom, 'c1'), true);
  assert.equal(canDeleteCategory(builtinCategories(), 'MANGA'), false);
  assert.equal(canCreateCategory(Array.from({ length: 12 }, (_, index) => custom({ id: `c${index}`, name: `类${index}`, createdAt: index }))), false);
});

test('编辑隐藏分类里的作品时，下拉仍保留当前分类', () => {
  const categories = builtinCategories().map((category) => (category.id === 'SERIES' ? { ...category, hidden: true } : category));
  assert.deepEqual(workTypeChoices(categories).map((category) => category.id), ['MANGA', 'MOVIE', 'GAME']);
  assert.deepEqual(workTypeChoices(categories, 'SERIES').map((category) => category.id), ['MANGA', 'MOVIE', 'GAME', 'SERIES']);
  assert.equal(restoreWorkType(categories, 'SERIES', 'SERIES'), 'SERIES');
  assert.equal(restoreWorkType(categories, 'MANGA', 'SERIES'), 'MANGA');
  assert.equal(restoreWorkType(categories, 'SERIES', 'MANGA'), 'MANGA');
  assert.equal(restoreWorkType(categories, 'gone', null), null);
  assert.equal(restoreWorkType(categories, 'SERIES', null), null);
  assert.equal(restoreWorkType(categories, 'gone', 'SERIES'), 'SERIES');
});

test('时间线存根超过 3 个字宽就按字素对半折行', () => {
  assert.deepEqual(categoryStubLines('播客'), ['播客']);
  assert.deepEqual(categoryStubLines('城市徒步'), ['城市', '徒步']);
  assert.deepEqual(categoryStubLines('音乐现场'), ['音乐', '现场']);
  assert.deepEqual(categoryStubLines('有声书'), ['有声书']);
});

test('schema 3 带自定义分类，旧备份补内置，不认识的类型整份拒绝', () => {
  const categories = [
    ...builtinCategories(),
    custom({ id: 'board', name: '桌游', color: 'ginger', icon: 'dice', createdAt: 9 }),
  ];
  const file = {
    app: 'guanyue',
    schemaVersion: 3,
    exportedAt: 30,
    categories,
    works: [{ id: 'w1', title: '卡坦岛', type: 'board', createdAt: 10, updatedAt: 10 }],
    entries: [],
  };
  const parsed = parseBackup(JSON.stringify(file));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.backup.categories?.some((category) => category.id === 'board'), true);
    assert.equal(parsed.backup.works[0]?.type, 'board');
  }

  const old = parseBackup(JSON.stringify({ app: 'guanyue', schemaVersion: 2, exportedAt: 1, works: [], entries: [] }));
  assert.equal(old.ok, true);
  if (old.ok) assert.equal(old.backup.categories?.every((category) => !category.hidden), true);

  const unknown = parseBackup(JSON.stringify({ ...file, works: [{ id: 'w1', title: '卡坦岛', type: 'missing', createdAt: 10, updatedAt: 10 }] }));
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.equal(unknown.code, 'bad-type');

  const renamed = parseBackup(JSON.stringify({
    ...file,
    categories: categories.map((category) => (category.id === 'MANGA' ? { ...category, name: '书' } : category)),
  }));
  assert.equal(renamed.ok, false);
  if (!renamed.ok) assert.equal(renamed.code, 'bad-schema');

  const sentinel = parseBackup(JSON.stringify({
    ...file,
    categories: [...categories, custom({ id: 'ALL', name: '全部作品', createdAt: 11 })],
  }));
  assert.equal(sentinel.ok, false);
  if (!sentinel.ok) assert.equal(sentinel.code, 'bad-schema');

  const noneSelectable = parseBackup(JSON.stringify({
    ...file,
    works: [],
    categories: builtinCategories().map((category) => ({ ...category, hidden: true })),
  }));
  assert.equal(noneSelectable.ok, false);
  if (!noneSelectable.ok) assert.equal(noneSelectable.code, 'bad-schema');

  const hiddenBuiltins = parseBackup(JSON.stringify({
    ...file,
    categories: [
      ...builtinCategories().map((category) => ({ ...category, hidden: true })),
      custom({ id: 'board', name: '桌游', createdAt: 9 }),
    ],
  }));
  assert.equal(hiddenBuiltins.ok, true);

  const widthTwin = parseBackup(JSON.stringify({
    ...file,
    works: [],
    categories: [
      ...builtinCategories(),
      custom({ id: 'ab', name: 'AB', createdAt: 9 }),
      custom({ id: 'full', name: 'ＡＢ', createdAt: 10 }),
    ],
  }));
  assert.equal(widthTwin.ok, false);
  if (!widthTwin.ok) assert.equal(widthTwin.code, 'duplicate');
});

test('八种分类颜色在浅色底和深色底上对比度至少 4.5', () => {
  const channel = (value: number) => {
    const unit = value / 255;
    return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string) => {
    const raw = hex.replace('#', '');
    const rgb = [0, 2, 4].map((index) => channel(parseInt(raw.slice(index, index + 2), 16)));
    return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
  };
  const ratio = (fg: string, bg: string) => {
    const [hi, lo] = [luminance(fg), luminance(bg)].sort((left, right) => right - left);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  const composite = (paint: string, base: string) => {
    const match = paint.match(/^rgba\((\d+),(\d+),(\d+),([0-9.]+)\)$/);
    assert.ok(match);
    const alpha = Number(match[4]);
    const mix = (index: number) => Math.round(Number(match[index]) * alpha + parseInt(base.slice(index === 1 ? 1 : index === 2 ? 3 : 5, index === 1 ? 3 : index === 2 ? 5 : 7), 16) * (1 - alpha));
    return `#${[1, 2, 3].map((index) => mix(index).toString(16).padStart(2, '0')).join('')}`;
  };
  assert.deepEqual(CATEGORY_COLOR_IDS.slice(), Object.keys(CATEGORY_COLOR_HEX));
  for (const id of CATEGORY_COLOR_IDS) {
    const hex = CATEGORY_COLOR_HEX[id];
    assert.ok(ratio(hex.lightFg, hex.lightBg) >= 4.5, id);
    assert.ok(ratio(hex.darkFg, composite(hex.darkBg, '#121519')) >= 4.5, `${id} page`);
    assert.ok(ratio(hex.darkFg, composite(hex.darkBg, '#272E36')) >= 4.5, `${id} card`);
  }
});
