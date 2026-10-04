import { readFileSync } from 'fs';
import { join } from 'path';

import { foldToggleBox, foldToggleTouchRect, workNameBox, workNameTouchSize } from './hitArea';

describe('时间线作品名点击区（N4）', () => {
  it('短名称「Up」宽高都至少 48，而且只来自布局框', () => {
    const size = workNameTouchSize(28, 20);
    expect(size).toEqual({ width: 48, height: 48 });
    expect(workNameBox()).toEqual({ minWidth: 48, minHeight: 48 });
  });

  it('一个字宽的名称也不小于 48', () => {
    const size = workNameTouchSize(12, 20);
    expect(size.width).toBeGreaterThanOrEqual(48);
    expect(size.height).toBeGreaterThanOrEqual(48);
  });

  it('比 48 更高的名称点击区跟着文字走', () => {
    expect(workNameTouchSize(80, 60)).toEqual({ width: 80, height: 60 });
  });

  it('票根作品名链接用最小宽高居中，不靠 hitSlop', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const at = rows.indexOf('打开作品 ${title}`}');
    const block = rows.slice(at, at + 420);
    expect(block).toMatch(/workNameBox\(\)/);
    expect(block).toMatch(/minWidth: workNameBox\(\)\.minWidth/);
    expect(block).toMatch(/minHeight: workNameBox\(\)\.minHeight/);
    expect(block).toMatch(/justifyContent: 'center'/);
    expect(block).not.toMatch(/hitSlop/);
  });

  it('「展开 / 收起」边框盒至少 48×48，字距仍是 2，整块落在父级和票根内', () => {
    expect(foldToggleBox(20)).toEqual({
      minWidth: 48,
      minHeight: 48,
      paddingTop: 17,
      paddingBottom: 11,
      marginTop: -15,
      marginBottom: -11,
      parentPaddingBottom: 11,
      parentMarginBottom: -11,
    });
    const collapsed = foldToggleTouchRect(20, 78);
    expect(collapsed).toMatchObject({
      top: 63,
      bottom: 111,
      height: 48,
      width: 48,
      visualGap: 2,
      insideParent: true,
      insideCard: true,
    });
    const larger = foldToggleTouchRect(26, 78);
    expect(larger.height).toBeGreaterThanOrEqual(48);
    expect(larger.width).toBeGreaterThanOrEqual(48);
    expect(larger.visualGap).toBe(2);
    expect(larger.insideParent).toBe(true);
    expect(larger.insideCard).toBe(true);
    expect(foldToggleBox(26)).toMatchObject({ paddingTop: 11, paddingBottom: 11, marginTop: -9, minHeight: 48 });
  });

  it('折叠按钮的点击区写在自己的布局上，父级把它兜在票根裁切之内', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const fold = rows.slice(rows.indexOf('function FoldingNote'), rows.indexOf('function dateParts'));
    const button = fold.slice(fold.indexOf('<Pressable'), fold.indexOf('</Pressable>'));
    expect(button).toMatch(/minWidth: foldBox\.minWidth/);
    expect(button).toMatch(/minHeight: foldBox\.minHeight/);
    expect(button).toMatch(/paddingTop: foldBox\.paddingTop/);
    expect(button).toMatch(/paddingBottom: foldBox\.paddingBottom/);
    expect(button).toMatch(/marginTop: foldBox\.marginTop/);
    expect(button).toMatch(/marginBottom: foldBox\.marginBottom/);
    expect(button).not.toMatch(/hitSlop/);
    expect(fold).toMatch(/paddingBottom: foldBox\.parentPaddingBottom/);
    expect(fold).toMatch(/marginBottom: foldBox\.parentMarginBottom/);
    const ticket = readFileSync(join(__dirname, '../components/Ticket.tsx'), 'utf8');
    expect(ticket).toMatch(/overflow: 'hidden'/);
    expect(ticket).toMatch(/paddingBottom: variant === 'mini' \? miniPad : 11/);
  });

  it('短票根的箭头和间隔点都走不换行空格', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const mini = rows.slice(rows.indexOf('export function MiniBody'), rows.indexOf('export function DetailTicket'));
    expect(mini).toContain('INLINE_CHEVRON');
    expect(mini).toContain('inlineChevronDot()');
    expect(mini).not.toContain("'\\u00A0›'");
  });
});