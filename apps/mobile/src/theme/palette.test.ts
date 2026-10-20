import { darkPalette, lightPalette, schemeOrSystem } from './palette';

function contrast(fg: string, bg: string): number {
  const lum = (hex: string) => {
    const m = hex.replace('#', '');
    const channels = [0, 2, 4].map((index) => parseInt(m.slice(index, index + 2), 16) / 255)
      .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
  };
  const [hi, lo] = [lum(fg), lum(bg)].sort((left, right) => right - left);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('票根主题色', () => {
  it('浅色页面、票根、描边和苔绿与 SPEC 一致', () => {
    expect(lightPalette.bg).toBe('#F6F4EE');
    expect(lightPalette.card).toBe('#FFFEFA');
    expect(lightPalette.cardLine).toBe('#E4DFD3');
    expect(lightPalette.accent).toBe('#345E48');
    expect(lightPalette.stamp).toBe('#345E48');
    expect(lightPalette.surfacePressed).toBe('#E8E4DA');
    expect(lightPalette.imageMissing).toBe('#E8E4DC');
    expect(lightPalette.surface2).toBe('#F1EEE6');
  });

  it('深色页面、票根、描边和提亮苔绿与 SPEC 一致', () => {
    expect(darkPalette.bg).toBe('#121519');
    expect(darkPalette.card).toBe('#272E36');
    expect(darkPalette.cardLine).toBe('#3B434D');
    expect(darkPalette.accent).toBe('#86BC9A');
    expect(darkPalette.stamp).toBe('#86BC9A');
    expect(darkPalette.text3).toBe('#ADA89C');
    expect(darkPalette.surfacePressed).toBe('#343B44');
    expect(darkPalette.imageMissing).toBe('#3A3A3A');
    expect(darkPalette.surface2).toBe('#313840');
    expect(darkPalette.danger).toBe('#F38D86');
  });

  it('缺图说明和满 3 张按下文字对比度至少 4.5', () => {
    expect(contrast(lightPalette.text3, lightPalette.imageMissing)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkPalette.text3, darkPalette.imageMissing)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(lightPalette.text2, lightPalette.surfacePressed)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkPalette.text2, darkPalette.surfacePressed)).toBeGreaterThanOrEqual(4.5);
  });

  it('游戏用梅子色，浅色底和深色字分开', () => {
    expect(lightPalette.game).toBe('#6B4A78');
    expect(lightPalette.gameBg).toBe('#EFE8F1');
    expect(darkPalette.game).toBe('#CDB0DD');
    expect(darkPalette.gameBg).toBe('rgba(205,176,221,0.16)');
    expect(contrast(lightPalette.game, lightPalette.gameBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(lightPalette.game, lightPalette.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkPalette.game, darkPalette.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkPalette.game, '#424351')).toBeGreaterThanOrEqual(4.5);
  });

  it('读不到主题时用系统深浅色，有主题时不被系统覆盖', () => {
    expect(schemeOrSystem(null, 'dark')).toBe('dark');
    expect(schemeOrSystem(undefined, 'light')).toBe('light');
    expect(schemeOrSystem(null, null)).toBe('light');
    expect(schemeOrSystem('light', 'dark')).toBe('light');
    expect(schemeOrSystem('dark', 'light')).toBe('dark');
  });
});
