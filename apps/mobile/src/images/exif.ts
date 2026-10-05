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
