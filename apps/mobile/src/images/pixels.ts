/** 落库宽高以最终 JPEG 的 SOF 为准。选图时的原始宽高不参与。 */
export function storedPixelSize(manipulated: { width: number; height: number }, finalJpeg: Uint8Array): { width: number; height: number } {
  const measured = jpegPixelSize(finalJpeg);
  if (measured) return measured;
  if (manipulated.width > 0 && manipulated.height > 0) return { width: Math.round(manipulated.width), height: Math.round(manipulated.height) };
  return { width: 16, height: 9 };
}

/** 从 PNG IHDR 读出宽高。不是 PNG 就返回 null。 */
export function pngPixelSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let index = 0; index < signature.length; index += 1) {
    if (bytes[index] !== signature[index]) return null;
  }
  if (bytes[12] !== 73 || bytes[13] !== 72 || bytes[14] !== 68 || bytes[15] !== 82) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

/** JPEG 看 SOF，PNG 看 IHDR。两种都不是就不是可恢复的插图。 */
export function imagePixelSize(bytes: Uint8Array): { width: number; height: number } | null {
  return jpegPixelSize(bytes) ?? pngPixelSize(bytes);
}

/** 从 JPEG SOF 读出宽高。读不到就不是可恢复的插图。 */
export function jpegPixelSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let index = 2;
  while (index + 3 < bytes.length) {
    if (bytes[index] !== 0xff) return null;
    while (index < bytes.length && bytes[index] === 0xff) index += 1;
    if (index >= bytes.length) return null;
    const marker = bytes[index] ?? 0;
    index += 1;
    if (marker === 0xd9 || marker === 0xda) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (index + 1 >= bytes.length) return null;
    const length = ((bytes[index] ?? 0) << 8) | (bytes[index + 1] ?? 0);
    if (length < 2 || index + length > bytes.length) return null;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (length < 7) return null;
      const height = ((bytes[index + 3] ?? 0) << 8) | (bytes[index + 4] ?? 0);
      const width = ((bytes[index + 5] ?? 0) << 8) | (bytes[index + 6] ?? 0);
      if (width > 0 && height > 0) return { width, height };
      return null;
    }
    index += length;
  }
  return null;
}

/** 测试和尺寸校验用的最小 JPEG，只有 SOF，没有扫描数据。 */
export function minimalJpeg(width: number, height: number): Uint8Array {
  return Uint8Array.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
}
