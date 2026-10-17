import { PAPER_MAX_ROWS, PAPER_MIN_ROWS, paperBlockHeight, paperRowCount } from './paperPitch';

describe('记录页纸行', () => {
  it('最少 3 行，最多 10 行，中间按内容', () => {
    expect(PAPER_MIN_ROWS).toBe(3);
    expect(PAPER_MAX_ROWS).toBe(10);
    expect(paperRowCount(0)).toBe(3);
    expect(paperRowCount(1)).toBe(3);
    expect(paperRowCount(5)).toBe(5);
    expect(paperRowCount(10)).toBe(10);
    expect(paperRowCount(11)).toBe(10);
    expect(paperRowCount(1000)).toBe(10);
    expect(paperBlockHeight(34, paperRowCount(5))).toBe(170);
    expect(paperBlockHeight(34, paperRowCount(12))).toBe(340);
  });
});