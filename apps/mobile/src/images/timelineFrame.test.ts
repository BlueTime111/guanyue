const mockRoundToNearestPixel = jest.fn((value: number) => Math.round(value));

jest.mock('react-native', () => ({
  PixelRatio: {
    roundToNearestPixel: (value: number) => mockRoundToNearestPixel(value),
  },
}));

import { ASPECT_MIN, clampAspect } from '@guanyue/shared';

import { SHARE_IMAGE_WIDTH_PX, SHARE_SLOT_MAX_HEIGHT_PX, entryImageAspect, shareSlotHeight } from '@/image';

import { readFileSync } from 'fs';
import { join } from 'path';

import { TIMELINE_ASPECT_MIN, containFractions, containPixels, frameHeight, roundDevicePx, timelineFrameAspect, timelineSideMat, timelineSideMatFraction } from './timelineFrame';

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

  it('contain 只盖住图本身：9:19.5 左右留白，横图上下留白，铺满时没有留白', () => {
    const tall = containFractions(900 / 1950, TIMELINE_ASPECT_MIN);
    expect(tall.top).toBe(0);
    expect(tall.height).toBe(1);
    expect(tall.left).toBeCloseTo(timelineSideMatFraction(900 / 1950));
    expect(tall.width).toBeCloseTo(1 - tall.left * 2);
    const wide = containFractions(16 / 9, 9 / 16);
    expect(wide.left).toBe(0);
    expect(wide.width).toBe(1);
    expect(wide.height).toBeCloseTo((9 / 16) / (16 / 9));
    expect(wide.top).toBeCloseTo((1 - wide.height) / 2);
    const full = containFractions(1, 1);
    expect(full).toEqual({ left: 0, top: 0, width: 1, height: 1 });
  });

  it('白底用取整后的 dp，左右或上下相加正好等于框，不留 1px 缝', () => {
    const side = containPixels(900 / 1950, 331, 414);
    expect(Number.isInteger(side.left)).toBe(true);
    expect(Number.isInteger(side.width)).toBe(true);
    expect(side.top).toBe(0);
    expect(side.height).toBe(414);
    expect(side.left).toBeGreaterThan(0);
    expect(side.left + side.width).toBeLessThan(331);
    expect(Math.abs(331 - (side.left + side.width) - side.left)).toBeLessThanOrEqual(1);
    const bars = containPixels(16 / 9, 331, 414);
    expect(bars.left).toBe(0);
    expect(bars.width).toBe(331);
    expect(bars.top).toBeGreaterThan(0);
    expect(Math.abs(414 - (bars.top + bars.height) - bars.top)).toBeLessThanOrEqual(1);
  });

  it('图框宽高和白底矩形都用 PixelRatio.roundToNearestPixel', () => {
    mockRoundToNearestPixel.mockClear();
    mockRoundToNearestPixel.mockImplementation((value: number) => Math.round(value * 2) / 2);
    expect(roundDevicePx(10.2)).toBe(10);
    expect(mockRoundToNearestPixel).toHaveBeenCalledWith(10.2);
    const frame = readFileSync(join(__dirname, 'frame.tsx'), 'utf8');
    const timeline = readFileSync(join(__dirname, '../components/TimelineImages.tsx'), 'utf8');
    expect(frame).toContain('roundDevicePx(event.nativeEvent.layout.width)');
    expect(frame).toContain('roundDevicePx(event.nativeEvent.layout.height)');
    expect(timeline).toContain('roundDevicePx(event.nativeEvent.layout.width)');
    expect(timeline).toContain('roundDevicePx(event.nativeEvent.layout.height)');
    expect(frame).not.toContain('Math.round(event.nativeEvent.layout.width)');
    expect(timeline).not.toContain('Math.round(event.nativeEvent.layout.width)');
    mockRoundToNearestPixel.mockImplementation((value: number) => Math.round(value));
  });

  it('白底矩形用 PixelRatio.roundToNearestPixel', () => {
    mockRoundToNearestPixel.mockImplementation((value: number) => Math.round(value));
    const integer = containPixels(0.792, 100, 100);
    expect(integer.left).toBe(10);
    mockRoundToNearestPixel.mockImplementation((value: number) => Math.round(value * 2) / 2);
    const device = containPixels(0.792, 100, 100);
    expect(mockRoundToNearestPixel).toHaveBeenCalled();
    expect(device.left).toBe(10.5);
    expect(device.left).not.toBe(integer.left);
    mockRoundToNearestPixel.mockImplementation((value: number) => Math.round(value));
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
