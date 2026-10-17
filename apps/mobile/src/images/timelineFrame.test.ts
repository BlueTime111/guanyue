import { ASPECT_MIN, clampAspect } from '@guanyue/shared';

import { SHARE_IMAGE_WIDTH_PX, SHARE_SLOT_MAX_HEIGHT_PX, entryImageAspect, shareSlotHeight } from '@/image';

import { TIMELINE_ASPECT_MIN, frameHeight, timelineFrameAspect, timelineSideMat, timelineSideMatFraction } from './timelineFrame';

const COL = 296;

describe('时间线图框高度', () => {
  it('阈值是命名常量 0.8', () => {
    expect(TIMELINE_ASPECT_MIN).toBe(0.8);
    expect(ASPECT_MIN).toBe(0.4);
  });

  it.each([
    ['16:9', 16 / 9, false],
    ['4:3', 4 / 3, false],
    ['1:1', 1, false],
    ['4:5', 0.8, false],
    ['3:4', 3 / 4, true],
    ['9:19.5', 9 / 19.5, true],
  ])('%s 的 frameHeight = 列宽 / max(r, 0.8)', (_name, r, mat) => {
    expect(frameHeight(COL, r)).toBeCloseTo(COL / Math.max(r, TIMELINE_ASPECT_MIN));
    expect(timelineFrameAspect(r)).toBeCloseTo(Math.max(r, TIMELINE_ASPECT_MIN));
    expect(timelineSideMat(r)).toBe(mat);
  });

  it('r = 0.8 两侧连续，4:5 铺满整宽没有留白', () => {
    const at = frameHeight(COL, 0.8);
    expect(at).toBeCloseTo(COL / 0.8);
    expect(frameHeight(COL, 0.8 - 1e-9)).toBeCloseTo(at);
    expect(Math.abs(frameHeight(COL, 0.8 + 1e-6) - at)).toBeLessThan(0.01);
    expect(timelineSideMat(0.8)).toBe(false);
    expect(timelineSideMatFraction(0.8)).toBe(0);
    expect(timelineSideMat(0.8 - 1e-9)).toBe(true);
  });

  it('3:4 收到 4:5，左右各约 3.1% 留白', () => {
    expect(timelineFrameAspect(3 / 4)).toBeCloseTo(0.8);
    expect(frameHeight(COL, 3 / 4)).toBeCloseTo(COL / 0.8);
    expect(timelineSideMatFraction(3 / 4)).toBeCloseTo((1 - 0.75 / 0.8) / 2);
  });

  it('9:19.5 长截图框高是列宽 / 0.8，详情和分享仍按 0.4', () => {
    const r = 9 / 19.5;
    expect(frameHeight(COL, r)).toBeCloseTo(COL / 0.8);
    expect(entryImageAspect(9, 19.5)).toBeCloseTo(r);
    expect(clampAspect(9, 19.5)).toBeCloseTo(r);
    expect(shareSlotHeight(9, 19.5)).toBe(Math.round(SHARE_IMAGE_WIDTH_PX / r));
    expect(shareSlotHeight(1, 4)).toBe(SHARE_SLOT_MAX_HEIGHT_PX);
    expect(entryImageAspect(1, 4)).toBe(0.4);
  });
});
