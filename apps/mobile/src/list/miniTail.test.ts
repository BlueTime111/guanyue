import { INLINE_CHEVRON, INLINE_DOT, inlineChevronDot, tailFitsInline, unbreakable } from './miniTail';

describe('迷你票根后段换行', () => {
  it('剩余宽度不够时整组换行', () => {
    expect(tailFitsInline(80, 8, 40, 120)).toBe(false);
    expect(tailFitsInline(40, 8, 40, 120)).toBe(true);
  });

  it('组内插入词连接符', () => {
    expect(unbreakable('记录了一次')).toBe('记\u2060录\u2060了\u2060一\u2060次');
  });

  it('间隔点两侧是不换行空格', () => {
    expect(INLINE_DOT).toBe('\u00A0·\u00A0');
    expect(INLINE_DOT.includes(' ')).toBe(false);
  });

  it('短票根「›」「·」两侧都是不换行空格，不会单独落在行首或行尾', () => {
    expect(INLINE_CHEVRON).toBe('\u00A0›\u00A0');
    expect(INLINE_CHEVRON.includes(' ')).toBe(false);
    expect(inlineChevronDot()).toBe('\u00A0›\u00A0·\u00A0');
    expect(inlineChevronDot().includes(' ')).toBe(false);
    expect(inlineChevronDot().startsWith('\u00A0')).toBe(true);
    expect(inlineChevronDot().endsWith('\u00A0')).toBe(true);
    expect(inlineChevronDot().includes('\u00A0\u00A0')).toBe(false);
  });
});
