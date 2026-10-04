/* eslint-disable @typescript-eslint/no-require-imports */
// qa14 — SPEC v0.3.4 §4.2：作品页主按钮不被键盘挡住。
// 键盘弹起时按钮 bottom = keyboardHeight + 12；收起时 = insets.bottom + 16。
// 聚焦的输入要滚到按钮和键盘之上。下拉可用高度按键盘上沿和按钮上沿里更高的那条计算。
import { readFileSync } from 'fs';
import { join } from 'path';

const mockBridge: { show: Array<(event: { endCoordinates?: { height?: number } }) => void>; hide: Array<() => void>; scrolls: Array<{ y: number; animated?: boolean }> } = {
  show: [],
  hide: [],
  scrolls: [],
};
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
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    const children = typeof props.children === 'function' ? props.children({ pressed: false }) : props.children;
    return h('Pressable', { ...props, style, ref }, children);
  });
  const ScrollView = React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      scrollTo(opts: { y: number; animated?: boolean }) {
        mockBridge.scrolls.push(opts);
      },
    }));
    return h('ScrollView', props, props.children);
  });
  const listeners = { remove() {} };
  Object.assign(mockRN, {
    View: host('View'), Text: host('Text'), TextInput: host('TextInput'), ScrollView, Pressable,
    Modal: (p: any) => (p.visible ? h('Modal', p, p.children) : null),
    ActivityIndicator: host('ActivityIndicator'),
    Keyboard: {
      addListener(event: string, cb: (event?: { endCoordinates?: { height?: number } }) => void) {
        const list = event === 'keyboardDidHide' ? mockBridge.hide : mockBridge.show;
        list.push(cb as (event: { endCoordinates?: { height?: number } }) => void);
        return {
          remove() {
            const index = list.indexOf(cb as (event: { endCoordinates?: { height?: number } }) => void);
            if (index >= 0) list.splice(index, 1);
          },
        };
      },
    },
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
const mockNav = { addListener: () => () => {}, dispatch() {} };
const mockDb = {};
jest.mock('expo-router', () => ({
  router: { back() {}, replace() {} },
  useNavigation: () => mockNav,
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/time/Timezone', () => ({ usePhoneTime: () => ({ timeZone: 'Asia/Shanghai', now: 0 }) }));
jest.mock('@/db/repository', () => ({
  getWork: async () => ({ id: 'w1', title: '葬送的芙莉莲', type: 'MOVIE', createdAt: 1, updatedAt: 1 }),
  insertWorkOnce: async () => {},
  listWorkSummaries: async () => [],
  updateWork: async () => {},
}));

const { createElement } = require('react');
const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const { ThemeProvider } = require('@/theme/Theme');
const ui = require('@/components/ui');
const { WorkForm } = require('@/screens/WorkForm');
const dock = require('@/keyboard/dock');

const trees: any[] = [];
function render(el: any) {
  let tree: any;
  act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, el));
  });
  trees.push(tree);
  return tree;
}
afterEach(() => {
  act(() => {
    for (const tree of trees) tree.unmount();
  });
  trees.length = 0;
  mockBridge.show.length = 0;
  mockBridge.hide.length = 0;
  mockBridge.scrolls.length = 0;
});

const flat = (s: any): any => mockRN.StyleSheet.flatten(s) ?? {};
const INSET = 48;
const WINDOW = 852;

function emitShow(height: number) {
  act(() => {
    for (const cb of [...mockBridge.show]) cb({ endCoordinates: { height } });
  });
}
function emitHide() {
  act(() => {
    for (const cb of [...mockBridge.hide]) cb();
  });
}
function dockStyle(tree: any, label: string) {
  let node = tree.root.findAll((n: any) => n.props.accessibilityLabel === label)[0];
  expect(node).toBeTruthy();
  while (node) {
    const style = flat(node.props?.style);
    if (style.position === 'absolute') return style;
    node = node.parent;
  }
  return {};
}
function formScroll(tree: any) {
  return tree.root.findAll((n: any) => n.type === 'ScrollView' && n.props.contentContainerStyle)[0];
}

describe('qa14 按钮跟着键盘', () => {
  it('键盘弹起 bottom = keyboardHeight + 12，收起 = insets.bottom + 16', () => {
    expect(dock.dockedButtonOffset(300, INSET)).toBe(312);
    expect(dock.dockedButtonOffset(0, INSET)).toBe(INSET + 16);
    expect(dock.dockedButtonOffset(0, 0)).toBe(16);
  });

  it('滚动预留 = 按钮高度 52 + 按钮底边距（含键盘）', () => {
    expect(dock.formScrollPadding(300, INSET)).toBe(52 + 312);
    expect(dock.formScrollPadding(0, INSET)).toBe(52 + INSET + 16);
  });

  it('下拉天花板取键盘上沿和按钮上沿里更高的一条', () => {
    const keyboardTop = WINDOW - 300;
    const buttonTop = WINDOW - dock.dockedButtonOffset(300, INSET) - 52;
    expect(keyboardTop).toBe(552);
    expect(buttonTop).toBe(488);
    expect(dock.menuCeilingY(WINDOW, 300, INSET)).toBe(Math.min(keyboardTop, buttonTop));
    expect(dock.menuCeilingY(WINDOW, 300, INSET)).toBe(488);
    const restKeyboardTop = WINDOW;
    const restButtonTop = WINDOW - dock.dockedButtonOffset(0, INSET) - 52;
    expect(dock.menuCeilingY(WINDOW, 0, INSET)).toBe(Math.min(restKeyboardTop, restButtonTop));
    expect(dock.menuCeilingY(WINDOW, 0, INSET)).toBe(736);
  });

  it('字段已经在预留区之上时不用滚；被挡住时滚到预留区上沿', () => {
    expect(dock.scrollToClear(10, 52, 700, dock.formScrollPadding(0, INSET))).toBe(0);
    expect(dock.scrollToClear(400, 52, 700, dock.formScrollPadding(300, INSET))).toBe(116);
  });

  it('新建页：创建作品随键盘上移，名称保持自动聚焦，聚焦输入滚出来', () => {
    const tree = render(createElement(WorkForm, { mode: 'new' }));
    const input = tree.root.findByProps({ accessibilityLabel: '作品名称，必填，最多 100 个字' });
    expect(input.props.autoFocus).toBe(true);
    expect(dockStyle(tree, '创建作品')).toMatchObject({ position: 'absolute', bottom: INSET + 16 });
    expect(flat(formScroll(tree).props.contentContainerStyle).paddingBottom).toBe(52 + INSET + 16);
    expect(tree.root.findByType(ui.AnchoredMenu).props.limitY).toBe(736);

    act(() => {
      formScroll(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 393, height: 700 } } });
      input.props.onLayout({ nativeEvent: { layout: { x: 0, y: 400, width: 300, height: 52 } } });
    });
    mockBridge.scrolls.length = 0;
    emitShow(300);
    expect(dockStyle(tree, '创建作品').bottom).toBe(312);
    expect(flat(formScroll(tree).props.contentContainerStyle).paddingBottom).toBe(364);
    expect(tree.root.findByType(ui.AnchoredMenu).props.limitY).toBe(488);
    expect(mockBridge.scrolls).toEqual([{ y: 116, animated: false }]);

    const typeField = tree.root.findByProps({ accessibilityLabel: '作品类型，必选，当前未选择' });
    act(() => {
      typeField.props.onLayout({ nativeEvent: { layout: { x: 0, y: 520, width: 300, height: 52 } } });
    });
    mockBridge.scrolls.length = 0;
    act(() => {
      typeField.props.onPress();
    });
    expect(mockBridge.scrolls).toEqual([{ y: 236, animated: false }]);

    emitHide();
    expect(dockStyle(tree, '创建作品').bottom).toBe(INSET + 16);
    expect(flat(formScroll(tree).props.contentContainerStyle).paddingBottom).toBe(52 + INSET + 16);
    expect(tree.root.findByType(ui.AnchoredMenu).props.limitY).toBe(736);
  });

  it('编辑页：保存用同一套底边距，名称不自动聚焦', async () => {
    let tree: any;
    await act(async () => {
      tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, createElement(WorkForm, { mode: 'edit', workId: 'w1' })));
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    const input = tree.root.findByProps({ accessibilityLabel: '作品名称，必填，最多 100 个字' });
    expect(input.props.autoFocus).toBe(false);
    expect(dockStyle(tree, '保存').bottom).toBe(INSET + 16);
    emitShow(300);
    expect(dockStyle(tree, '保存').bottom).toBe(312);
  });

  it('下拉可用高度按这条天花板收短；不传时首页「更多」仍用屏幕底', () => {
    const anchor = { x: 32, y: 200, width: 300, height: 52 };
    const items = [{ label: '漫画', icon: 'manga', onPress() {} }];
    const frame = (limitY?: number) => {
      const tree = render(createElement(ui.AnchoredMenu, { visible: true, anchor, onClose() {}, items, ...(limitY == null ? {} : { limitY }) }));
      return tree.root
        .findAll((n: any) => n.type === 'View')
        .map((n: any) => flat(n.props.style))
        .find((style: any) => style.position === 'absolute');
    };
    expect(frame().maxHeight).toBe(532);
    expect(frame(500).maxHeight).toBe(228);
    expect(frame(dock.menuCeilingY(WINDOW, 300, INSET)).maxHeight).toBeLessThan(frame().maxHeight);
  });

  it('安卓 softwareKeyboardLayoutMode 仍是 resize，和记录页同一套；作品页不再叠 KeyboardAvoidingView', () => {
    const app = JSON.parse(readFileSync(join(process.cwd(), 'app.json'), 'utf8'));
    expect(app.expo.android.softwareKeyboardLayoutMode).toBe('resize');
    const record = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    const work = readFileSync(join(process.cwd(), 'src/screens/WorkForm.tsx'), 'utf8');
    expect(record).toContain('useKeyboardHeight');
    expect(record).toContain("behavior={Platform.OS === 'ios' ? 'padding' : undefined}");
    expect(record).toContain('paddingBottom: insets.bottom + 16');
    expect(work).toContain('autoFocus={mode === \'new\'}');
    expect(work).not.toContain('KeyboardAvoidingView');
    expect(work).not.toMatch(/position:\s*'fixed'/);
  });
});
