import { readFileSync } from 'fs';
import { join } from 'path';

jest.mock('@/images/pick', () => ({
  storePickedStill: jest.fn(async (uri: string) => ({ path: 'images/tmp/from-pick.jpg', width: 900, height: 900, uri })),
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    exists: boolean;
    constructor(dir: { uri?: string }, name?: string) {
      const base = dir && typeof dir === 'object' && dir.uri ? dir.uri : String(dir);
      this.uri = name ? `${base}/${name}` : base;
      this.exists = name === 'vc15d-pick.jpg';
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache' } } };
});

import { storePickedStill } from '@/images/pick';

import { debugImportCachedStills, debugStageCachedStills } from './debugImport';

describe('开发版按选图写入导入缓存静图', () => {
  const saved = (globalThis as { __DEV__?: boolean }).__DEV__;

  afterEach(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = saved;
    jest.mocked(storePickedStill).mockClear();
  });

  it('正式包和非法文件名不写盘', async () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    await expect(debugImportCachedStills('vc15d-pick.jpg')).resolves.toEqual([]);
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    await expect(debugImportCachedStills(undefined)).resolves.toEqual([]);
    await expect(debugImportCachedStills('')).resolves.toEqual([]);
    await expect(debugImportCachedStills('../land.jpg')).resolves.toEqual([]);
    await expect(debugImportCachedStills('a/b.jpg')).resolves.toEqual([]);
    await expect(debugImportCachedStills('missing.jpg')).resolves.toEqual([]);
    expect(storePickedStill).not.toHaveBeenCalled();
  });

  it('缓存里的静图走 storePickedStill，记录页再用收图逻辑接上', async () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    await expect(debugImportCachedStills('vc15d-pick.jpg')).resolves.toEqual([
      { path: 'images/tmp/from-pick.jpg', width: 900, height: 900, uri: 'file:///cache/vc15d-pick.jpg' },
    ]);
    expect(storePickedStill).toHaveBeenCalledWith('file:///cache/vc15d-pick.jpg', 0, 0);
    const helper = readFileSync(join(process.cwd(), 'src/screens/debugImport.ts'), 'utf8');
    const pick = readFileSync(join(process.cwd(), 'src/images/pick.ts'), 'utf8');
    const form = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    const createRoute = readFileSync(join(process.cwd(), 'src/app/work/[id]/record.tsx'), 'utf8');
    const editRoute = readFileSync(join(process.cwd(), 'src/app/entry/[id].tsx'), 'utf8');
    expect(helper).toContain("typeof __DEV__ === 'undefined' || !__DEV__");
    expect(helper).toContain('storePickedStill(file.uri, 0, 0)');
    expect(pick).toContain('return storeCropped(uri, width, height)');
    expect(pick).not.toContain('__DEV__');
    expect(form).toContain('takeIncomingImages(0, imported)');
    expect(form).toContain('debugImportCachedStills(editing ? undefined : importStill)');
    expect(form).not.toContain('__DEV__');
    expect(createRoute).toContain("typeof __DEV__ !== 'undefined' && __DEV__");
    expect(createRoute).toContain('params.importStill');
    expect(createRoute.indexOf('params.importStill')).toBeGreaterThan(createRoute.indexOf('__DEV__'));
    expect(editRoute).not.toContain('importStill');
  });

  it('暂存只交出缓存地址，不在打开页面前写完，正式包没有这个入口', () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    expect(debugStageCachedStills('vc15d-pick.jpg')).toEqual([]);
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    expect(debugStageCachedStills('missing.jpg')).toEqual([]);
    expect(debugStageCachedStills('a/b.jpg,vc15d-pick.jpg')).toEqual([{ uri: 'file:///cache/vc15d-pick.jpg', width: 0, height: 0 }]);
    expect(storePickedStill).not.toHaveBeenCalled();
    const form = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    const createRoute = readFileSync(join(process.cwd(), 'src/app/work/[id]/record.tsx'), 'utf8');
    const editRoute = readFileSync(join(process.cwd(), 'src/app/entry/[id].tsx'), 'utf8');
    expect(form).toContain('debugStageCachedStills(editing ? undefined : stageStill)');
    expect(form).toContain('accept(staged, Date.now())');
    expect(createRoute).toContain('params.stageStill');
    expect(createRoute.indexOf('params.stageStill')).toBeGreaterThan(createRoute.indexOf('__DEV__'));
    expect(editRoute).not.toContain('stageStill');
  });
});
