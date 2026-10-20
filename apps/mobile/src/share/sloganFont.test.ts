import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Resvg } from '@resvg/resvg-js';

const FONT = join(process.cwd(), 'assets/fonts/NotoSerifSC-Regular.otf');
const FALLBACK = '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf';

function cmapFormat4(data: Buffer): Set<number> {
  const tableCount = data.readUInt16BE(4);
  let cmapOffset = 0;
  for (let index = 0; index < tableCount; index += 1) {
    const at = 12 + index * 16;
    if (data.toString('latin1', at, at + 4) === 'cmap') cmapOffset = data.readUInt32BE(at + 8);
  }
  const subtables = data.readUInt16BE(cmapOffset + 2);
  let format4 = 0;
  for (let index = 0; index < subtables; index += 1) {
    const at = cmapOffset + 4 + index * 8;
    const platform = data.readUInt16BE(at);
    const encoding = data.readUInt16BE(at + 2);
    const offset = data.readUInt32BE(at + 4);
    if (platform === 3 && encoding === 1) format4 = cmapOffset + offset;
  }
  const segCount = data.readUInt16BE(format4 + 6) / 2;
  const endStart = format4 + 14;
  const startStart = endStart + segCount * 2 + 2;
  const glyphs = new Set<number>();
  for (let index = 0; index < segCount; index += 1) {
    const end = data.readUInt16BE(endStart + index * 2);
    const start = data.readUInt16BE(startStart + index * 2);
    if (start === 0xffff) continue;
    for (let code = start; code <= end; code += 1) glyphs.add(code);
  }
  return glyphs;
}

function ink(fontFile: string, text: string): number {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="80"><rect width="320" height="80" fill="#fff"/><text x="8" y="58" font-size="48" fill="#111" font-family="serif">${text}</text></svg>`;
  const png = new Resvg(svg, { font: { fontFiles: [fontFile], loadSystemFonts: false, defaultFontFamily: 'serif' } }).render();
  const pixels = png.pixels;
  let dark = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    if ((pixels[index] ?? 255) < 200) dark += 1;
  }
  return dark;
}

describe('分享落款字形', () => {
  const glyphs = cmapFormat4(readFileSync(FONT));

  it('随包的思源宋体含拾和忆，并且覆盖全部基本区汉字', () => {
    expect(glyphs.has('拾'.codePointAt(0)!)).toBe(true);
    expect(glyphs.has('忆'.codePointAt(0)!)).toBe(true);
    expect(glyphs.has('回'.codePointAt(0)!)).toBe(true);
    expect(glyphs.has('首'.codePointAt(0)!)).toBe(true);
    let missing = 0;
    for (let code = 0x4e00; code < 0xa000; code += 1) if (!glyphs.has(code)) missing += 1;
    expect(missing).toBe(0);
    expect(glyphs.has('😀'.codePointAt(0)!)).toBe(false);
  });

  it('落款不绑子集字体，缺字走系统 sans-serif', () => {
    const source = readFileSync(join(process.cwd(), 'src/share/ShareTicket.tsx'), 'utf8');
    const start = source.indexOf('const brandText');
    const brand = source.slice(start, source.indexOf('return (', start));
    expect(brand).toContain("fontFamily: 'sans-serif'");
    expect(brand).not.toContain('GySerif');
    expect(brand).not.toContain('SERIF');
  });

  it('随包字体和系统黑体回退都能画出拾忆，不是方框空字', () => {
    const shipped = ink(FONT, '拾忆');
    const fallback = ink(FALLBACK, '拾忆');
    expect(shipped).toBeGreaterThan(80);
    expect(fallback).toBeGreaterThan(80);
  });
});
