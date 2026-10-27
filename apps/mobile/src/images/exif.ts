/** 去掉 JPEG 里的 EXIF（APP1 / Exif），GPS 在这段里，一起去掉。其他段保留。 */
export function stripJpegExif(input: Uint8Array): Uint8Array {
  if (input.length < 2 || input[0] !== 0xff || input[1] !== 0xd8) return input.slice();
  const chunks: Uint8Array[] = [input.subarray(0, 2)];
  let offset = 2;
  while (offset < input.length) {
    if (input[offset] !== 0xff) {
      chunks.push(input.subarray(offset));
      break;
    }
    const marker = input[offset + 1];
    if (marker === undefined) break;
    if (marker === 0xda) {
      chunks.push(input.subarray(offset));
      break;
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(input.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    if (offset + 4 > input.length) {
      chunks.push(input.subarray(offset));
      break;
    }
    const length = (input[offset + 2]! << 8) | input[offset + 3]!;
    const end = offset + 2 + length;
    if (length < 2 || end > input.length) {
      chunks.push(input.subarray(offset));
      break;
    }
    const payload = input.subarray(offset + 4, end);
    const exif =
      marker === 0xe1 &&
      payload.length >= 6 &&
      payload[0] === 0x45 &&
      payload[1] === 0x78 &&
      payload[2] === 0x69 &&
      payload[3] === 0x66 &&
      payload[4] === 0x00 &&
      payload[5] === 0x00;
    if (!exif) chunks.push(input.subarray(offset, end));
    offset = end;
  }
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(size);
  let written = 0;
  for (const chunk of chunks) {
    out.set(chunk, written);
    written += chunk.length;
  }
  return out;
}

function u16(bytes: Uint8Array, offset: number, little: boolean): number {
  const a = bytes[offset] ?? 0;
  const b = bytes[offset + 1] ?? 0;
  return little ? a | (b << 8) : (a << 8) | b;
}

function u32(bytes: Uint8Array, offset: number, little: boolean): number {
  const a = bytes[offset] ?? 0;
  const b = bytes[offset + 1] ?? 0;
  const c = bytes[offset + 2] ?? 0;
  const d = bytes[offset + 3] ?? 0;
  return little ? a | (b << 8) | (c << 16) | (d << 24) : (a << 24) | (b << 16) | (c << 8) | d;
}

function orientationInExif(payload: Uint8Array): number | null {
  if (payload.length < 14) return null;
  if (payload[0] !== 0x45 || payload[1] !== 0x78 || payload[2] !== 0x69 || payload[3] !== 0x66 || payload[4] !== 0 || payload[5] !== 0) return null;
  const tiff = payload.subarray(6);
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  const big = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!little && !big) return null;
  if (u16(tiff, 2, little) !== 42) return null;
  const ifd = u32(tiff, 4, little);
  if (ifd + 2 > tiff.length) return null;
  const count = u16(tiff, ifd, little);
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(tiff, entry, little) !== 0x0112) continue;
    if (u16(tiff, entry + 2, little) !== 3) return null;
    const value = u16(tiff, entry + 8, little);
    return value >= 1 && value <= 8 ? value : 1;
  }
  return null;
}

/** JPEG APP1 里的 Orientation。没有就当 1（不用转）。 */
export function readJpegOrientation(bytes: Uint8Array): number {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) return 1;
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xda || marker === 0xd9) return 1;
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    if (length < 2 || offset + 2 + length > bytes.length) return 1;
    if (marker === 0xe1) {
      const orientation = orientationInExif(bytes.subarray(offset + 4, offset + 2 + length));
      if (orientation) return orientation;
    }
    offset += 2 + length;
  }
  return 1;
}

/** 方向 5/6/7/8 会把传感器宽高对调。1–4 不换。 */
export function sizeAfterOrientation(width: number, height: number, orientation: number): { width: number; height: number } {
  if (orientation >= 5 && orientation <= 8) return { width: height, height: width };
  return { width, height };
}
