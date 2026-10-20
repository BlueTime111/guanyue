import { filterChipScrollX, filterChipsOverflow } from './filterChips';

describe('筛选栏横向滚动', () => {
  it('放得下时不滚', () => {
    const widths = [40, 40, 40];
    expect(filterChipsOverflow(widths, 8, 200)).toBe(false);
    expect(filterChipScrollX(widths, 8, 200, 2)).toBe(0);
  });

  it('360dp、字号放大后五项放不下，选中项滚进来，右边切在下一项一半', () => {
    const widths = [100, 100, 100, 100, 100];
    const viewport = 328;
    expect(filterChipsOverflow(widths, 8, viewport, 16)).toBe(true);
    const scroll = filterChipScrollX(widths, 0, 250, 1);
    expect(scroll).toBe(0);
    const later = filterChipScrollX(widths, 0, 250, 2);
    expect(later).toBe(100);
    const visibleRight = later + 250;
    expect(visibleRight).toBe(300 + 50);
    expect(later).toBeLessThanOrEqual(200);
    expect(later + 250).toBeGreaterThanOrEqual(300);
  });
});
