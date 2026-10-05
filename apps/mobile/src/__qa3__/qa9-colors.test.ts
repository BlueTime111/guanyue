/* eslint-disable @typescript-eslint/no-require-imports */
// vc4 颜色审计（Leon：「很多按钮是白的看不清」）。
// 1) 主题单一来源：只有 theme/Theme.tsx 读系统深浅色；页面不写死颜色、不用 NativeWind className / dark:。
// 2) SPEC §1.1 前景/背景配对的对比度 ≥ 4.5（两套配色）。
// 3) 渲染：系统深色/浅色 × ThemeProvider forced 浅/深，主按钮、Chip、次按钮的文字颜色都跟着「App 主题」走，且不会出现浅底白字。
// 4) 原生：AppTheme 必须关掉厂商强制深色（android:forceDarkAllowed=false）。vc4 没有 → 此条现在失败，作为修复 PR 的回归门槛。
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { createElement } from 'react';

let mockSystem: 'light' | 'dark' = 'light';
jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: any) => {
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    return h(name, { ...props, style }, props.children);
  };
  return {
    Text: host('Text'), View: host('View'), Pressable: host('Pressable'), Modal: host('Modal'),
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    AppState: { addEventListener: () => ({ remove() {} }) },
    StyleSheet: { create: (s: any) => s, absoluteFill: {}, flatten: (s: any) => s },
    Platform: { OS: 'android', select: (o: any) => o.android ?? o.default },
    PixelRatio: { getFontScale: () => 1 },
    useWindowDimensions: () => ({ width: 393, height: 852, fontScale: 1, scale: 3 }),
    useColorScheme: () => mockSystem,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (p: any) => h('Icon', p) };
});
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = process.cwd(); // apps/mobile
const SRC = join(ROOT, 'src');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== '__qa3__' && name !== 'node_modules') walk(p, out); }
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
const files = walk(SRC);
const rel = (p: string) => relative(SRC, p);
const isDev = (p: string) => rel(p).startsWith('app/dev/') || rel(p).startsWith('dev/');

function lum(hex: string): number {
  const m = hex.replace('#', '');
  const full = m.length === 3 ? m.split('').map((c) => c + c).join('') : m.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('qa9 主题单一来源 / 无写死颜色（静态）', () => {
  it('只有 theme/Theme.tsx 读 useColorScheme / Appearance（dev 页除外）', () => {
    const bad = files.filter((f) => !isDev(f) && rel(f) !== 'theme/Theme.tsx' && /\buseColorScheme\b|\bAppearance\b/.test(readFileSync(f, 'utf8')));
    expect(bad.map(rel)).toEqual([]);
  });
  it('页面/组件里没有写死的颜色字面量（色值只在 theme/palette.ts）', () => {
    const hits: string[] = [];
    for (const f of files) {
      if (isDev(f) || rel(f) === 'theme/palette.ts') continue;
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/boxShadow/.test(line)) return; // Ticket 阴影（web）
        if (/['"`]#[0-9A-Fa-f]{3,8}\b|['"`](white|black)['"`]|rgba?\(/.test(line)) hits.push(`${rel(f)}:${i + 1}`);
      });
    }
    expect(hits).toEqual([]);
  });
  it('不用 NativeWind className / dark: / text-white / bg-white（它们跟随另一个配色来源）', () => {
    const hits = files.filter((f) => /className=|\bdark:|text-white|bg-white/.test(readFileSync(f, 'utf8'))).map(rel);
    expect(hits).toEqual([]);
  });
  it('白色 token 只出现在 SPEC 规定的深底上：accentInk/dangerInk(浅色)=#FFFFFF，toastFg(深色)=#FFFFFF', () => {
    const { lightPalette, darkPalette } = require('@/theme/palette');
    const whites = (p: any) => Object.entries(p).filter(([, v]) => /^#fff(fff)?$/i.test(String(v))).map(([k]) => k).sort();
    expect(whites(lightPalette)).toEqual(['accentInk', 'dangerInk']);
    expect(whites(darkPalette)).toEqual(['toastFg']);
  });
});

describe('qa9 配色对比度（SPEC §1.1/§1.2）', () => {
  const pairs: [string, string][] = [
    ['accentInk', 'accent'], ['accentInk', 'accentPress'], ['dangerInk', 'danger'], ['dangerInk', 'dangerPress'],
    ['text', 'bg'], ['text', 'card'], ['text', 'surface2'], ['text2', 'surface'], ['text2', 'bg'],
    ['accent', 'bg'], ['accent', 'surface'], ['toastFg', 'surface3'], ['placeholder', 'surface'],
  ];
  for (const scheme of ['light', 'dark'] as const) {
    for (const [fg, bg] of pairs) {
      it(`${scheme}: ${fg} on ${bg} ≥ 4.5`, () => {
        const p = require('@/theme/palette').paletteFor(scheme);
        expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

type Hit = { text: string; color: string; bg: string | undefined };
function collect(tree: any): Hit[] {
  const hits: Hit[] = [];
  const visit = (node: any, bg: string | undefined, color: string | undefined) => {
    if (!node || typeof node === 'string') return;
    const style = Object.assign({}, ...([] as any[]).concat(node.props?.style ?? []));
    const nbg = style.backgroundColor ?? bg;
    const ncolor = node.type === 'Text' ? style.color ?? color : color;
    if (node.type === 'Text') {
      const text = (node.children ?? []).filter((c: any) => typeof c === 'string').join('');
      if (text) hits.push({ text, color: ncolor, bg: nbg });
    }
    if (node.type === 'Icon') hits.push({ text: `icon:${node.props.name}`, color: node.props.color, bg: nbg });
    (node.children ?? []).forEach((c: any) => visit(c, nbg, ncolor));
  };
  ([] as any[]).concat(tree.toJSON()).forEach((n) => visit(n, undefined, undefined));
  return hits;
}

describe('qa9 渲染：文字颜色跟 App 主题走，浅底无白字', () => {
  const { ThemeProvider } = require('@/theme/Theme');
  const { PrimaryButton, QuietButton, Chip } = require('@/components/ui');
  const { paletteFor } = require('@/theme/palette');
  const cases: { system: 'light' | 'dark'; forced: 'light' | 'dark' | null; expect: 'light' | 'dark' }[] = [
    { system: 'light', forced: null, expect: 'light' },
    { system: 'dark', forced: null, expect: 'dark' },
    { system: 'dark', forced: 'light', expect: 'light' }, // 系统深 / App 浅
    { system: 'light', forced: 'dark', expect: 'dark' }, // 系统浅 / App 深
  ];
  for (const c of cases) {
    it(`系统 ${c.system} · forced ${c.forced ?? '无'} → 全部按 ${c.expect} 配色`, () => {
      mockSystem = c.system;
      const p = paletteFor(c.expect);
      let tree: any;
      act(() => {
        tree = TR.create(createElement(ThemeProvider, { forced: c.forced },
          createElement(PrimaryButton, { label: '保存记录', icon: 'check', onPress() {} }),
          createElement(PrimaryButton, { label: '删除', danger: true, onPress() {} }),
          createElement(QuietButton, { label: '取消', onPress() {} }),
          createElement(Chip, { label: '漫画', selected: true, onPress() {} }),
          createElement(Chip, { label: '电影', selected: false, onPress() {} })));
      });
      const hits = collect(tree);
      const byText = Object.fromEntries(hits.map((h) => [h.text, h]));
      expect(byText['保存记录']).toMatchObject({ color: p.accentInk, bg: p.accent });
      expect(byText['icon:check']).toMatchObject({ color: p.accentInk, bg: p.accent });
      expect(byText['删除']).toMatchObject({ color: p.dangerInk, bg: p.danger });
      expect(byText['取消'].color).toBe(p.text);
      expect(byText['漫画']).toMatchObject({ color: p.accentInk, bg: p.accent });
      expect(byText['电影']).toMatchObject({ color: p.text2, bg: p.surface });
      for (const h of hits) {
        expect(h.color).toBeDefined(); // 没有颜色 = 落到安卓主题默认字色（深色下是白）
        if (h.bg && /^#/.test(h.bg)) {
          expect({ ...h, ratio: Number(contrast(h.color, h.bg).toFixed(2)) }).toEqual(expect.objectContaining({ ratio: expect.any(Number) }));
          expect(contrast(h.color, h.bg)).toBeGreaterThanOrEqual(4.5);
          if (lum(h.bg) > 0.4) expect(h.color.toUpperCase()).not.toMatch(/^#F{3}(F{3})?$/);
        }
      }
      act(() => tree.unmount());
    });
  }
});

describe('qa9 原生：关闭厂商强制深色', () => {
  it('app.json 有 config plugin 把 AppTheme 的 android:forceDarkAllowed 设为 false（vc4 未设置 → 当前失败）', () => {
    const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')).expo;
    const plugins: any[] = app.plugins ?? [];
    const local = plugins.map((x) => (Array.isArray(x) ? x[0] : x)).filter((x: string) => x.startsWith('.'));
    const sources = local.map((p: string) => {
      const base = join(ROOT, p);
      const cand = [base, `${base}.js`, `${base}.ts`, join(base, 'index.js')].find((x) => existsSync(x) && statSync(x).isFile());
      return cand ? readFileSync(cand, 'utf8') : '';
    });
    const inline = JSON.stringify(app.android ?? {});
    expect(sources.some((s: string) => /forceDarkAllowed[\s\S]{0,80}false/.test(s)) || /forceDarkAllowed"?:\s*false/.test(inline)).toBe(true);
  });
  const apk = process.env.QA_APK;
  (apk ? it : it.skip)('（设置 QA_APK 时）APK 的 style/AppTheme 含 forceDarkAllowed(0x0101058c)=false', () => {
    const { execFileSync } = require('child_process');
    const aapt2 = process.env.AAPT2 ?? '/home/box/sdk/android/build-tools/36.0.0/aapt2';
    const out: string = execFileSync(aapt2, ['dump', 'resources', apk!], { maxBuffer: 1 << 28 }).toString();
    const block = out.split(/\n(?=\s+resource 0x)/).find((b) => / style\/AppTheme\n/.test(b + '\n') || / style\/AppTheme$/m.test(b.split('\n')[0]));
    expect(block).toBeDefined();
    expect(block!).toMatch(/0x0101058c=(false|0)|forceDarkAllowed\(0x0101058c\)=false/);
  });
});
