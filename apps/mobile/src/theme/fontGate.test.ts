import { FONT_LOAD_TIMEOUT_MS, fontGateReady, resolveSerifFamily } from './fontGate';

describe('字体加载失败不能一直空白', () => {
  it('超时或出错后放行，并回退到系统字体', () => {
    expect(FONT_LOAD_TIMEOUT_MS).toBeGreaterThan(0);
    expect(fontGateReady(false, null, false)).toBe(false);
    expect(fontGateReady(false, null, true)).toBe(true);
    expect(fontGateReady(false, new Error('font'), false)).toBe(true);
    expect(fontGateReady(true, null, false)).toBe(true);
    expect(resolveSerifFamily(true, null)).toBe('GySerif');
    expect(resolveSerifFamily(false, new Error('font'))).toBeUndefined();
    expect(resolveSerifFamily(false, null)).toBeUndefined();
    expect(resolveSerifFamily(true, new Error('font'))).toBeUndefined();
  });
});
