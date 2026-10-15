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
  it('expo-splash-screen 深色底与「观阅」图，浅色配置和版本号保持不变', () => {
    const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
      expo: {
        version: string;
        userInterfaceStyle?: string;
        android?: { versionCode?: number };
        plugins: Array<string | [string, Record<string, unknown>]>;
      };
    };
    expect(app.expo.version).toBe('0.1.0');
    expect(app.expo.android?.versionCode).toBe(14);
    expect(app.expo.userInterfaceStyle).toBe('automatic');
    const splash = app.expo.plugins.find(
      (plugin): plugin is [string, Record<string, unknown>] => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
    );
    expect(splash).toBeTruthy();
    const config = splash![1];
    expect(config.backgroundColor).toBe('#F6F4EE');
    expect(config.image).toBe('./assets/images/splash-icon.png');
    expect(config.imageWidth).toBe(132);
    expect(config.dark).toEqual({
      backgroundColor: '#121519',
      image: './assets/images/splash-icon-dark.png',
    });
  });

  it('浅色和深色「观阅」同画布同位，字色分别是 accent #345E48 / #86BC9A', () => {
    const light = readFileSync(join(ROOT, 'assets/images/splash-icon.png'));
    const dark = readFileSync(join(ROOT, 'assets/images/splash-icon-dark.png'));
    const size = { width: 526, height: 259, bitDepth: 8, colorType: 6 };
    expect(pngSize(light)).toEqual(size);
    expect(pngSize(dark)).toEqual(size);
    const lightPx = rgbaPixels(light);
    const darkPx = rgbaPixels(dark);
    expect(darkPx).toHaveLength(lightPx.length);
    let ink = 0;
    let minX = size.width;
    let minY = size.height;
    let maxX = -1;
    let maxY = -1;
    for (let i = 0; i < lightPx.length; i++) {
      const [lr, lg, lb, la] = lightPx[i]!;
      const [dr, dg, db, da] = darkPx[i]!;
      expect(da).toBe(la);
      if (la === 0) {
        expect([lr, lg, lb]).toEqual([0, 0, 0]);
        expect([dr, dg, db]).toEqual([0, 0, 0]);
        continue;
      }
      ink += 1;
      expect([lr, lg, lb]).toEqual([0x34, 0x5e, 0x48]);
      expect([dr, dg, db]).toEqual([0x86, 0xbc, 0x9a]);
      const x = i % size.width;
      const y = Math.floor(i / size.width);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const inkW = maxX - minX + 1;
    const inkH = maxY - minY + 1;
    expect(ink).toBeGreaterThan(1000);
    expect(inkW).toBeGreaterThan(inkH);
    const onScreenW = (132 * inkW) / size.width;
    const onScreenH = (132 * inkH) / size.width;
    expect(onScreenW).toBeGreaterThanOrEqual(120);
    expect(onScreenW).toBeLessThanOrEqual(140);
    expect(onScreenW).toBeCloseTo(130, 0);
    expect(onScreenH).toBeCloseTo(63, 0);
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
