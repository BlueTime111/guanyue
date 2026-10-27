jest.mock('react-native', () => ({ useColorScheme: () => 'light' }));

import { builtinCategories } from '@guanyue/shared';

import { darkPalette, lightPalette } from '@/theme/palette';

import { categoryPresentation } from './catalog';

describe('分类显示', () => {
  it('不认识的 id 显示未知分类，内置 id 仍用自己的名字和颜色', () => {
    const unknown = categoryPresentation(builtinCategories(), lightPalette, 'light', 'seed-board');
    expect(unknown.label).toBe('未知分类');
    expect(unknown.paint).toEqual({ fg: lightPalette.text2, bg: lightPalette.surface2 });
    expect(categoryPresentation(builtinCategories(), lightPalette, 'light', 'MANGA').label).toBe('漫画');
    expect(categoryPresentation(builtinCategories(), darkPalette, 'dark', 'GAME').paint.fg).toBe(darkPalette.game);
  });
});
