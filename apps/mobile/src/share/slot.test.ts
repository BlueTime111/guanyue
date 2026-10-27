import { SHARE_CANVAS_WIDTH_PX, shareSlotHeight } from '@/image';
import { shareCanvasMetrics } from '@/share/canvas';

function minimalPng(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const chunk = Buffer.alloc(12 + ihdr.length);
  chunk.writeUInt32BE(ihdr.length, 0);
  chunk.write('IHDR', 4);
  ihdr.copy(chunk, 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk]);
}

function pngIHDR(png: Buffer): { width: number; height: number } {
  expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

describe('分享槽高度', () => {
  it('IMG-A05 横图不设下限，r≥0.4 时高为 round(936/r)，r<0.4 为 2340，未知按 16:9 为 527，画布按实际高度累加', () => {
    expect(shareSlotHeight(2000, 1000)).toBe(468);
    expect(shareSlotHeight(900, 1600)).toBe(1664);
    expect(shareSlotHeight(1600, 900)).toBe(527);
    expect(shareSlotHeight(1080, 2400)).toBe(2080);
    const empty = shareCanvasMetrics({ titleLines: 1, bodyLines: 0, fullInApp: false, imageHeights: [] });
    const stacked = shareCanvasMetrics({ titleLines: 1, bodyLines: 0, fullInApp: false, imageHeights: [468, 1248, 527] });
    expect(stacked.contentBottom - empty.contentBottom).toBe(40 + 468 + 28 + 1248 + 28 + 527);
    expect(stacked.height).toBe(stacked.contentBottom + 64 + 220 + 32);
    const one = shareCanvasMetrics({ titleLines: 1, bodyLines: 1, fullInApp: false, imageHeights: [shareSlotHeight(1600, 900)] });
    expect(one.height).toBe(1535);
    expect(pngIHDR(minimalPng(SHARE_CANVAS_WIDTH_PX, one.height))).toEqual({ width: 1080, height: 1535 });
    const long = shareCanvasMetrics({ titleLines: 1, bodyLines: 8, fullInApp: true, imageHeights: [527, 527, 527] });
    expect(long.height).toBe(3265);
    expect(pngIHDR(minimalPng(SHARE_CANVAS_WIDTH_PX, long.height))).toEqual({ width: 1080, height: 3265 });
    expect(shareSlotHeight(1080, 2400)).toBeLessThanOrEqual(2340);
    expect(shareSlotHeight(640, 1920)).toBe(2340);
  });
});
