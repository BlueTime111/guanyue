/* eslint-disable @typescript-eslint/no-require-imports */
// qa12 — 按钮规格裁定（PR #9 440e026 起）：
//  - 中号按钮（确认框）：取消 = QuietButton 15/600，确认 = PrimaryButton compact 15/700；两者都是 左右 18、圆角 14、minHeight 44（不写死 height）。
//  - 大号主按钮：minHeight 52、16。
//  - 加载中显示文字的只有两个：保存记录 →「正在保存…」；替换并恢复 →「正在恢复…」（busyLabel）。
//    其余只转圈，原文字/图标留在布局里（opacity 0）所以宽度不变，转圈绝对定位叠在上面。
//  - 读屏：有 busyLabel 念 busyLabel；删除确认用 a11yBusyLabel「正在删除」（屏幕上没有字）；其他念原文字，并标 accessibilityState.busy。
import { readFileSync } from 'fs';
import { join } from 'path';

const layoutEnv: { width: number; scheme: 'light' | 'dark'; fontScale: number } = { width: 393, scheme: 'light', fontScale: 1 };
const mockRN: any = {};
jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  const Pressable = React.forwardRef((props: any, ref: any) => {
    const isFn = typeof props.style === 'function';
    const style = isFn ? props.style({ pressed: false }) : props.style;
    const children = typeof props.children === 'function' ? props.children({ pressed: false }) : props.children;
    return h('Pressable', { ...props, style, ref }, children);
  });
  const listeners = { remove() {} };
  Object.assign(mockRN, {
    View: host('View'), Text: host('Text'), ScrollView: host('ScrollView'), ActivityIndicator: host('ActivityIndicator'),
    Modal: (p: any) => (p.visible ? h('Modal', p, p.children) : null), Pressable,
    Platform: { OS: 'android', Version: 35, select: (o: any) => (o.android ?? o.native ?? o.default) },
    StyleSheet: { create: (s: any) => s, flatten: (s: any) => (Array.isArray(s) ? Object.assign({}, ...s.flat(Infinity).filter(Boolean)) : s ?? {}), hairlineWidth: 1, absoluteFill: {} },
    PixelRatio: { get: () => 3, getFontScale: () => layoutEnv.fontScale, roundToNearestPixel: (n: number) => n },
    Dimensions: { get: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    BackHandler: { addEventListener: () => listeners },
    useColorScheme: () => layoutEnv.scheme,
    useWindowDimensions: () => ({ width: layoutEnv.width, height: 852, scale: 3, fontScale: 1 }),
  });
  return mockRN;
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 32, bottom: 48, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (p: any) => h('Icon', p) };
});
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));

const { createElement } = require('react');
const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const { ThemeProvider } = require('@/theme/Theme');
const ui = require('@/components/ui');

function render(el: any) {
  let tree: any;
  act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, el));
  });
  return tree;
}
const flat = (s: any): any => mockRN.StyleSheet.flatten(s) ?? {};
const textOf = (n: any) => ([] as unknown[]).concat(n.props.children).filter((c) => typeof c === 'string').join('');
const buttons = (t: any) => t.root.findAll((n: any) => n.type === 'Pressable' && n.props.accessibilityRole === 'button');
const texts = (n: any) => n.findAll((x: any) => x.type === 'Text');
const visibleTexts = (n: any) => texts(n).filter((x: any) => flat(x.props.style).opacity !== 0).map(textOf).filter(Boolean);
const noop = () => {};

function contrast(fg: string, bg: string): number {
  const lum = (hex: string) => {
    const body = hex.replace('#', '');
    const channels = [0, 2, 4].map((index) => parseInt(body.slice(index, index + 2), 16) / 255)
      .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
  };
  const [hi, lo] = [lum(fg), lum(bg)].sort((left, right) => right - left);
  return (hi! + 0.05) / (lo! + 0.05);
}

function renderScheme(scheme: 'light' | 'dark', el: any) {
  let tree: any;
  act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: scheme }, el));
  });
  return tree;
}

function expectMedium(btn: any) {
  const s = flat(btn.props.style);
  expect(s).toMatchObject({ minHeight: 44, paddingHorizontal: 18, borderRadius: 14 });
  expect(s.height).toBeUndefined();
}

describe('qa12 按钮规格', () => {
  it('QuietButton（取消）：15/600、左右 18、圆角 14、minHeight 44、无固定 height', () => {
    const t = render(createElement(ui.QuietButton, { label: '取消', onPress: noop }));
    const [b] = buttons(t);
    expectMedium(b);
    const label = texts(b).find((x: any) => textOf(x) === '取消');
    expect(flat(label.props.style)).toMatchObject({ fontSize: 15, fontWeight: '600' });
  });

  it('PrimaryButton compact（确认）：15/700、左右 18、圆角 14、minHeight 44', () => {
    const t = render(createElement(ui.PrimaryButton, { compact: true, label: '确定', onPress: noop }));
    const [b] = buttons(t);
    expectMedium(b);
    const label = texts(b).find((x: any) => textOf(x) === '确定');
    expect(flat(label.props.style)).toMatchObject({ fontSize: 15, fontWeight: '700' });
  });

  it('PrimaryButton 大号：minHeight 52、16/700、无固定 height', () => {
    const t = render(createElement(ui.PrimaryButton, { label: '创建作品', onPress: noop }));
    const [b] = buttons(t);
    const s = flat(b.props.style);
    expect(s.minHeight).toBe(52);
    expect(s.height).toBeUndefined();
    expect(flat(texts(b)[0].props.style)).toMatchObject({ fontSize: 16, fontWeight: '700' });
  });

  for (const danger of [false, true]) {
    it(`Dialog${danger ? '（danger）' : ''}：取消 600、确认 700，两个都是中号规格`, () => {
      const t = render(createElement(ui.Dialog, { visible: true, title: 't', cancelLabel: '取消', confirmLabel: danger ? '删除' : '放弃', danger, onCancel: noop, onConfirm: noop }));
      const bs = buttons(t);
      expect(bs).toHaveLength(2);
      const [cancel, confirm] = bs;
      expectMedium(cancel);
      expectMedium(confirm);
      expect(flat(texts(cancel)[0].props.style)).toMatchObject({ fontSize: 15, fontWeight: '600' });
      expect(flat(texts(confirm)[0].props.style)).toMatchObject({ fontSize: 15, fontWeight: '700' });
    });
  }

  it('加载中（确认框「删除」）：屏幕上没有文字，读屏念「正在删除」；原文字留在布局里（opacity 0），转圈绝对定位', () => {
    const props = { visible: true, title: 't', cancelLabel: '取消', confirmLabel: '删除', danger: true, a11yBusyLabel: '正在删除', onCancel: noop, onConfirm: noop };
    const idle = buttons(render(createElement(ui.Dialog, { ...props, busy: false })))[1];
    const busy = buttons(render(createElement(ui.Dialog, { ...props, busy: true })))[1];
    const spinners = busy.findAll((n: any) => n.type === 'ActivityIndicator');
    expect(spinners).toHaveLength(1);
    let overlay = spinners[0].parent;
    while (overlay && overlay.type !== 'View') overlay = overlay.parent;
    expect(flat(overlay.props.style)).toMatchObject({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
    expect(visibleTexts(busy)).toEqual([]);
    expect(busy.props.accessibilityLabel).toBe('正在删除');
    expect(busy.props.accessibilityState).toMatchObject({ busy: true });
    const idleLabel = texts(idle).find((x: any) => textOf(x) === '删除');
    const busyLabel = texts(busy).find((x: any) => textOf(x) === '删除');
    expect(busyLabel).toBeDefined();
    const { opacity, ...rest } = flat(busyLabel.props.style);
    expect(opacity).toBe(0);
    const { opacity: o2, ...idleRest } = flat(idleLabel.props.style);
    expect(o2 ?? 1).toBe(1);
    expect(rest).toEqual(idleRest);
    expect(flat(busy.props.style)).toMatchObject({ minHeight: 44, paddingHorizontal: 18 });
  });

  it('加载中（「替换并恢复」）：显示「正在恢复…」，读屏念同一句', () => {
    const t = render(createElement(ui.Dialog, {
      visible: true,
      title: '用这份备份恢复？',
      cancelLabel: '取消',
      confirmLabel: '替换并恢复',
      danger: true,
      busy: true,
      busyLabel: '正在恢复…',
      onCancel: noop,
      onConfirm: noop,
    }));
    const confirm = buttons(t)[1];
    expect(visibleTexts(confirm)).toEqual(['正在恢复…']);
    expect(confirm.props.accessibilityLabel).toBe('正在恢复…');
    expect(confirm.props.accessibilityState).toMatchObject({ busy: true });
    expect(confirm.findAll((n: any) => n.type === 'ActivityIndicator')).toHaveLength(1);
  });

  it('保存中（大号「创建作品」带图标）：只转圈；图标和文字都留在布局里 opacity 0', () => {
    const t = render(createElement(ui.PrimaryButton, { label: '创建作品', icon: 'check', busy: true, onPress: noop }));
    const [b] = buttons(t);
    expect(b.findAll((n: any) => n.type === 'ActivityIndicator')).toHaveLength(1);
    expect(visibleTexts(b)).toEqual([]);
    const icon = b.find((n: any) => n.type === 'Icon');
    expect(flat(icon.props.style).opacity).toBe(0);
    expect(texts(b).map(textOf)).toContain('创建作品');
    expect(b.props.accessibilityLabel).toBe('创建作品');
    expect(b.props.accessibilityState).toMatchObject({ busy: true });
  });

  it('保存中（「保存记录」）：转圈 + 文字「正在保存…」，图标让位给转圈', () => {
    const t = render(createElement(ui.PrimaryButton, { label: '保存记录', icon: 'check', busy: true, busyLabel: '正在保存…', onPress: noop }));
    const [b] = buttons(t);
    const sp = b.findAll((n: any) => n.type === 'ActivityIndicator');
    expect(sp).toHaveLength(1);
    expect(sp[0].props.size).toBe(20);
    expect(sp[0].props.color).toBe('#FFFFFF');
    let par = sp[0].parent;
    while (par && par.type !== 'View' && par.type !== 'Pressable') par = par.parent;
    expect(par.type).toBe('Pressable');
    expect(visibleTexts(b)).toEqual(['正在保存…']);
    expect(b.props.accessibilityLabel).toBe('正在保存…');
    expect(b.props.accessibilityState).toMatchObject({ busy: true });
    expect(b.findAll((n: any) => n.type === 'Icon')).toHaveLength(0);
  });

  it('按钮内转圈跟按钮文字同色，和按钮底色的对比度至少 3:1', () => {
    const { lightPalette, darkPalette } = require('@/theme/palette');
    const cases = [
      { scheme: 'light' as const, palette: lightPalette, label: '保存记录', busyLabel: '正在保存…', danger: false, ink: lightPalette.accentInk, bg: lightPalette.accent },
      { scheme: 'dark' as const, palette: darkPalette, label: '保存记录', busyLabel: '正在保存…', danger: false, ink: darkPalette.accentInk, bg: darkPalette.accent },
      { scheme: 'light' as const, palette: lightPalette, label: '替换并恢复', busyLabel: '正在恢复…', danger: true, ink: lightPalette.dangerInk, bg: lightPalette.danger },
      { scheme: 'dark' as const, palette: darkPalette, label: '替换并恢复', busyLabel: '正在恢复…', danger: true, ink: darkPalette.dangerInk, bg: darkPalette.danger },
    ];
    for (const item of cases) {
      const button = buttons(renderScheme(item.scheme, createElement(ui.PrimaryButton, {
        label: item.label,
        danger: item.danger,
        busy: true,
        busyLabel: item.busyLabel,
        onPress: noop,
      })))[0];
      const spinner = button.findAll((node: any) => node.type === 'ActivityIndicator')[0];
      const label = texts(button).find((node: any) => textOf(node) === item.busyLabel);
      expect(spinner.props.color).toBe(item.ink);
      expect(spinner.props.color).toBe(flat(label.props.style).color);
      expect(flat(button.props.style).backgroundColor).toBe(item.bg);
      expect(contrast(spinner.props.color, item.bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it('不带文字的转圈也是 20dp', () => {
    const button = buttons(render(createElement(ui.PrimaryButton, { label: '创建作品', busy: true, onPress: noop })))[0];
    const spinner = button.findAll((node: any) => node.type === 'ActivityIndicator')[0];
    expect(spinner.props.size).toBe(20);
  });

  it('源码：保存记录和替换并恢复才带 busyLabel，两处删除确认只给读屏「正在删除」', () => {
    const SRC = join(process.cwd(), 'src');
    const rf = readFileSync(join(SRC, 'screens/RecordForm.tsx'), 'utf8');
    expect(rf).toMatch(/<PrimaryButton label="保存记录"[^>]*busy=\{busy\}[^>]*busyLabel="正在保存…"/);
    const settings = readFileSync(join(SRC, 'app/settings.tsx'), 'utf8');
    expect(settings).toContain('confirmLabel="替换并恢复"');
    expect(settings).toContain('busyLabel="正在恢复…"');
    const detail = readFileSync(join(SRC, 'app/work/[id]/index.tsx'), 'utf8');
    expect(detail.match(/a11yBusyLabel="正在删除"/g)).toHaveLength(2);
    expect(detail).not.toContain('busyLabel=');
    for (const f of ['screens/WorkForm.tsx', 'app/settings.tsx', 'app/work/[id]/index.tsx']) {
      expect(readFileSync(join(SRC, f), 'utf8')).not.toContain('保存记录');
    }
  });

  it('加载中的按钮标 accessibilityState busy 和 disabled，并且 disabled，避免连点', () => {
    const primary = buttons(render(createElement(ui.PrimaryButton, { label: '创建作品', busy: true, onPress: noop })))[0];
    expect(primary.props.disabled).toBe(true);
    expect(primary.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    const dialog = buttons(render(createElement(ui.Dialog, {
      visible: true, title: 't', cancelLabel: '取消', confirmLabel: '删除', busy: true, a11yBusyLabel: '正在删除', onCancel: noop, onConfirm: noop,
    })));
    for (const button of dialog) {
      expect(button.props.disabled).toBe(true);
      expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    }
  });

  it('菜单、操作表、单选行都顶对齐第一行，行高按字号表', () => {
    const { firstLineIconOffset } = require('@/theme/scale');
    expect(firstLineIconOffset(20, 18, 1)).toBe(1);
    expect(firstLineIconOffset(20, 18, 2)).toBe(11);
    expect(firstLineIconOffset(24, 18, 1)).toBe(3);
    expect(firstLineIconOffset(24, 18, 2)).toBe(15);
    expect(firstLineIconOffset(24, 20, 1)).toBe(2);
    expect(firstLineIconOffset(24, 20, 2)).toBe(14);

    const item = { label: '数据与备份', icon: 'db', onPress: noop };
    const menu = render(createElement(ui.AnchoredMenu, {
      visible: true, anchor: { x: 16, y: 80, width: 200, height: 48 }, onClose: noop, items: [item],
    }));
    const sheet = render(createElement(ui.ActionSheet, {
      visible: true, caption: '更多', onClose: noop, items: [item],
    }));
    const radio = render(createElement(ui.RadioRow, { label: '最近记录', hint: '新的在前', selected: false, onPress: noop }));
    const menuRow = buttons(menu).find((button: any) => texts(button).some((node: any) => textOf(node) === '数据与备份'));
    const sheetRow = buttons(sheet).find((button: any) => texts(button).some((node: any) => textOf(node) === '数据与备份'));
    const radioRow = radio.root.findAll((node: any) => node.type === 'Pressable' && node.props.accessibilityRole === 'radio')[0];
    for (const row of [menuRow, sheetRow, radioRow]) {
      const style = flat(row.props.style);
      expect(style.alignItems).toBe('flex-start');
      expect(style.justifyContent).toBeUndefined();
    }
    expect(flat(menuRow.props.style)).toMatchObject({ minHeight: 48, paddingVertical: 12 });
    expect(flat(sheetRow.props.style)).toMatchObject({ minHeight: 52, paddingVertical: 14 });
    expect(flat(radioRow.props.style)).toMatchObject({ minHeight: 52, paddingVertical: 14 });

    const menuLabel = texts(menuRow).find((node: any) => textOf(node) === '数据与备份');
    const sheetLabel = texts(sheetRow).find((node: any) => textOf(node) === '数据与备份');
    const radioLabel = texts(radioRow).find((node: any) => textOf(node) === '最近记录');
    expect(menuLabel.props.style).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '400', marginTop: 2 });
    expect(sheetLabel.props.style).toMatchObject({ fontSize: 15, lineHeight: 24, fontWeight: '600' });
    expect(radioLabel.props.style).toMatchObject({ fontSize: 16, lineHeight: 24 });
    expect(menuLabel.props.numberOfLines).toBeUndefined();
    expect(sheetLabel.props.numberOfLines).toBeUndefined();
    expect(radioLabel.props.numberOfLines).toBeUndefined();
    for (const label of [menuLabel, sheetLabel, radioLabel]) {
      expect(label.props.ellipsizeMode).toBeUndefined();
    }
    expect(flat(menuRow.props.style).height).toBeUndefined();
    expect(flat(sheetRow.props.style).height).toBeUndefined();
    expect(flat(radioRow.props.style).height).toBeUndefined();

    const menuIcon = menuRow.findAll((node: any) => node.type === 'Icon' && node.props.size === 18)[0];
    const sheetIcon = sheetRow.findAll((node: any) => node.type === 'Icon' && node.props.size === 18)[0];
    const radioMark = radioRow.findAll((node: any) => node.type === 'View' && flat(node.props.style).width === 20)[0];
    // 菜单图标从文字顶部再偏 1，文字自己还有上边距 2，所以 marginTop 是 3。
    expect(flat(menuIcon.props.style).marginTop).toBe(2 + firstLineIconOffset(20, 18, 1));
    expect(flat(sheetIcon.props.style).marginTop).toBe(3);
    expect(flat(radioMark.props.style).marginTop).toBe(2);

    const srcRoot = join(process.cwd(), 'src');
    for (const file of ['app/index.tsx', 'app/timeline.tsx']) {
      expect(readFileSync(join(srcRoot, file), 'utf8')).toContain('<RadioRow');
    }
  });

  it('2× 字号时图标仍按第一行偏移，传给 Text 的行高不叠乘', () => {
    const { FontScaleProvider, firstLineIconOffset } = require('@/theme/scale');
    const item = { label: '数据与备份', icon: 'db', onPress: noop };
    const wrap = (node: any) => createElement(FontScaleProvider, { forced: 2 }, node);
    const menu = render(wrap(createElement(ui.AnchoredMenu, {
      visible: true, anchor: { x: 16, y: 80, width: 200, height: 48 }, onClose: noop, items: [item],
    })));
    const sheet = render(wrap(createElement(ui.ActionSheet, {
      visible: true, caption: '更多', onClose: noop, items: [item],
    })));
    const radio = render(wrap(createElement(ui.RadioRow, { label: '最近记录', selected: true, onPress: noop })));
    const menuIcon = menu.root.findAll((n: any) => n.type === 'Icon' && n.props.size === 18)[0];
    const menuLabel = texts(menu.root).find((node: any) => textOf(node) === '数据与备份');
    const sheetIcon = sheet.root.findAll((n: any) => n.type === 'Icon' && n.props.size === 18)[0];
    const sheetLabel = texts(sheet.root).find((node: any) => textOf(node) === '数据与备份');
    const radioRow = radio.root.findAll((node: any) => node.type === 'Pressable' && node.props.accessibilityRole === 'radio')[0];
    const radioMark = radioRow.findAll((node: any) => node.type === 'View' && flat(node.props.style).width === 20)[0];
    const radioLabel = texts(radioRow).find((node: any) => textOf(node) === '最近记录');
    expect(firstLineIconOffset(20, 18, 2)).toBe(11);
    expect(flat(menuIcon.props.style).marginTop).toBe(2 + 11);
    expect(menuLabel.props.style.lineHeight).toBe(20);
    expect(menuLabel.props.style.marginTop).toBe(2);
    expect(sheetLabel.props.style.lineHeight).toBe(24);
    expect(flat(sheetIcon.props.style).marginTop).toBe(15);
    expect(radioLabel.props.style.lineHeight).toBe(24);
    expect(flat(radioMark.props.style).marginTop).toBe(14);
  });

  it('Android 用 onTextLayout 的第一行高度修正图标，iOS 仍用倍数公式', () => {
    const { firstLineIconOffset, firstLineIconOffsetFromRendered, nextMeasuredLineHeight, resolvedFirstLineOffset } = require('@/theme/scale');
    expect(firstLineIconOffsetFromRendered(34, 18)).toBe(8);
    expect(firstLineIconOffsetFromRendered(36, 18)).toBe(9);
    expect(firstLineIconOffsetFromRendered(36, 20)).toBe(8);
    expect(resolvedFirstLineOffset('ios', 8, 11)).toBe(11);
    expect(resolvedFirstLineOffset('android', null, 11)).toBe(11);
    expect(resolvedFirstLineOffset('android', 8, 11)).toBe(8);
    expect(nextMeasuredLineHeight(null, 40, 40.2)).toBeNull();
    expect(nextMeasuredLineHeight(null, 40, 34)).toBe(34);
    expect(nextMeasuredLineHeight(34, 40, 36)).toBe(34);
    expect(nextMeasuredLineHeight(34, 40, 36, true)).toBe(36);
    expect(nextMeasuredLineHeight(34, 40, 34.2, true)).toBe(34);
    const centerDelta = (textTop: number, lineHeight: number, iconTop: number, iconSize: number) =>
      Math.abs(textTop + lineHeight / 2 - (iconTop + iconSize / 2));
    // 2× 首帧：20sp 公式按 40、实测约 34，中心差 3；24sp 公式按 48、实测约 36，中心差 6。
    expect(centerDelta(2, 34, 2 + firstLineIconOffset(20, 18, 2), 18)).toBeLessThanOrEqual(6);
    expect(centerDelta(0, 36, firstLineIconOffset(24, 18, 2), 18)).toBeLessThanOrEqual(6);
    expect(centerDelta(2, 34, 2 + firstLineIconOffsetFromRendered(34, 18), 18)).toBeLessThanOrEqual(1);
    expect(centerDelta(0, 36, firstLineIconOffsetFromRendered(36, 18), 18)).toBeLessThanOrEqual(1);
    expect(centerDelta(0, 36, firstLineIconOffsetFromRendered(36, 20), 20)).toBeLessThanOrEqual(1);

    const item = { label: '数据与备份', icon: 'db', onPress: noop };
    const menu = render(createElement(ui.AnchoredMenu, {
      visible: true, anchor: { x: 16, y: 80, width: 200, height: 48 }, onClose: noop, items: [item],
    }));
    const sheet = render(createElement(ui.ActionSheet, {
      visible: true, caption: '更多', onClose: noop, items: [item],
    }));
    const radio = render(createElement(ui.RadioRow, { label: '最近记录', selected: false, onPress: noop }));
    const menuLabel = texts(menu.root).find((node: any) => textOf(node) === '数据与备份');
    const sheetLabel = texts(sheet.root).find((node: any) => textOf(node) === '数据与备份');
    const radioLabel = texts(radio.root).find((node: any) => textOf(node) === '最近记录');
    act(() => {
      menuLabel.props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
      sheetLabel.props.onTextLayout({ nativeEvent: { lines: [{ height: 36 }] } });
      radioLabel.props.onTextLayout({ nativeEvent: { lines: [{ height: 36 }] } });
    });
    const menuIcon = menu.root.findAll((node: any) => node.type === 'Icon' && node.props.size === 18)[0];
    const sheetIcon = sheet.root.findAll((node: any) => node.type === 'Icon' && node.props.size === 18)[0];
    const radioRow = radio.root.findAll((node: any) => node.type === 'Pressable' && node.props.accessibilityRole === 'radio')[0];
    const radioMark = radioRow.findAll((node: any) => node.type === 'View' && flat(node.props.style).width === 20)[0];
    expect(flat(menuIcon.props.style).marginTop).toBe(2 + 8);
    expect(flat(sheetIcon.props.style).marginTop).toBe(9);
    expect(flat(radioMark.props.style).marginTop).toBe(8);
  });

  it('原生文字不叠乘', () => {
    const { FontScaleProvider, useType } = require('@/theme/scale');
    function Probe() {
      const type = useType(16, 26);
      return createElement('Text', { style: { fontSize: type.fontSize, lineHeight: type.lineHeight } }, 'probe');
    }
    const tree = render(createElement(FontScaleProvider, { forced: 2 }, createElement(Probe)));
    const probe = tree.root.findAll((node: any) => node.type === 'Text' && textOf(node) === 'probe')[0];
    expect(probe.props.style.fontSize).toBe(16);
    expect(probe.props.style.lineHeight).toBe(26);
  });

  it('字号、宽度、深浅色变化后重新测量图标，值不变不循环', () => {
    const { FontScaleProvider } = require('@/theme/scale');
    const item = { label: '数据与备份', icon: 'db', onPress: noop };
    layoutEnv.width = 393;
    layoutEnv.scheme = 'light';
    layoutEnv.fontScale = 1;
    const el = () =>
      createElement(
        ThemeProvider,
        { forced: layoutEnv.scheme },
        createElement(
          FontScaleProvider,
          { forced: layoutEnv.fontScale },
          createElement(ui.AnchoredMenu, {
            visible: true,
            anchor: { x: 16, y: 80, width: 200, height: 48 },
            onClose: noop,
            items: [item],
          }),
        ),
      );
    let tree: any;
    act(() => {
      tree = TR.create(el());
    });
    const label = () => texts(tree.root).find((node: any) => textOf(node) === '数据与备份');
    const icon = () => tree.root.findAll((node: any) => node.type === 'Icon' && node.props.size === 18)[0];
    const top = () => flat(icon().props.style).marginTop;
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
    });
    expect(top()).toBe(2 + 8);
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 40 }] } });
    });
    expect(top()).toBe(2 + 8);
    layoutEnv.width = 320;
    act(() => {
      tree.update(el());
    });
    expect(top()).toBe(2 + 1);
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
    });
    expect(top()).toBe(2 + 8);
    layoutEnv.width = 280;
    act(() => {
      tree.update(el());
    });
    expect(top()).toBe(2 + 1);
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 30 }] } });
    });
    expect(top()).toBe(2 + 6);
    layoutEnv.scheme = 'dark';
    act(() => {
      tree.update(el());
    });
    expect(top()).toBe(2 + 1);
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 36 }] } });
    });
    expect(top()).toBe(2 + 9);
    layoutEnv.fontScale = 2;
    act(() => {
      tree.update(el());
    });
    expect(top()).toBe(2 + 11);
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 34.2 }] } });
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
    });
    expect(top()).toBe(2 + 8);
    act(() => {
      tree.unmount();
    });
    layoutEnv.width = 393;
    layoutEnv.scheme = 'light';
    layoutEnv.fontScale = 1;
  });

  it('布局事件先于字号到达、旧事件晚到，都不留下旧的行高', () => {
    const { FontScaleProvider } = require('@/theme/scale');
    const item = { label: '数据与备份', icon: 'db', onPress: noop };
    layoutEnv.width = 393;
    layoutEnv.scheme = 'light';
    layoutEnv.fontScale = 1;
    const el = () =>
      createElement(
        ThemeProvider,
        { forced: layoutEnv.scheme },
        createElement(
          FontScaleProvider,
          { forced: layoutEnv.fontScale },
          createElement(ui.AnchoredMenu, {
            visible: true,
            anchor: { x: 16, y: 80, width: 200, height: 48 },
            onClose: noop,
            items: [item],
          }),
        ),
      );
    let tree: any;
    act(() => {
      tree = TR.create(el());
    });
    const label = () => texts(tree.root).find((node: any) => textOf(node) === '数据与备份');
    const icon = () => tree.root.findAll((node: any) => node.type === 'Icon' && node.props.size === 18)[0];
    const top = () => flat(icon().props.style).marginTop;
    const formula = (scale: number) => 2 + (20 * scale - 18) / 2;
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
    });
    expect(top()).toBe(2 + 8);
    const early = label().props.onTextLayout;
    layoutEnv.fontScale = 2;
    act(() => {
      early({ nativeEvent: { lines: [{ height: 34 }] } });
      tree.update(el());
    });
    expect(top()).toBe(formula(2));
    const late = early;
    act(() => {
      late({ nativeEvent: { lines: [{ height: 34 }] } });
    });
    expect(top()).toBe(formula(2));
    act(() => {
      label().props.onTextLayout({ nativeEvent: { lines: [{ height: 36 }] } });
    });
    expect(top()).toBe(2 + 9);
    act(() => {
      tree.unmount();
    });
    layoutEnv.width = 393;
    layoutEnv.scheme = 'light';
    layoutEnv.fontScale = 1;
  });

  it('深浅色变化后原生不再派发相同行高，测量文字换 key 重挂载后才能重新量到', () => {
    const { FontScaleProvider } = require('@/theme/scale');
    const item = { label: '数据与备份', icon: 'db', onPress: noop };
    layoutEnv.width = 393;
    layoutEnv.scheme = 'light';
    layoutEnv.fontScale = 1;
    const el = (node: any) =>
      createElement(ThemeProvider, { forced: layoutEnv.scheme }, createElement(FontScaleProvider, { forced: layoutEnv.fontScale }, node));
    let menu: any;
    let sheet: any;
    let radio: any;
    act(() => {
      menu = TR.create(el(createElement(ui.AnchoredMenu, {
        visible: true, anchor: { x: 16, y: 80, width: 200, height: 48 }, onClose: noop, items: [item],
      })));
      sheet = TR.create(el(createElement(ui.ActionSheet, { visible: true, caption: '更多', onClose: noop, items: [item] })));
      radio = TR.create(el(createElement(ui.RadioRow, { label: '最近记录', selected: false, onPress: noop })));
    });
    const labelOf = (tree: any, text: string) => texts(tree.root).find((node: any) => textOf(node) === text);
    const menuLabel = () => labelOf(menu, '数据与备份');
    const icon = () => menu.root.findAll((node: any) => node.type === 'Icon' && node.props.size === 18)[0];
    const top = () => flat(icon().props.style).marginTop;
    const reactKey = (node: any) => {
      let fiber = node._currentFiber();
      while (fiber) {
        if (fiber.key != null) return fiber.key;
        fiber = fiber.return;
      }
      return null;
    };
    act(() => {
      menuLabel().props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
    });
    expect(top()).toBe(2 + 8);
    const menuKey = reactKey(menuLabel());
    const sheetKey = reactKey(labelOf(sheet, '数据与备份'));
    const radioKey = reactKey(labelOf(radio, '最近记录'));
    const stale = menuLabel().props.onTextLayout;
    layoutEnv.scheme = 'dark';
    act(() => {
      // 原生去重：颜色变了、行高数字没变，旧 Text 不会再来 onTextLayout。
      stale({ nativeEvent: { lines: [{ height: 34 }] } });
      menu.update(el(createElement(ui.AnchoredMenu, {
        visible: true, anchor: { x: 16, y: 80, width: 200, height: 48 }, onClose: noop, items: [item],
      })));
      sheet.update(el(createElement(ui.ActionSheet, { visible: true, caption: '更多', onClose: noop, items: [item] })));
      radio.update(el(createElement(ui.RadioRow, { label: '最近记录', selected: false, onPress: noop })));
    });
    expect(top()).toBe(2 + 1);
    expect(reactKey(menuLabel())).not.toBe(menuKey);
    expect(reactKey(labelOf(sheet, '数据与备份'))).not.toBe(sheetKey);
    expect(reactKey(labelOf(radio, '最近记录'))).not.toBe(radioKey);
    act(() => {
      stale({ nativeEvent: { lines: [{ height: 34 }] } });
    });
    expect(top()).toBe(2 + 1);
    act(() => {
      menuLabel().props.onTextLayout({ nativeEvent: { lines: [{ height: 36 }] } });
    });
    expect(top()).toBe(2 + 9);
    act(() => {
      menu.unmount();
      sheet.unmount();
      radio.unmount();
    });
    layoutEnv.width = 393;
    layoutEnv.scheme = 'light';
    layoutEnv.fontScale = 1;
  });
});
