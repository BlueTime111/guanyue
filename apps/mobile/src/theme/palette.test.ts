import { darkPalette, lightPalette, schemeOrSystem } from './palette';

describe('票根主题色', () => {
  it('浅色页面、票根、描边和苔绿与 SPEC 一致', () => {
    expect(lightPalette.bg).toBe('#F6F4EE');
    expect(lightPalette.card).toBe('#FFFEFA');
    expect(lightPalette.cardLine).toBe('#E4DFD3');
    expect(lightPalette.accent).toBe('#345E48');
    expect(lightPalette.stamp).toBe('#345E48');
    expect(lightPalette.surfacePressed).toBe('#E8E4DA');
  });

  it('深色页面、票根、描边和提亮苔绿与 SPEC 一致', () => {
    expect(darkPalette.bg).toBe('#121519');
    expect(darkPalette.card).toBe('#272E36');
    expect(darkPalette.cardLine).toBe('#3B434D');
    expect(darkPalette.accent).toBe('#86BC9A');
    expect(darkPalette.stamp).toBe('#86BC9A');
    expect(darkPalette.text3).toBe('#ADA89C');
    expect(darkPalette.surfacePressed).toBe('#343B44');
    expect(darkPalette.danger).toBe('#F38D86');
  });

  it('读不到主题时用系统深浅色，有主题时不被系统覆盖', () => {
    expect(schemeOrSystem(null, 'dark')).toBe('dark');
    expect(schemeOrSystem(undefined, 'light')).toBe('light');
    expect(schemeOrSystem(null, null)).toBe('light');
    expect(schemeOrSystem('light', 'dark')).toBe('light');
    expect(schemeOrSystem('dark', 'light')).toBe('dark');
  });
});
