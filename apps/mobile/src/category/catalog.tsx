import { builtinCategories, CATEGORY_COLOR_HEX, isCategoryColorId, isWorkType, UNKNOWN_CATEGORY_LABEL, WORK_TYPE_LABEL, type Category } from '@guanyue/shared';
import { createContext, useContext, type ReactNode } from 'react';

import type { IconName } from '@/components/Icon';
import type { Palette } from '@/theme/palette';
import { useTheme } from '@/theme/Theme';

const CategoryContext = createContext<{ categories: readonly Category[]; ready: boolean }>({
  categories: builtinCategories(),
  ready: false,
});

export function CategoryStateProvider({ value, children }: { value: { categories: readonly Category[]; ready: boolean }; children: ReactNode }) {
  return <CategoryContext.Provider value={value}>{children}</CategoryContext.Provider>;
}

export function useCategoryCatalog(): readonly Category[] {
  return useContext(CategoryContext).categories;
}

/** 库里的分类读出来之前是 false。筛选不要拿默认的四个内置去清掉还没读到的自定义筛选。 */
export function useCategoryReady(): boolean {
  return useContext(CategoryContext).ready;
}

const ICONS: Record<string, IconName> = {
  manga: 'manga',
  film: 'film',
  tv: 'tv',
  gamepad: 'gamepad',
  bookmark: 'bookmark',
  library: 'library',
  notes: 'notes',
  mic: 'mic',
  ticket: 'ticket',
  palette: 'palette',
  camera: 'camera',
  dice: 'dice',
  football: 'football',
  restaurant: 'restaurant',
  airplane: 'airplane',
  leaf: 'leaf',
};

export function categoryIconName(icon: string): IconName {
  return ICONS[icon] ?? 'bookmark';
}

export function categoryPaint(palette: Palette, scheme: 'light' | 'dark', color: string): { fg: string; bg: string } {
  if (isCategoryColorId(color)) {
    const hex = CATEGORY_COLOR_HEX[color];
    return scheme === 'dark' ? { fg: hex.darkFg, bg: hex.darkBg } : { fg: hex.lightFg, bg: hex.lightBg };
  }
  if (color === 'movie') return { fg: palette.movie, bg: palette.movieBg };
  if (color === 'series') return { fg: palette.series, bg: palette.seriesBg };
  if (color === 'game') return { fg: palette.game, bg: palette.gameBg };
  return { fg: palette.manga, bg: palette.mangaBg };
}

export function categoryPresentation(categories: readonly Category[], palette: Palette, scheme: 'light' | 'dark', id: string): { label: string; paint: { fg: string; bg: string }; hidden: boolean } {
  const category = categories.find((item) => item.id === id);
  if (!category) {
    if (!isWorkType(id)) return { label: UNKNOWN_CATEGORY_LABEL, paint: { fg: palette.text2, bg: palette.surface2 }, hidden: false };
    const color = id === 'MOVIE' ? 'movie' : id === 'SERIES' ? 'series' : id === 'GAME' ? 'game' : 'manga';
    return { label: WORK_TYPE_LABEL[id], paint: categoryPaint(palette, scheme, color), hidden: false };
  }
  return { label: category.name, paint: categoryPaint(palette, scheme, category.color), hidden: category.hidden };
}

export function useCategoryPresentation(id: string): { label: string; paint: { fg: string; bg: string }; hidden: boolean } {
  const categories = useCategoryCatalog();
  const { palette, scheme } = useTheme();
  return categoryPresentation(categories, palette, scheme, id);
}
