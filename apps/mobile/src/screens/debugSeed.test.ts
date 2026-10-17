import { readFileSync } from 'fs';
import { join } from 'path';

import { DEBUG_SEED_IMAGES, debugSeedImages } from './debugSeed';

describe('开发版草稿图', () => {
  const saved = (globalThis as { __DEV__?: boolean }).__DEV__;

  afterEach(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = saved;
  });

  it('按张数截取，最多 3 张，0 和非法数量是空', () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    expect(debugSeedImages(2).map((item) => item.path)).toEqual(DEBUG_SEED_IMAGES.slice(0, 2).map((item) => item.path));
    expect(debugSeedImages(3)).toHaveLength(3);
    expect(debugSeedImages(9)).toHaveLength(3);
    expect(debugSeedImages(2.9).map((item) => item.path)).toEqual(debugSeedImages(2).map((item) => item.path));
    expect(debugSeedImages(0)).toEqual([]);
    expect(debugSeedImages(-1)).toEqual([]);
    expect(debugSeedImages(Number.NaN)).toEqual([]);
    expect(debugSeedImages(undefined)).toEqual([]);
    const seeded = debugSeedImages(1);
    expect(seeded[0]).not.toBe(DEBUG_SEED_IMAGES[0]);
    expect(seeded[0]?.width).toBe(800);
    expect(seeded[0]?.height).toBe(600);
  });

  it('正式包不种图；记录页只在加载时调用，编辑页不读这个参数', () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    expect(debugSeedImages(3)).toEqual([]);
    const helper = readFileSync(join(process.cwd(), 'src/screens/debugSeed.ts'), 'utf8');
    const form = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    const createRoute = readFileSync(join(process.cwd(), 'src/app/work/[id]/record.tsx'), 'utf8');
    const editRoute = readFileSync(join(process.cwd(), 'src/app/entry/[id].tsx'), 'utf8');
    expect(helper).toContain("typeof __DEV__ === 'undefined' || !__DEV__");
    expect(form).toContain('debugSeedImages(editing ? undefined : debugImages)');
    expect(form).not.toContain('__DEV__');
    expect(createRoute).toContain("typeof __DEV__ !== 'undefined' && __DEV__");
    expect(createRoute).toContain('params.debugImages');
    expect(createRoute.indexOf('params.debugImages')).toBeGreaterThan(createRoute.indexOf('__DEV__'));
    expect(editRoute).not.toContain('debugImages');
  });
});
