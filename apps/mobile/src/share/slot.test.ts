import { shareSlotHeight } from '@/image';
import { shareCanvasMetrics } from '@/share/canvas';

describe('分享槽高度', () => {
  it('IMG-A05 每张夹在 936×468 到 936×1248，画布按实际高度累加', () => {
    expect(shareSlotHeight(2000, 1000)).toBe(468);
    expect(shareSlotHeight(900, 1600)).toBe(1248);
    expect(shareSlotHeight(1600, 900)).toBeGreaterThan(468);
    expect(shareSlotHeight(1600, 900)).toBeLessThan(1248);
    const empty = shareCanvasMetrics({ titleLines: 1, bodyLines: 0, fullInApp: false, imageHeights: [] });
    const stacked = shareCanvasMetrics({ titleLines: 1, bodyLines: 0, fullInApp: false, imageHeights: [468, 1248, 527] });
    expect(stacked.contentBottom - empty.contentBottom).toBe(40 + 468 + 28 + 1248 + 28 + 527);
    expect(stacked.height).toBe(stacked.contentBottom + 64 + 220);
  });
});
