import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('expo-image-manipulator', () => ({ FlipType: { Horizontal: 'horizontal', Vertical: 'vertical' } }));

import { minimalJpeg } from '@/images/pixels';
import { readJpegOrientation } from '@/images/exif';
import { orientationActions, singleSideResize, sizeAfterSingleSideResize } from '@/images/orient';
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
  it('IMG-A02 方向 6 和 8 不再旋转；按解码后的像素单边缩放，比例不变', () => {
    const sensor6 = withOrientation(minimalJpeg(4000, 3000), 6);
    const sensor8 = withOrientation(minimalJpeg(4032, 3024), 8);
    expect(readJpegOrientation(sensor6)).toBe(6);
    expect(readJpegOrientation(sensor8)).toBe(8);
    expect(orientationActions()).toEqual([]);

    const orient = readFileSync(join(process.cwd(), 'src/images/orient.ts'), 'utf8');
    const pick = readFileSync(join(process.cwd(), 'src/images/pick.ts'), 'utf8');
    expect(orient).not.toContain('rotate');
    expect(orient).not.toContain('flip');
    expect(pick).not.toContain('rotate');
    expect(pick).not.toContain('flip');
    expect(pick).not.toContain('manipulateAsync');
    expect(pick.match(/ImageManipulator\.manipulate\(/g)).toEqual(['ImageManipulator.manipulate(']);
    expect(pick.match(/renderAsync\(\)/g)).toHaveLength(1);
    expect(pick).toContain('context.resize(bounds.resize)');
    expect(pick).toContain('saveAsync({ compress: IMAGE_JPEG_QUALITY, format: SaveFormat.JPEG })');
    expect(pick).toContain('singleSideResize');

    // 方向 6：解码器已经把 4000×3000 转成 3000×4000。只缩高，不放大、不拉变形。
    const portrait = singleSideResize(3000, 4000);
    expect(portrait).toEqual({ resize: { height: 1920 } });
    expect(portrait && Object.keys(portrait.resize)).toEqual(['height']);
    const portraitSize = sizeAfterSingleSideResize(3000, 4000);
    expect(portraitSize).toEqual({ width: 1440, height: 1920 });
    expect(portraitSize.width / portraitSize.height).toBeCloseTo(3000 / 4000, 5);

    // 方向 8 同样是竖图。传感器 4032×3024 转正后是 3024×4032。
    const turned = sizeAfterSingleSideResize(3024, 4032);
    expect(turned.height).toBe(1920);
    expect(turned.width / turned.height).toBeCloseTo(3024 / 4032, 5);
    expect(singleSideResize(3024, 4032)).toEqual({ resize: { height: 1920 } });

    const landscape = singleSideResize(4000, 3000);
    expect(landscape).toEqual({ resize: { width: 1920 } });
    expect(landscape && Object.keys(landscape.resize)).toEqual(['width']);
    expect(sizeAfterSingleSideResize(4000, 3000)).toEqual({ width: 1920, height: 1440 });

    expect(singleSideResize(800, 600)).toBeNull();
    expect(sizeAfterSingleSideResize(800, 600)).toEqual({ width: 800, height: 600 });

    const upright = minimalJpeg(portraitSize.width, portraitSize.height);
    expect(storedPixelSize({ width: portraitSize.width, height: portraitSize.height }, upright)).toEqual(portraitSize);
    expect(storedPixelSize({ width: 4000, height: 3000 }, upright)).toEqual(portraitSize);
  });
});
