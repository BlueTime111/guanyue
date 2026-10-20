import { filterChipScrollX, filterChipsOverflow } from './filterChips';

describe('筛选栏横向滚动', () => {
  it('放得下时不滚', () => {
    const widths = [40, 40, 40];
    expect(filterChipsOverflow(widths, 8, 200)).toBe(false);
    expect(filterChipScrollX(widths, 8, 200, 2)).toBe(0);
  });

  it('360dp、字号放大后五项放不下，选中项滚进来，右边切在下一项一半', () => {
    const widths = [100, 100, 100, 100, 100];
    const gap = 8;
    const pad = 16;
    const viewport = 328;
    expect(filterChipsOverflow(widths, gap, viewport, pad)).toBe(true);
    expect(filterChipScrollX(widths, gap, viewport, 0, pad)).toBe(0);
    const later = filterChipScrollX(widths, gap, viewport, 2, pad);
    expect(later).toBe(62);
    expect(later + viewport).toBe(390);
  });
});
