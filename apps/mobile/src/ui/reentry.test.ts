import { readFileSync } from 'fs';
import { join } from 'path';

import { isDuplicateErrorToast, leave, tryEnter } from './reentry';

describe('连点不重复弹出错误提示（F12）', () => {
  it('第一次进入成功，没放开之前再次进入被拦住', () => {
    const gate = { current: false };
    expect(tryEnter(gate)).toBe(true);
    expect(tryEnter(gate)).toBe(false);
    expect(tryEnter(gate)).toBe(false);
    leave(gate);
    expect(tryEnter(gate)).toBe(true);
  });

  it('同一条错误提示还在时不再弹，换一句或成功提示可以弹', () => {
    const visible = { tone: 'err' as const, message: '没有保存，请再试一次', detail: '文字还在' };
    expect(isDuplicateErrorToast(visible, { ...visible })).toBe(true);
    expect(isDuplicateErrorToast(visible, { tone: 'err', message: '没有保存，请再试一次' })).toBe(false);
    expect(isDuplicateErrorToast(visible, { tone: 'err', message: '没有导出：写不进去' })).toBe(false);
    expect(isDuplicateErrorToast(visible, { tone: 'ok', message: '没有保存，请再试一次', detail: '文字还在' })).toBe(false);
    expect(isDuplicateErrorToast(null, visible)).toBe(false);
  });

  it('保存、编辑作品、导出备份都先占住入口', () => {
    const root = join(__dirname, '..');
    const read = (file: string) => readFileSync(join(root, file), 'utf8');
    for (const [file, fn] of [
      ['screens/RecordForm.tsx', 'async function save()'],
      ['screens/WorkForm.tsx', 'async function persist'],
      ['app/settings.tsx', 'async function exportCurrent()'],
      ['app/settings.tsx', 'async function exportOne('],
    ] as const) {
      const src = read(file);
      const start = src.indexOf(fn);
      const body = src.slice(start, start + 900);
      const guarded = body.includes('tryEnter(') || body.includes('saveReady(');
      expect([file, guarded]).toEqual([file, true]);
    }
    expect(read('components/ui.tsx')).toContain('isDuplicateErrorToast');
  });
});