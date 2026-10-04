import { readFileSync } from 'fs';
import { join } from 'path';

import { workNameHit, workNameTouchSize } from './hitArea';

describe('时间线作品名点击区（N4）', () => {
  it('短名称「Up」宽高都至少 48', () => {
    const size = workNameTouchSize(28, 20);
    expect(size.width).toBeGreaterThanOrEqual(48);
    expect(size.height).toBeGreaterThanOrEqual(48);
    expect(workNameHit().minWidth).toBeGreaterThanOrEqual(48);
  });

  it('一个字宽的名称也不小于 48', () => {
    const size = workNameTouchSize(12, 20);
    expect(size.width).toBeGreaterThanOrEqual(48);
    expect(size.height).toBeGreaterThanOrEqual(48);
  });

  it('票根作品名链接用了最小宽度和上下 hitSlop', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const at = rows.indexOf('打开作品 ${title}`}');
    const block = rows.slice(at, at + 280);
    expect(block).toMatch(/workNameHit\(\)/);
    expect(block).toMatch(/minWidth: workNameHit\(\)\.minWidth/);
    expect(block).toMatch(/hitSlop=\{workNameHit\(\)\.hitSlop\}/);
  });

  it('正文到「展开」的上距是 2', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const fold = rows.slice(rows.indexOf('function FoldingNote'), rows.indexOf('function dateParts'));
    expect(fold).toMatch(/marginTop:\s*2/);
  });

  it('短票根的箭头和间隔点都走不换行空格', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const mini = rows.slice(rows.indexOf('export function MiniBody'), rows.indexOf('export function DetailTicket'));
    expect(mini).toContain('INLINE_CHEVRON');
    expect(mini).toContain('inlineChevronDot()');
    expect(mini).not.toContain("'\\u00A0›'");
  });
});
