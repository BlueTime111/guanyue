import { readFileSync } from 'fs';
import { join } from 'path';

import { foldToggleBox, foldToggleTouchRect, timelineHitBounds, WORK_NAME_MAX_GAP, WORK_NAME_VISUAL_GAP } from './hitArea';

const COLUMN = 274;

function bounds(noteLines: number, expanded = false, scale: { name: number; note: number; fold: number } = { name: 20, note: 26, fold: 20 }) {
  return timelineHitBounds({
    nameTextHeight: scale.name,
    noteLineHeight: scale.note,
    noteLines,
    expanded,
    columnWidth: COLUMN,
    foldLineHeight: scale.fold,
  });
}

describe('时间线作品名点击区（N4）', () => {
  it('1 倍字号自有高度是 36，可见间距 6，点击区横跨整列并补到 48', () => {
    const hit = bounds(1);
    expect(WORK_NAME_VISUAL_GAP).toBe(6);
    expect(WORK_NAME_VISUAL_GAP).toBeLessThanOrEqual(WORK_NAME_MAX_GAP);
    expect(hit.owned).toBe(36);
    expect(hit.visualGap).toBe(6);
    expect(hit.name).toMatchObject({ top: -10, bottom: 38, height: 48, width: COLUMN });
    expect(hit.fold).toBeNull();
    expect(hit.shrunk).toBe(false);
    expect(hit.insideCard).toBe(true);
    expect(hit.separated).toBe(true);
  });

  it('正文 1 行、2 行、3 行和收起时，作品名不压住展开按钮', () => {
    const one = bounds(1);
    const two = bounds(2);
    const three = bounds(3);
    const collapsed = bounds(4);
    expect(one.fold).toBeNull();
    expect(two.fold).toBeNull();
    expect(three.fold).toBeNull();
    expect(one.name).toEqual(two.name);
    expect(two.name).toEqual(three.name);
    expect(collapsed.name).toMatchObject({ top: -10, bottom: 38, height: 48, width: COLUMN });
    expect(collapsed.fold).toEqual({ top: 89, bottom: 137, height: 48, width: COLUMN });
    expect(collapsed.separated).toBe(true);
    expect(collapsed.shrunk).toBe(false);
    expect(collapsed.name.bottom).toBeLessThanOrEqual(collapsed.fold!.top);
  });

  it('展开后按钮在全文底下，作品名点击区仍是 48', () => {
    const opened = bounds(4, true);
    expect(opened.name.height).toBe(48);
    expect(opened.fold!.top).toBeGreaterThan(opened.name.bottom);
    expect(opened.separated).toBe(true);
  });

  it('1.3 倍字号点击区仍至少 48，顶边停在上内边距里', () => {
    const hit = bounds(4, false, { name: 26, note: 33.8, fold: 26 });
    expect(hit.owned).toBe(42);
    expect(hit.name.height).toBeGreaterThanOrEqual(48);
    expect(hit.name.top).toBe(-10);
    expect(hit.insideCard).toBe(true);
    expect(hit.visualGap).toBeLessThanOrEqual(9);
    expect(hit.fold!.width).toBe(COLUMN);
    expect(hit.fold!.height).toBeGreaterThanOrEqual(48);
    expect(hit.separated).toBe(true);
  });

  it('和展开按钮会叠住时，缩短作品名点击区', () => {
    const tight = bounds(4, false, { name: 20, note: 4, fold: 20 });
    expect(tight.shrunk).toBe(true);
    expect(tight.name.bottom).toBe(tight.fold!.top);
    expect(tight.name.height).toBeLessThan(48);
    expect(tight.separated).toBe(true);
  });

  it('票根作品名用整列覆盖层，间距是 6，不靠 hitSlop', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const ticket = rows.slice(rows.indexOf('export function TimelineTicket'), rows.indexOf('function MoreButton'));
    expect(ticket).toContain('marginTop: WORK_NAME_VISUAL_GAP');
    expect(ticket).toContain('workNameHitRect(');
    const at = ticket.indexOf('打开作品 ${title}`}');
    const block = ticket.slice(at, at + 280);
    expect(block).toMatch(/position: 'absolute'/);
    expect(block).toMatch(/left: 0, right: 0/);
    expect(block).toMatch(/top: nameHit\.top/);
    expect(block).toMatch(/height: nameHit\.height/);
    expect(block).not.toMatch(/hitSlop|justifyContent: 'center'/);
    const card = readFileSync(join(__dirname, '../components/Ticket.tsx'), 'utf8');
    expect(card).toMatch(/overflow: 'hidden'/);
    expect(card).toMatch(/paddingTop: variant === 'mini' \? miniPad : 10/);
  });

  it('「展开 / 收起」边框盒至少 48 高，字距仍是 2，宽度可以横跨整列', () => {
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
    const collapsed = foldToggleTouchRect(20, 78, COLUMN);
    expect(collapsed).toMatchObject({
      top: 63,
      bottom: 111,
      height: 48,
      width: COLUMN,
      visualGap: 2,
      insideParent: true,
      insideCard: true,
    });
    const larger = foldToggleTouchRect(26, 78, COLUMN);
    expect(larger.height).toBeGreaterThanOrEqual(48);
    expect(larger.width).toBe(COLUMN);
    expect(larger.visualGap).toBe(2);
    expect(larger.insideParent).toBe(true);
    expect(larger.insideCard).toBe(true);
  });

  it('折叠按钮横跨整列，点击区写在自己的布局上', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const fold = rows.slice(rows.indexOf('function FoldingNote'), rows.indexOf('function dateParts'));
    const button = fold.slice(fold.indexOf('<Pressable'), fold.indexOf('</Pressable>'));
    expect(button).toMatch(/alignSelf: 'stretch'/);
    expect(button).not.toMatch(/alignSelf: 'flex-start'/);
    expect(button).toMatch(/minHeight: foldBox\.minHeight/);
    expect(button).toMatch(/paddingTop: foldBox\.paddingTop/);
    expect(button).toMatch(/paddingBottom: foldBox\.paddingBottom/);
    expect(button).toMatch(/marginTop: foldBox\.marginTop/);
    expect(button).toMatch(/marginBottom: foldBox\.marginBottom/);
    expect(button).not.toMatch(/hitSlop/);
    expect(fold).toMatch(/paddingBottom: foldBox\.parentPaddingBottom/);
    expect(fold).toMatch(/marginBottom: foldBox\.parentMarginBottom/);
  });

  it('短票根的箭头和间隔点都走不换行空格', () => {
    const rows = readFileSync(join(__dirname, '../components/rows.tsx'), 'utf8');
    const mini = rows.slice(rows.indexOf('export function MiniBody'), rows.indexOf('export function DetailTicket'));
    expect(mini).toContain('INLINE_CHEVRON');
    expect(mini).toContain('inlineChevronDot()');
    expect(mini).not.toContain("'\\u00A0›'");
  });
});
