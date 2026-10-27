import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { inflateSync } from 'zlib';

import { BOOT_CAPTION_GAP, splashMarkSize, SPLASH_MARK_SOURCE, SPLASH_MARK_WIDTH } from './splashMark';

const ROOT = join(__dirname, '../..');

function pngSize(buf: Buffer) {
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  const type = buf.subarray(12, 16).toString('ascii');
  expect(type).toBe('IHDR');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bitDepth: buf[24], colorType: buf[25] };
}

/** 解开非隔行 RGBA PNG，返回每像素 [r,g,b,a]。 */
function rgbaPixels(buf: Buffer) {
  const { width, height, bitDepth, colorType } = pngSize(buf);
  expect(bitDepth).toBe(8);
  expect(colorType).toBe(6);
  const idats: Buffer[] = [];
  let offset = 8;
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IDAT') idats.push(data);
    if (type === 'IEND') break;
    offset += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idats));
  const bpp = 4;
  const stride = width * bpp;
  const pixels: Array<[number, number, number, number]> = [];
  let src = 0;
  const prev = Buffer.alloc(stride);
  const row = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    raw.copy(row, 0, src, src + stride);
    src += stride;
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? row[i - bpp]! : 0;
      const up = prev[i]!;
      const ul = i >= bpp ? prev[i - bpp]! : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = Math.floor((left + up) / 2);
      else if (filter === 4) {
        const p = left + up - ul;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - ul);
        add = pa <= pb && pa <= pc ? left : pb <= pc ? up : ul;
      }
      row[i] = (row[i]! + add) & 255;
    }
    row.copy(prev);
    for (let x = 0; x < width; x++) {
      const i = x * bpp;
      pixels.push([row[i]!, row[i + 1]!, row[i + 2]!, row[i + 3]!]);
    }
  }
  return pixels;
}

describe('深色冷启动不闪白（P5-8）', () => {
  it('expo-splash-screen 用回框，浅色纸底、深色墨底，版本号保持不变', () => {
    const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
      expo: {
        version: string;
        userInterfaceStyle?: string;
        android?: { versionCode?: number };
        plugins: Array<string | [string, Record<string, unknown>]>;
      };
    };
    expect(app.expo.version).toBe('0.1.0');
    expect(app.expo.android?.versionCode).toBe(18);
    expect(app.expo.userInterfaceStyle).toBe('automatic');
    const splash = app.expo.plugins.find(
      (plugin): plugin is [string, Record<string, unknown>] => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
    );
    expect(splash).toBeTruthy();
    const config = splash![1];
    expect(config.backgroundColor).toBe('#F4EFE4');
    expect(config.image).toBe('./assets/images/splash-icon.png');
    expect(config.imageWidth).toBe(132);
    expect(config.resizeMode).toBe('contain');
    expect(config.dark).toEqual({
      backgroundColor: '#232E28',
      image: './assets/images/splash-icon-dark.png',
    });
    expect(app.expo.plugins.some((plugin) => plugin === 'expo-notifications' || (Array.isArray(plugin) && plugin[0] === 'expo-notifications'))).toBe(false);
  });

  it('浅色回框是苔绿，深色回框是纸色，两张同画布', () => {
    const light = readFileSync(join(ROOT, 'assets/images/splash-icon.png'));
    const dark = readFileSync(join(ROOT, 'assets/images/splash-icon-dark.png'));
    const size = { width: 1024, height: 1024, bitDepth: 8, colorType: 6 };
    expect(pngSize(light)).toEqual(size);
    expect(pngSize(dark)).toEqual(size);
    const lightPx = rgbaPixels(light);
    const darkPx = rgbaPixels(dark);
    const count = (pixels: Array<[number, number, number, number]>, rgb: [number, number, number]) =>
      pixels.filter(([r, g, b, a]) => a === 255 && r === rgb[0] && g === rgb[1] && b === rgb[2]).length;
    expect(count(lightPx, [0x3f, 0x6b, 0x4f])).toBeGreaterThan(20000);
    expect(count(darkPx, [0xf4, 0xef, 0xe4])).toBeGreaterThan(20000);
    expect(createHash('sha256').update(light).digest('hex')).toBe('23a30a17ee22723f381bf7a91c9458865bad1afa2dd56be6c4b1474199a17da8');
    expect(createHash('sha256').update(dark).digest('hex')).toBe('8e66c54554a67f0f27195030a2a14ec46ef97352adfac6d3f61bd10619486402');
    const bounds = (pixels: Array<[number, number, number, number]>) => {
      let minX = size.width;
      let minY = size.height;
      let maxX = -1;
      let maxY = -1;
      pixels.forEach(([r, g, b, a], i) => {
        if (a < 128) return;
        const x = i % size.width;
        const y = Math.floor(i / size.width);
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      });
      return { minX, minY, maxX, maxY };
    };
    const mark = { minX: 162, minY: 162, maxX: 861, maxY: 861 };
    expect(bounds(lightPx)).toEqual(mark);
    expect(bounds(darkPx)).toEqual(mark);
  });

  it('加载页用 flex 把启动图居中，说明文字不封顶也不把标志顶偏', () => {
    const layout = readFileSync(join(ROOT, 'src/app/_layout.tsx'), 'utf8');
    const boot = layout.slice(layout.indexOf('function Boot'), layout.indexOf('function InjectedFault'));
    expect(boot).toContain('字号规则的例外');
    expect(boot).toContain('splash-icon-dark.png');
    expect(boot).toContain('splash-icon.png');
    expect(boot).toContain("scheme === 'dark'");
    expect(boot).toContain('backgroundColor: palette.bg');
    expect(boot).toContain('color: palette.text3');
    expect(boot).toContain('StyleSheet.absoluteFill');
    expect(boot).toContain("justifyContent: 'center'");
    expect(boot).toContain("alignItems: 'center'");
    expect(boot).toContain("top: '100%'");
    expect(boot).toContain('marginTop: BOOT_CAPTION_GAP');
    expect(boot).toContain('numberOfLines={1}');
    expect(boot).toContain('useType(13)');
    expect(boot).toContain('accessibilityLabel="回首"');
    expect(boot).not.toContain('票根');
    expect(boot).not.toContain('手账');
    expect(boot).toContain('fadeDuration={0}');
    expect(boot).toContain('onLoad={onImageLoad}');
    expect(boot).toContain('onError={onImageError}');
    expect(boot).not.toContain('maxFontSizeMultiplier');
    expect(boot).not.toContain('useWindowDimensions');
    expect(boot).not.toContain('onLayout');
    expect(boot).not.toContain('useSafeAreaInsets');
    expect(boot).not.toContain('SafeAreaView');
    expect(boot).not.toContain('正在打开观阅');
    expect(layout).toContain('正在打开…');
    expect(layout).not.toContain('正在打开观阅');
    expect(layout).toContain('hideSplash.armTimeout()');
    expect(layout).toContain('return () => hideSplash.disarm()');
    expect(layout).toContain('onImageLoad={hideSplash.onLoad}');
    expect(layout).toContain('onImageError={hideSplash.onError}');
    expect(layout).toContain('onContent={hideSplash.onContent}');
    expect(layout).toContain('onFailure={hideSplash.onFailure}');
    const chrome = layout.slice(layout.indexOf('function Chrome'), layout.indexOf('function Seed'));
    expect(chrome).toContain('onContent()');
    const errorScreen = layout.slice(layout.indexOf('function DbErrorScreen'), layout.indexOf('class DbErrorBoundary'));
    expect(errorScreen).toContain('onFailure()');
    expect(layout).not.toContain('if (ready) void SplashScreen.hideAsync()');
    const lightPng = pngSize(readFileSync(join(ROOT, 'assets/images/splash-icon.png')));
    const darkPng = pngSize(readFileSync(join(ROOT, 'assets/images/splash-icon-dark.png')));
    expect(SPLASH_MARK_SOURCE).toEqual({ width: lightPng.width, height: lightPng.height });
    expect({ width: darkPng.width, height: darkPng.height }).toEqual(SPLASH_MARK_SOURCE);
    expect(splashMarkSize()).toEqual({
      width: SPLASH_MARK_WIDTH,
      height: (SPLASH_MARK_WIDTH * SPLASH_MARK_SOURCE.height) / SPLASH_MARK_SOURCE.width,
    });
    expect(BOOT_CAPTION_GAP).toBe(16);
  });

  it('数据库出错页用 palette 的 bg / text / text-2，不写死浅色', () => {
    const layout = readFileSync(join(ROOT, 'src/app/_layout.tsx'), 'utf8');
    const theme = readFileSync(join(ROOT, 'src/theme/Theme.tsx'), 'utf8');
    const screen = layout.slice(layout.indexOf('function DbErrorScreen'), layout.indexOf('class DbErrorBoundary'));
    expect(screen).toContain('useTheme()');
    expect(screen).toContain('backgroundColor: palette.bg');
    expect(screen).toContain('color: palette.text');
    expect(screen).toContain('color: palette.text2');
    expect(screen).toContain('数据升级失败');
    expect(screen).toContain('本地数据库打不开');
    expect(screen).not.toContain('#F6F4EE');
    expect(screen).not.toContain('#232E28');
    expect(screen).not.toContain('#5E5A50');
    expect(theme).toContain('schemeOrSystem(null, system)');
    expect(layout).not.toMatch(/#F6F4EE|#232E28|#5E5A50/);
  });
});
