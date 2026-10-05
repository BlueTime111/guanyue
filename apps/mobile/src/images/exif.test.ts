import { stripJpegExif } from './exif';

function segment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  const out = new Uint8Array(2 + length);
  out[0] = 0xff;
  out[1] = marker;
  out[2] = (length >> 8) & 0xff;
  out[3] = length & 0xff;
  out.set(payload, 4);
  return out;
}

function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

describe('去掉 JPEG EXIF', () => {
  it('删掉含 GPS 的 EXIF 段，JFIF 和图像数据还在', () => {
    const exif = segment(0xe1, bytesOf('Exif\u0000\u0000GPSLatitude'));
    const jfif = segment(0xe0, bytesOf('JFIF\u0000'));
    const sos = new Uint8Array([0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9]);
    const jpeg = new Uint8Array(2 + exif.length + jfif.length + sos.length);
    jpeg.set([0xff, 0xd8], 0);
    jpeg.set(exif, 2);
    jpeg.set(jfif, 2 + exif.length);
    jpeg.set(sos, 2 + exif.length + jfif.length);

    const stripped = stripJpegExif(jpeg);
    const text = new TextDecoder().decode(stripped);
    expect(text).not.toContain('Exif');
    expect(text).not.toContain('GPS');
    expect(text).toContain('JFIF');
    expect(stripped[0]).toBe(0xff);
    expect(stripped[1]).toBe(0xd8);
    expect(stripped[stripped.length - 2]).toBe(0xff);
    expect(stripped[stripped.length - 1]).toBe(0xd9);
  });

  it('没有 EXIF 的 JPEG 原样返回', () => {
    const plain = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9]);
    expect(Array.from(stripJpegExif(plain))).toEqual(Array.from(plain));
  });
});
