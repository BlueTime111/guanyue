jest.mock('expo-image-manipulator', () => ({ FlipType: { Horizontal: 'horizontal', Vertical: 'vertical' } }));

import { minimalJpeg } from '@/images/pixels';
import { readJpegOrientation, sizeAfterOrientation } from '@/images/exif';
import { masterActions } from '@/images/orient';
import { storedPixelSize } from '@/images/pixels';

function exifApp1(orientation: number): Uint8Array {
  const tiff = new Uint8Array(26);
  tiff[0] = 0x49;
  tiff[1] = 0x49;
  tiff[2] = 0x2a;
  tiff[4] = 8;
  tiff[8] = 1;
  tiff[10] = 0x12;
  tiff[11] = 0x01;
  tiff[12] = 3;
  tiff[14] = 1;
  tiff[18] = orientation;
  const payloadLength = 6 + tiff.length;
  const segment = new Uint8Array(4 + payloadLength);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  const length = payloadLength + 2;
  segment[2] = (length >> 8) & 0xff;
  segment[3] = length & 0xff;
  segment.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4);
  segment.set(tiff, 10);
  return segment;
}

function withOrientation(jpeg: Uint8Array, orientation: number): Uint8Array {
  const exif = exifApp1(orientation);
  const out = new Uint8Array(jpeg.length + exif.length);
  out[0] = 0xff;
  out[1] = 0xd8;
  out.set(exif, 2);
  out.set(jpeg.subarray(2), 2 + exif.length);
  return out;
}

describe('EXIF 转正后的宽高', () => {
  it('IMG-A03 方向 6 写入转正后的尺寸，不用传感器横图宽高', () => {
    const sensor = withOrientation(minimalJpeg(4000, 3000), 6);
    expect(readJpegOrientation(sensor)).toBe(6);
    expect(sizeAfterOrientation(4000, 3000, 6)).toEqual({ width: 3000, height: 4000 });
    const plan = masterActions({ width: 4000, height: 3000, orientation: 6, platform: 'android' });
    expect(plan.actions[0]).toEqual({ rotate: 90 });
    expect(plan.output).toEqual({ width: 1440, height: 1920 });
    const upright = minimalJpeg(1440, 1920);
    expect(storedPixelSize({ width: 1440, height: 1920 }, upright)).toEqual({ width: 1440, height: 1920 });
    expect(storedPixelSize({ width: 4000, height: 3000 }, upright)).toEqual({ width: 1440, height: 1920 });
  });

  it('IMG-A04 方向 8 同样对调宽高', () => {
    const sensor = withOrientation(minimalJpeg(4032, 3024), 8);
    expect(readJpegOrientation(sensor)).toBe(8);
    expect(sizeAfterOrientation(4032, 3024, 8)).toEqual({ width: 3024, height: 4032 });
    const plan = masterActions({ width: 4032, height: 3024, orientation: 8, platform: 'android' });
    expect(plan.actions[0]).toEqual({ rotate: 270 });
    expect(plan.output.height).toBeGreaterThan(plan.output.width);
    const upright = minimalJpeg(plan.output.width, plan.output.height);
    expect(storedPixelSize({ width: 4032, height: 3024 }, upright)).toEqual(plan.output);
  });
});
