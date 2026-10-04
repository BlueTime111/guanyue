/* eslint-disable @typescript-eslint/no-require-imports */
// qa13 — CI run 37214059419 截图暴露、qa10/qa12 没抓到的三类问题（只看 style 值，不算布局）：
//  A. 对话框两个按钮不等宽：Yoga 会把 flex 项的 flex-basis 下限钳到「自身 padding + border」。
//     取消 = Pressable 自己 flex:1 且左右 18（下限 36），确认 = 外包 View flex:1 无 padding（下限 0）
//     → 剩余空间平分后取消多 36dp（模拟器实测 127 vs 91~94，yoga-layout 3.2 复算 127 vs 91）。
//     结构要求：按钮行的两个直接子节点「同构」——同为 flex:1（或 flexGrow 1 + flexBasis 0），水平 padding + border 相同。
//  B. 主按钮文字贴顶：Pressable 设了 flexWrap:'wrap'，Yoga 的 alignContent 默认 flex-start，单行被放在顶部，
//     alignItems:center 只在这一行内居中。要求：有 wrap 就必须 alignContent:'center'（或者不 wrap）。
//  C. 2 倍字号输入框上下裁切：单行输入框写死 height 52。要求：不写死 height，minHeight 52 + 上下内边距（SPEC 52 = 24 行高 + 14×2）。
//     下拉框同理要有上下内边距。
//  D. SPEC §2.10 对话框顶部图标块 44×44、圆角 12、下距 14、图标 22；中性 surface-2 + text-2（放弃修改 = pen），
//     危险 danger-soft + danger（删除 = trash）。
import { readFileSync } from 'fs';
import { join } from 'path';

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
    PixelRatio: { get: () => 3, getFontScale: () => 1, roundToNearestPixel: (n: number) => n },
    Dimensions: { get: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    BackHandler: { addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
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

const P = require('@/theme/palette').lightPalette;
const SRC = join(process.cwd(), 'src');
const read = (f: string) => readFileSync(join(SRC, f), 'utf8');

const dialogProps = { visible: true, title: '放弃修改？', body: 'b', cancelLabel: '继续编辑', confirmLabel: '放弃', danger: true, onCancel: noop, onConfirm: noop };
function buttonRow(t: any) {
  return t.root.find((n: any) => n.type === 'View' && flat(n.props.style).flexDirection === 'row' && flat(n.props.style).gap === 10);
}
const hostKids = (n: any): any[] => {
  const out: any[] = [];
  const walk = (c: any) => {
    for (const k of c.children ?? []) {
      if (typeof k === 'string') continue;
      if (typeof k.type === 'string') out.push(k);
      else walk(k);
    }
  };
  walk(n);
  return out;
};
const hpad = (s: any) => ({
  left: (s.paddingLeft ?? s.paddingHorizontal ?? s.padding ?? 0) + (s.borderLeftWidth ?? s.borderWidth ?? 0),
  right: (s.paddingRight ?? s.paddingHorizontal ?? s.padding ?? 0) + (s.borderRightWidth ?? s.borderWidth ?? 0),
});
const grows = (s: any) => s.flex === 1 || (s.flexGrow === 1 && (s.flexBasis === 0 || s.flexBasis === '0%'));

describe('qa13 A：对话框按钮等分（结构）', () => {
  for (const busy of [false, true]) {
    it(`按钮行两个直接子节点同构：都 flex:1（或 grow 1 + basis 0），水平 padding+border 相同${busy ? '（保存中）' : ''}`, () => {
      const t = render(createElement(ui.Dialog, { ...dialogProps, busy }));
      const kids = hostKids(buttonRow(t));
      expect(kids).toHaveLength(2);
      const [a, b] = kids.map((k) => flat(k.props.style));
      expect(grows(a)).toBe(true);
      expect(grows(b)).toBe(true);
      // Yoga：flex-basis 下限 = 自身 padding + border。两边不同就不等宽。
      expect(hpad(a)).toEqual(hpad(b));
      expect(kids[0].type).toBe(kids[1].type);
    });
  }

  it('两个按钮的可见底（Pressable）都撑满各自的格子：Pressable 自己是行的直接子节点，或在格子里 alignSelf 不收缩', () => {
    const t = render(createElement(ui.Dialog, dialogProps));
    const kids = hostKids(buttonRow(t));
    for (const k of kids) {
      const pressable = k.type === 'Pressable' ? k : k.find((n: any) => n.type === 'Pressable');
      const s = flat(pressable.props.style);
      expect(s.alignSelf === undefined || s.alignSelf === 'stretch').toBe(true);
      expect(s.width === undefined || s.width === '100%').toBe(true);
    }
  });
});

describe('qa13 B：按钮文字垂直居中', () => {
  const cases: Array<[string, any]> = [
    ['中号确认（放弃）', { compact: true, label: '放弃', danger: true }],
    ['中号确认（重新打开）', { compact: true, label: '重新打开' }],
    ['大号（创建作品）', { label: '创建作品' }],
    ['大号带图标（添加作品）', { label: '添加作品', icon: 'plus' }],
  ];
  for (const [name, props] of cases) {
    it(`${name}：alignItems center；若 flexWrap 为 wrap 则 alignContent 必须 center（Yoga 默认 flex-start 会把内容贴顶）`, () => {
      const t = render(createElement(ui.PrimaryButton, { ...props, onPress: noop }));
      const s = flat(buttons(t)[0].props.style);
      expect(s.alignItems).toBe('center');
      expect(s.justifyContent).toBe('center');
      if (s.flexWrap === 'wrap' || s.flexWrap === 'wrap-reverse') expect(s.alignContent).toBe('center');
    });
  }

  it('不在保存中：按钮里没有转圈、没有绝对定位层、没有 opacity 0 的占位文字/图标', () => {
    for (const props of [{ compact: true, label: '放弃', danger: true }, { label: '保存记录', icon: 'check' }, { label: '创建作品', icon: 'check' }]) {
      const t = render(createElement(ui.PrimaryButton, { ...props, onPress: noop }));
      const b = buttons(t)[0];
      expect(b.findAll((n: any) => n.type === 'ActivityIndicator')).toHaveLength(0);
      expect(b.findAll((n: any) => n.type === 'View' && flat(n.props.style).position === 'absolute')).toHaveLength(0);
      expect(b.findAll((n: any) => (n.type === 'Text' || n.type === 'Icon') && flat(n.props.style).opacity === 0)).toHaveLength(0);
    }
  });
});

describe('qa13 C：输入框 / 下拉框跟随字号长高（源码）', () => {
  const styleBlockAfter = (src: string, marker: string) => {
    const i = src.indexOf(marker);
    expect(i).toBeGreaterThan(-1);
    const s = src.indexOf('style={{', i);
    let depth = 0;
    let j = s + 'style='.length;
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') { depth--; if (depth === 0) break; }
    }
    return src.slice(s, j + 1);
  };

  it('作品名称单行输入框：不写死 height；minHeight 52；有上下内边距（paddingVertical / paddingTop+Bottom）', () => {
    const st = styleBlockAfter(read('screens/WorkForm.tsx'), 'accessibilityLabel="作品名称');
    expect(st).not.toMatch(/(^|[\s{,])height:\s*\d/);
    expect(st).toMatch(/minHeight:\s*52/);
    expect(st).toMatch(/paddingVertical:|paddingTop:[\s\S]*paddingBottom:/);
  });

  it('作品类型下拉框：minHeight 52，不写死 height，有上下内边距', () => {
    const st = styleBlockAfter(read('screens/WorkForm.tsx'), 'accessibilityLabel={`作品类型');
    expect(st).not.toMatch(/(^|[\s{,])height:\s*\d/);
    expect(st).toMatch(/minHeight:\s*52/);
    expect(st).toMatch(/paddingVertical:|paddingTop:[\s\S]*paddingBottom:/);
  });

  it('首页搜索框（SPEC 48）：外框不写死 height，用 minHeight 48（2 倍字号时 paddingVertical 0 的输入会被裁）', () => {
    const src = read('app/index.tsx');
    const i = src.indexOf('accessibilityLabel="搜索作品名称"');
    const open = src.lastIndexOf('<View style={{', i);
    const line = src.slice(open, src.indexOf('}}>', open));
    expect(line).not.toMatch(/(^|[\s{,])height:\s*48/);
    expect(line).toMatch(/minHeight:\s*48/);
  });
});

describe('qa13 D：对话框顶部图标块（SPEC §2.10）', () => {
  const findBlock = (t: any) =>
    t.root.findAll((n: any) => n.type === 'View' && flat(n.props.style).width === 44 && flat(n.props.style).height === 44);

  it('中性（放弃修改 = pen）：44×44、圆角 12、surface-2 底、图标 22 text-2、下距 14', () => {
    const t = render(createElement(ui.Dialog, { ...dialogProps, icon: 'pen', iconTone: 'neutral' }));
    const [block] = findBlock(t);
    expect(block).toBeDefined();
    expect(flat(block.props.style)).toMatchObject({ borderRadius: 12, backgroundColor: P.surface2, marginBottom: 14 });
    const icon = block.find((n: any) => n.type === 'Icon');
    expect(icon.props).toMatchObject({ name: 'pen', size: 22, color: P.text2 });
  });

  it('危险（删除 = trash）：44×44、圆角 12、danger-soft 底、图标 22 danger、下距 14', () => {
    const t = render(createElement(ui.Dialog, { ...dialogProps, title: '删除这条记录？', confirmLabel: '删除', icon: 'trash', iconTone: 'danger' }));
    const [block] = findBlock(t);
    expect(block).toBeDefined();
    expect(flat(block.props.style)).toMatchObject({ borderRadius: 12, backgroundColor: P.dangerSoft, marginBottom: 14 });
    const icon = block.find((n: any) => n.type === 'Icon');
    expect(icon.props).toMatchObject({ name: 'trash', size: 22, color: P.danger });
  });

  const dialogAt = (src: string, title: string) => {
    const i = src.indexOf(title);
    expect(i).toBeGreaterThan(-1);
    return src.slice(src.lastIndexOf('<Dialog', i), src.indexOf('onConfirm', i));
  };
  it('调用处：两个「放弃修改？」传 pen，三个删除确认传 trash', () => {
    expect(dialogAt(read('screens/WorkForm.tsx'), 'title="放弃修改？"')).toMatch(/icon="pen"/);
    expect(dialogAt(read('screens/RecordForm.tsx'), 'title="放弃修改？"')).toMatch(/icon="pen"/);
    const detail = read('app/work/[id]/index.tsx');
    expect(dialogAt(detail, 'title="删除这条记录？"')).toMatch(/icon="trash"/);
    expect(dialogAt(detail, 'title={`删除《${work.title}》？`}')).toMatch(/icon="trash"/);
  });
});
