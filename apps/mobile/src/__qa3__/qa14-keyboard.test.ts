/* eslint-disable @typescript-eslint/no-require-imports */
// qa14 — SPEC v0.3.4 §4.2：作品页主按钮不被键盘挡住。
// 键盘弹起时按钮 bottom = keyboardHeight + 12；收起时 = insets.bottom + 16。
// 聚焦的输入要滚到按钮和键盘之上。下拉可用高度按键盘上沿和按钮上沿里更高的那条计算。
import { readFileSync } from 'fs';
import { join } from 'path';

const mockBridge: {
  show: Array<(event: { endCoordinates?: { height?: number; screenY?: number } }) => void>;
  hide: Array<() => void>;
  scrolls: Array<{ y: number; animated?: boolean }>;
  measures: number;
  buttonTop: number;
  buttonHeight: number;
  windowWidth: number;
} = {
  show: [],
  hide: [],
  scrolls: [],
  measures: 0,
  buttonTop: 736,
  buttonHeight: 52,
  windowWidth: 393,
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
  const View = React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      measureInWindow(cb: (x: number, y: number, w: number, h: number) => void) {
        const style = mockRN.StyleSheet.flatten(props.style) ?? {};
        if (style.paddingHorizontal === 16 && style.paddingBottom != null) {
          cb(16, mockBridge.buttonTop, 340, mockBridge.buttonHeight);
        }
      },
      measureLayout(_node: unknown, success?: (x: number, y: number, w: number, h: number) => void) {
        mockBridge.measures += 1;
        success?.(0, 80, 300, 48);
      },
    }));
    return h('View', props, props.children);
  });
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
  let textInputMounts = 0;
  const TextInput = React.forwardRef((props: any, ref: any) => {
    const mountId = React.useRef(0);
    if (mountId.current === 0) {
      textInputMounts += 1;
      mountId.current = textInputMounts;
    }
    return h('TextInput', { ...props, ref, mountId: mountId.current }, props.children);
  });
  const listeners = { remove() {} };
  Object.assign(mockRN, {
    View, Text: host('Text'), TextInput, Image: host('Image'), ScrollView, Pressable,
    KeyboardAvoidingView: host('KeyboardAvoidingView'),
    Modal: (p: any) => (p.visible ? h('Modal', p, p.children) : null),
    ActivityIndicator: host('ActivityIndicator'),
    Keyboard: {
      addListener(event: string, cb: (event?: { endCoordinates?: { height?: number; screenY?: number } }) => void) {
        const list = event === 'keyboardDidHide' ? mockBridge.hide : mockBridge.show;
        list.push(cb as (event: { endCoordinates?: { height?: number; screenY?: number } }) => void);
        return {
          remove() {
            const index = list.indexOf(cb as (event: { endCoordinates?: { height?: number; screenY?: number } }) => void);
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
    useWindowDimensions: () => ({ width: mockBridge.windowWidth, height: 852, scale: 3, fontScale: 1 }),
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
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: async () => ({ canceled: true, assets: [] }) }));
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: async () => ({ uri: 'file://crop.jpg' }),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system', () => {
  class File {
    exists = false;
    uri = 'file://doc/images/x.jpg';
    delete() {}
    create() {}
    write() {}
    bytes() { return Promise.resolve(new Uint8Array()); }
    copy() { return Promise.resolve(); }
  }
  class Directory {
    exists = true;
    create() {}
  }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } } };
});
jest.mock('@/time/Timezone', () => ({ usePhoneTime: () => ({ timeZone: 'Asia/Shanghai', now: 0 }) }));
jest.mock('@/db/repository', () => ({
  getWork: async () => ({ id: 'w1', title: '葬送的芙莉莲', type: 'MOVIE', createdAt: 1, updatedAt: 1 }),
  getEntry: async () => null,
  entryExists: async () => false,
  insertWorkOnce: async () => {},
  insertEntry: async () => {},
  listWorkSummaries: async () => [],
  updateWork: async () => {},
  updateEntryNote: async () => {},
  readImageCacheRevision: async () => 0,
}));
jest.mock('react-native-svg', () => {
  const React = require('react');
  const { createElement: h } = React;
  const host = (name: string) => (props: any) => h(name, props, props.children);
  const mounts = { svg: 0 };
  const Svg = (props: any) => {
    React.useEffect(() => {
      mounts.svg += 1;
    }, []);
    return h('Svg', props, props.children);
  };
  return { __esModule: true, default: Svg, Svg, Circle: host('Circle'), Path: host('Path'), G: host('G'), __mounts: mounts };
});

const { createElement } = require('react');
const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const { ThemeProvider } = require('@/theme/Theme');
const ui = require('@/components/ui');
const { WorkForm } = require('@/screens/WorkForm');
const dock = require('@/keyboard/dock');
const { RecordForm } = require('@/screens/RecordForm');
const { FontScaleProvider } = require('@/theme/scale');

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
  mockBridge.measures = 0;
  mockBridge.buttonTop = 736;
  mockBridge.buttonHeight = 52;
  mockBridge.windowWidth = 393;
});

const flat = (s: any): any => mockRN.StyleSheet.flatten(s) ?? {};
const INSET = 48;
const WINDOW = 852;

function emitShow(height: number, screenY?: number) {
  act(() => {
    for (const cb of [...mockBridge.show]) cb({ endCoordinates: { height, screenY: screenY ?? WINDOW - height } });
  });
}
function emitHide() {
  act(() => {
    for (const cb of [...mockBridge.hide]) cb();
  });
}
function buttonGap(tree: any, label: string) {
  let node = tree.root.findAll((n: any) => n.props.accessibilityLabel === label)[0];
  expect(node).toBeTruthy();
  while (node) {
    const style = flat(node.props?.style);
    if (style.paddingHorizontal === 16 && style.paddingBottom != null) return style.paddingBottom;
    node = node.parent;
  }
  return undefined;
}
function avoiding(tree: any) {
  return tree.root.findAll((n: any) => n.type === 'KeyboardAvoidingView')[0];
}
function formScroll(tree: any) {
  return tree.root.findAll((n: any) => n.type === 'ScrollView' && n.props.contentContainerStyle)[0];
}

describe('qa14 按钮跟着键盘', () => {
  it('键盘弹起时按钮距键盘上沿 12，收起 = insets.bottom + 16；窗口底边距还要加上键盘高度', () => {
    expect(dock.dockedButtonGap(300, INSET)).toBe(12);
    expect(dock.dockedButtonGap(0, INSET)).toBe(INSET + 16);
    expect(dock.HEADER_CLEARANCE).toBe(8);
    expect(dock.keyboardRevealOffset({ cursorY: 200, imageBottom: 480, viewport: 400, lineHeight: 30 })).toBe(80);
    // 光标已经在可视区里，图片行放不下。不再把光标钉到顶栏下 8。
    expect(dock.keyboardRevealOffset({ cursorY: 100, imageBottom: 700, viewport: 300, lineHeight: 30 })).toBe(0);
    expect(dock.keyboardRevealOffset({ cursorY: 40, imageBottom: 80, viewport: 0 })).toBe(0);
    // 标签 8dp 放不下时不再当硬上限。光标行和图片底边放得下，就只滚到图片底边进入可视区。
    expect(dock.keyboardRevealOffset({ cursorY: 400, imageBottom: 780, viewport: 400, labelTop: 360, lineHeight: 30 })).toBe(380);
    expect(dock.keyboardRevealOffset({ cursorY: 200, imageBottom: 480, viewport: 400, labelTop: 100, lineHeight: 30 })).toBe(80);
    expect(dock.caretTopInPage(100, 12, 10, 30, 4)).toBe(100 + 8 * 30);
    expect(dock.caretRevealScroll({ current: 0, cursorTop: 100, lineHeight: 30, viewport: 400 })).toBe(0);
    // 往下滚：光标行底边离可视区底边留 8，只滚这一段。
    expect(dock.caretRevealScroll({ current: 0, cursorTop: 380, lineHeight: 30, viewport: 400 })).toBe(18);
    expect(dock.caretRevealScroll({ current: 200, cursorTop: 220, lineHeight: 30, viewport: 400 })).toBe(200);
    expect(dock.caretRevealScroll({ current: 200, cursorTop: 700, lineHeight: 30, viewport: 400 })).toBe(338);
    // 往上滚：行顶距顶栏 8。放得下时把「写一句话」上方 8dp 也滚进可视区。
    expect(dock.caretRevealScroll({ current: 200, cursorTop: 10, lineHeight: 30, viewport: 400 })).toBe(2);
    expect(dock.caretRevealScroll({ current: 400, cursorTop: 70, lineHeight: 30, viewport: 400, labelTop: 40 })).toBe(32);
    expect(dock.caretRevealScroll({ current: 0, cursorTop: 380, lineHeight: 30, viewport: 400, labelTop: 40 })).toBe(18);
    expect(dock.caretRevealScroll({ current: 40, cursorTop: 10, lineHeight: 30, viewport: 0 })).toBe(40);
    const { readFileSync } = require('fs');
    const { join } = require('path');
    const form = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    expect(form).toContain('ref={labelRef}');
    expect(form).toContain('labelTop');
    expect(form).toContain('imageTop: iy');
    expect(form).toContain('写一句话</Text>');
    expect(dock.dockedButtonOffset(300, INSET)).toBe(312);
    expect(dock.dockedButtonOffset(0, INSET)).toBe(INSET + 16);
  });

  it('滚动区不再把键盘高度加第二次', () => {
    expect(dock.formScrollPadding()).toBe(16);
  });

  describe('REC-03 光标行优先于图片行，图片行优先于标签 8dp', () => {
    const fitted = {
      viewport: 400,
      labelTop: 80,
      cursorTop: 120,
      lineHeight: 40,
      imageTop: 200,
      imageBottom: 460,
    };

    it('放得下：三条都满足，已经看得见就不滚，不够时只滚最小距离', () => {
      expect(dock.caretRevealScroll({ current: 70, ...fitted })).toBe(70);
      expect(dock.keyboardRevealOffset({ current: 0, cursorY: fitted.cursorTop, ...fitted })).toBe(60);
      const scroll = 60;
      expect(fitted.labelTop - scroll).toBeGreaterThanOrEqual(8);
      expect(fitted.cursorTop - scroll).toBeGreaterThanOrEqual(8);
      expect(fitted.cursorTop + fitted.lineHeight).toBeLessThanOrEqual(scroll + fitted.viewport - 8);
      expect(fitted.imageTop).toBeGreaterThanOrEqual(scroll);
      expect(fitted.imageBottom).toBeLessThanOrEqual(scroll + fitted.viewport);
    });

    it('往下滚：光标贴进底边 8dp 以内才滚，并且不被标签再往上拉', () => {
      expect(dock.caretRevealScroll({ current: 0, cursorTop: 360, lineHeight: 30, viewport: 400 })).toBe(0);
      expect(dock.caretRevealScroll({ current: 0, cursorTop: 380, lineHeight: 30, viewport: 400, labelTop: 40 })).toBe(18);
      expect(dock.caretRevealScroll({ current: 0, cursorTop: 380, lineHeight: 30, viewport: 400, labelTop: 40 })).not.toBe(32);
    });

    it('往上滚：光标回到前两行时，放得下就把标签上方 8dp 滚进可视区', () => {
      const page = { viewport: 400, labelTop: 100, lineHeight: 30, imageTop: 220, imageBottom: 400, current: 480 };
      const firstLine = dock.caretRevealScroll({ ...page, cursorTop: 140 });
      const secondLine = dock.caretRevealScroll({ ...page, cursorTop: 170 });
      expect(firstLine).toBe(92);
      expect(secondLine).toBe(92);
      expect(page.labelTop - firstLine).toBe(8);
      expect(140 - firstLine).toBeGreaterThanOrEqual(8);
      expect(170 + 30).toBeLessThanOrEqual(secondLine + page.viewport - 8);
      // 只顾光标行会停在 132，标签被顶栏切掉。放得下时不能停在那里。
      expect(firstLine).toBeLessThan(140 - 8);
    });

    it('放不下：标签让路，光标行和图片行仍一起可见', () => {
      const tight = {
        viewport: 323,
        labelTop: 70,
        cursorTop: 180,
        lineHeight: 40,
        imageTop: 240,
        imageBottom: 490,
      };
      const scroll = dock.keyboardRevealOffset({ current: 0, cursorY: tight.cursorTop, ...tight });
      expect(scroll).toBe(167);
      expect(tight.labelTop - scroll).toBeLessThan(8);
      expect(tight.cursorTop - scroll).toBeGreaterThanOrEqual(8);
      expect(tight.cursorTop + tight.lineHeight).toBeLessThanOrEqual(scroll + tight.viewport - 8);
      expect(tight.imageTop).toBeGreaterThanOrEqual(scroll);
      expect(tight.imageBottom).toBeLessThanOrEqual(scroll + tight.viewport);
      expect(dock.caretRevealScroll({ current: 400, ...tight })).toBe(172);
    });

    it('图片行单独放得下，但和光标行合不进一屏时，丢掉图片行', () => {
      const page = {
        viewport: 300,
        labelTop: 400,
        cursorTop: 40,
        lineHeight: 40,
        imageTop: 250,
        imageBottom: 520,
      };
      expect(page.imageBottom - page.imageTop).toBeLessThanOrEqual(page.viewport);
      const caretOnly = dock.caretRevealScroll({ current: 250, cursorTop: page.cursorTop, lineHeight: page.lineHeight, viewport: page.viewport });
      const withImage = dock.caretRevealScroll({ current: 250, ...page });
      expect(withImage).toBe(caretOnly);
      expect(withImage).toBe(32);
      expect(page.cursorTop - withImage).toBeGreaterThanOrEqual(8);
      expect(page.cursorTop + page.lineHeight).toBeLessThanOrEqual(withImage + page.viewport - 8);
      expect(page.imageBottom).toBeGreaterThan(withImage + page.viewport);
      expect(withImage).toBeLessThan(page.imageBottom - page.viewport);
      expect(dock.keyboardRevealOffset({ current: 0, cursorY: page.cursorTop, ...page })).toBe(0);
    });

    it('光标行比可视区还高时，钉在行顶离顶栏 8dp，不再顾图片行和标签', () => {
      const page = {
        current: 400,
        viewport: 200,
        labelTop: 30,
        cursorTop: 100,
        lineHeight: 220,
        imageTop: 340,
        imageBottom: 500,
      };
      expect(page.lineHeight).toBeGreaterThan(page.viewport - 16);
      expect(page.imageBottom - page.imageTop).toBeLessThanOrEqual(page.viewport);
      const scroll = dock.caretRevealScroll(page);
      expect(scroll).toBe(page.cursorTop - 8);
      expect(scroll).toBe(dock.keyboardRevealOffset({ ...page, cursorY: page.cursorTop, current: page.current }));
      expect(scroll).not.toBe(page.imageTop);
      expect(scroll).not.toBe(page.labelTop - 8);
    });

    it('图片行也放不下时只留光标行，已经看得见的光标不被拽走', () => {
      const overflow = {
        current: 0,
        viewport: 323,
        labelTop: 20,
        cursorTop: 40,
        lineHeight: 30,
        imageTop: 200,
        imageBottom: 600,
      };
      expect(dock.caretRevealScroll(overflow)).toBe(0);
      expect(dock.keyboardRevealOffset({ ...overflow, cursorY: overflow.cursorTop })).toBe(0);
    });
  });

  it('下拉天花板用键盘 screenY 和按钮实测上沿，不看窗口高里有没有导航栏', () => {
    const legacy = (windowHeight: number, keyboardHeight: number, buttonHeight: number) => {
      const keyboardTop = windowHeight - keyboardHeight;
      const buttonTop = windowHeight - (keyboardHeight + 12) - buttonHeight;
      return Math.min(keyboardTop, buttonTop);
    };
    // 2× 按钮高 70，不是 52。窗口含导航栏是 852，不含是 804。旧算法两条不一样。
    expect(legacy(852, 300, 70)).not.toBe(legacy(804, 300, 70));
    const keyboardScreenY = 552;
    const measuredButtonTop = 400;
    expect(dock.menuCeilingY(keyboardScreenY, measuredButtonTop)).toBe(400);
    expect(dock.menuCeilingY(keyboardScreenY, measuredButtonTop)).toBe(dock.menuCeilingY(keyboardScreenY, measuredButtonTop));
    expect(dock.menuCeilingY(null, 736)).toBe(736);
    expect(dock.menuCeilingY(380, 460)).toBe(380);
  });

  it('字段已经在预留区之上时不用滚；被挡住时滚到预留区上沿', () => {
    expect(dock.scrollToClear(10, 52, 700, dock.formScrollPadding())).toBe(0);
    expect(dock.scrollToClear(400, 52, 200, dock.formScrollPadding())).toBe(268);
  });

  it('新建页：创建作品随键盘上移，名称保持自动聚焦，聚焦输入滚出来', () => {
    const tree = render(createElement(WorkForm, { mode: 'new' }));
    const input = tree.root.findByProps({ accessibilityLabel: '作品名称，必填，最多 100 个字' });
    expect(input.props.autoFocus).toBe(true);
    expect(avoiding(tree).props.behavior).toBe('padding');
    expect(buttonGap(tree, '创建作品')).toBe(INSET + 16);
    expect(flat(formScroll(tree).props.contentContainerStyle).paddingBottom).toBe(16);
    expect(formScroll(tree).props.keyboardShouldPersistTaps).toBe('handled');
    expect(tree.root.findByType(ui.AnchoredMenu).props.limitY).toBe(736);

    mockBridge.buttonTop = 400;
    mockBridge.buttonHeight = 70;
    act(() => {
      formScroll(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 393, height: 700 } } });
      input.props.onLayout({ nativeEvent: { layout: { x: 0, y: 400, width: 300, height: 52 } } });
    });
    mockBridge.scrolls.length = 0;
    emitShow(300, 552);
    expect(buttonGap(tree, '创建作品')).toBe(12);
    expect(flat(formScroll(tree).props.contentContainerStyle).paddingBottom).toBe(16);
    expect(tree.root.findByType(ui.AnchoredMenu).props.limitY).toBe(400);
    act(() => {
      formScroll(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 393, height: 200 } } });
    });
    expect(mockBridge.scrolls).toEqual([{ y: 268, animated: false }]);

    const typeField = tree.root.findByProps({ accessibilityLabel: '作品类型，必选，当前未选择' });
    act(() => {
      typeField.props.onLayout({ nativeEvent: { layout: { x: 0, y: 520, width: 300, height: 52 } } });
    });
    mockBridge.scrolls.length = 0;
    act(() => {
      typeField.props.onPress();
    });
    expect(mockBridge.scrolls).toEqual([{ y: 388, animated: false }]);

    mockBridge.buttonTop = 736;
    mockBridge.buttonHeight = 52;
    emitHide();
    expect(buttonGap(tree, '创建作品')).toBe(INSET + 16);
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
    expect(avoiding(tree).props.behavior).toBe('padding');
    expect(buttonGap(tree, '保存')).toBe(INSET + 16);
    emitShow(300);
    expect(buttonGap(tree, '保存')).toBe(12);
    expect(tree.root.findByProps({ accessibilityLabel: '保存' })).toBeTruthy();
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
    // 窗口高 852 含导航栏 48，键盘高 300 时 screenY = 552、按钮 measureInWindow = 400。
    // 窗口高 804 不含导航栏时，同一物理位置的 screenY / 按钮顶各减 48。两组参数不同。
    const nav = 48;
    const withNavKeyboardY = 552;
    const withNavButtonTop = 400;
    const withNavAnchorY = 100;
    const withoutNavKeyboardY = withNavKeyboardY - nav;
    const withoutNavButtonTop = withNavButtonTop - nav;
    const withoutNavAnchorY = withNavAnchorY - nav;
    const withNav = dock.menuCeilingY(withNavKeyboardY, withNavButtonTop);
    const withoutNav = dock.menuCeilingY(withoutNavKeyboardY, withoutNavButtonTop);
    expect(withNavKeyboardY).not.toBe(withoutNavKeyboardY);
    expect(withNavButtonTop).not.toBe(withoutNavButtonTop);
    expect(withNav).toBe(withNavButtonTop);
    expect(withoutNav).toBe(withoutNavButtonTop);
    const placed = (anchorY: number, limitY: number) => {
      const anchor = { x: 32, y: anchorY, width: 300, height: 52 };
      const menuItems = ['漫画', '电影', '剧集', '小说', '纪录', '其他'].map((label) => ({ label, icon: 'manga', onPress() {} }));
      const tree = render(createElement(ui.AnchoredMenu, { visible: true, anchor, onClose() {}, items: menuItems, limitY }));
      return tree.root
        .findAll((n: any) => n.type === 'View')
        .map((n: any) => flat(n.props.style))
        .find((style: any) => style.position === 'absolute');
    };
    const withFrame = placed(withNavAnchorY, withNav as number);
    const withoutFrame = placed(withoutNavAnchorY, withoutNav as number);
    expect(withFrame.maxHeight).toBe(withoutFrame.maxHeight);
    expect(withFrame.top + withFrame.maxHeight).toBeLessThanOrEqual(withNavButtonTop);
    expect(withoutFrame.top + withoutFrame.maxHeight).toBeLessThanOrEqual(withoutNavButtonTop);
    const bottom = (limitY: number) => {
      const style = frame(limitY);
      return style.top + style.maxHeight;
    };
    expect(bottom(dock.menuCeilingY(380, 460) as number)).toBeLessThanOrEqual(460);
  });

  it.each([
    [1, 31],
    [1.3, 36],
    [2, 34],
  ])('记录页 %s×：lineHeight 是 30，横线间距来自实测，空纸最少 3 行', async (scale, measured) => {
    let tree: any;
    await act(async () => {
      tree = TR.create(
        createElement(ThemeProvider, { forced: 'light' }, createElement(FontScaleProvider, { forced: scale }, createElement(RecordForm, { workId: 'w1' }))),
      );
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    const note = tree.root.findByProps({ accessibilityLabel: '写一句话，选填，最多 1000 个字' });
    const probe = tree.root.findByProps({ testID: 'paper-line-probe' });
    const noteStyle = flat(note.props.style);
    const probeStyle = flat(probe.props.style);
    expect(noteStyle.lineHeight).toBe(30);
    expect(noteStyle.fontSize).toBe(17);
    expect(noteStyle.includeFontPadding).toBe(false);
    expect(probeStyle.fontFamily).toBe(noteStyle.fontFamily);
    expect(probeStyle.fontSize).toBe(noteStyle.fontSize);
    expect(probeStyle.lineHeight).toBe(noteStyle.lineHeight);
    expect(probeStyle.includeFontPadding).toBe(false);
    expect(probeStyle.position).toBe('absolute');
    expect(probeStyle.opacity).toBe(0);
    expect(probe.props.accessibilityElementsHidden).toBe(true);
    expect(probe.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(flat(note.parent.props.style).height).toBeCloseTo(30 * scale * 3);
    act(() => {
      probe.props.onTextLayout({ nativeEvent: { lines: [{ height: measured, text: '字' }] } });
    });
    expect(flat(note.parent.props.style).height).toBeCloseTo(measured * 3);
    expect(flat(note.props.style).height).toBeCloseTo(measured * 3);
    expect(flat(note.props.style).lineHeight).toBe(30);
    const guides = note.parent.findAll((node: any) => node.type === 'View' && flat(node.props.style).position === 'absolute');
    expect(guides).toHaveLength(3);
    guides.forEach((guide: any, index: number) => {
      expect(flat(guide.props.style).top).toBeCloseTo(measured * (index + 1) - 1);
    });
    if (scale === 2) {
      expect(avoiding(tree).props.behavior).toBe('padding');
      expect(buttonGap(tree, '保存记录')).toBe(INSET + 16);
      emitShow(300);
      expect(flat(note.parent.props.style).height).toBeCloseTo(measured * 3);
      expect(buttonGap(tree, '保存记录')).toBe(12);
      expect(tree.root.findByProps({ accessibilityLabel: '保存记录' })).toBeTruthy();
    }
  });

  it('REC-01 正文变高到 10 行就停住，再长只在框里滚', async () => {
    let tree: any;
    await act(async () => {
      tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, createElement(FontScaleProvider, { forced: 1 }, createElement(RecordForm, { workId: 'w1' }))));
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    const note = () => tree.root.findByProps({ accessibilityLabel: '写一句话，选填，最多 1000 个字' });
    const measure = () => tree.root.findByProps({ testID: 'paper-note-lines' });
    expect(flat(note().parent.props.style).height).toBeCloseTo(90);
    expect(note().props.scrollEnabled).toBe(false);
    expect(note().props.placeholder).toBe('写一句话吧（可不填）');
    const lines = (count: number) => Array.from({ length: count }, () => ({ text: '字', width: 10, chars: 1 }));
    act(() => {
      note().props.onChangeText('五行字');
    });
    act(() => {
      measure().props.onLines(lines(5));
    });
    expect(flat(note().parent.props.style).height).toBeCloseTo(150);
    expect(note().props.scrollEnabled).toBe(false);
    act(() => {
      measure().props.onLines(lines(12));
    });
    expect(flat(note().parent.props.style).height).toBeCloseTo(300);
    expect(note().props.scrollEnabled).toBe(true);
    const guides = note().parent.findAll((node: any) => node.type === 'View' && flat(node.props.style).position === 'absolute');
    expect(guides).toHaveLength(10);
    expect(tree.root.findByProps({ accessibilityLabel: '添加图片' })).toBeTruthy();
    expect(tree.root.findAll((node: any) => node.props?.accessibilityLabel === '添加图片，暂不可用，每条记录最多 3 张')).toHaveLength(0);
  });

  it('安卓 softwareKeyboardLayoutMode 仍是 resize；两端 KeyboardAvoidingView 都是 padding', () => {
    const app = JSON.parse(readFileSync(join(process.cwd(), 'app.json'), 'utf8'));
    expect(app.expo.android.softwareKeyboardLayoutMode).toBe('resize');
    const record = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    const work = readFileSync(join(process.cwd(), 'src/screens/WorkForm.tsx'), 'utf8');
    expect(record).toContain('behavior="padding"');
    expect(work).toContain('behavior="padding"');
    expect(record).not.toContain("Platform.OS === 'ios' ? 'padding'");
    expect(work).toContain("autoFocus={mode === 'new'}");
    expect(work).not.toMatch(/position:\s*'fixed'/);
    expect(record).toContain('onTextLayout');
    expect(record).toContain('paperBlockHeight');
    expect(record).toContain('useMeasuredFirstLine');
    expect(record).toContain('includeFontPadding: false');
    expect(record).toContain('no-hide-descendants');
    expect(record).toContain('? 30 * fontScale : 30');
  });

  it('信纸在字号、宽度、深浅色变化后重新测量，值不变不再写', async () => {
    let tree: any;
    const mount = (scheme: 'light' | 'dark', scale: number) =>
      createElement(ThemeProvider, { forced: scheme }, createElement(FontScaleProvider, { forced: scale }, createElement(RecordForm, { workId: 'w1' })));
    await act(async () => {
      tree = TR.create(mount('light', 1));
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    const probe = () => tree.root.findByProps({ testID: 'paper-line-probe' });
    const paperHeight = () => flat(probe().parent.parent ? tree.root.findByProps({ accessibilityLabel: '写一句话，选填，最多 1000 个字' }).parent.props.style : {}).height;
    const noteParent = () => tree.root.findByProps({ accessibilityLabel: '写一句话，选填，最多 1000 个字' }).parent;
    act(() => {
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 34, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(34 * 3);
    act(() => {
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 40, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(34 * 3);
    mockBridge.windowWidth = 320;
    await act(async () => {
      tree.update(mount('light', 1));
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 3);
    act(() => {
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 34, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(34 * 3);
    const stale = probe().props.onTextLayout;
    mockBridge.windowWidth = 280;
    await act(async () => {
      stale({ nativeEvent: { lines: [{ height: 34, text: '字' }] } });
      tree.update(mount('light', 1));
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 3);
    act(() => {
      stale({ nativeEvent: { lines: [{ height: 34, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 3);
    act(() => {
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 36, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(36 * 3);
    await act(async () => {
      tree.update(mount('dark', 1));
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 3);
    act(() => {
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 32, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(32 * 3);
    const beforeScale = probe().props.onTextLayout;
    await act(async () => {
      beforeScale({ nativeEvent: { lines: [{ height: 32, text: '字' }] } });
      tree.update(mount('dark', 1.3));
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 1.3 * 3);
    act(() => {
      beforeScale({ nativeEvent: { lines: [{ height: 32, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 1.3 * 3);
    act(() => {
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 36, text: '字' }] } });
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 36.2, text: '字' }] } });
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 36, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(36 * 3);
    expect(paperHeight()).toBeCloseTo(36 * 3);
  });

  it('深浅色变化后行高测量被去重，探针换 key 重挂载后仍能重新量到', async () => {
    mockBridge.windowWidth = 393;
    let tree: any;
    const mount = (scheme: 'light' | 'dark') =>
      createElement(ThemeProvider, { forced: scheme }, createElement(FontScaleProvider, { forced: 1 }, createElement(RecordForm, { workId: 'w1' })));
    await act(async () => {
      tree = TR.create(mount('light'));
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    const probe = () => tree.root.findAll((n: any) => n.type === 'Text' && n.props.testID === 'paper-line-probe')[0];
    const input = () => tree.root.findAll((n: any) => n.type === 'TextInput')[0];
    const noteParent = () => input().parent;
    const reactKey = (node: any) => {
      let fiber = node._currentFiber();
      while (fiber) {
        if (fiber.key != null) return fiber.key;
        fiber = fiber.return;
      }
      return null;
    };
    act(() => {
      input().props.onChangeText('还没保存');
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 34, text: '字' }] } });
    });
    expect(input().props.value).toBe('还没保存');
    const inputMount = input().props.mountId;
    const inputKey = reactKey(input());
    expect(flat(noteParent().props.style).height).toBeCloseTo(34 * 3);
    const keyBefore = reactKey(probe());
    const stale = probe().props.onTextLayout;
    await act(async () => {
      // 原生去重：只改深浅色时旧探针不再派发 onTextLayout。晚到的旧事件也不能写回。
      stale({ nativeEvent: { lines: [{ height: 34, text: '字' }] } });
      tree.update(mount('dark'));
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 3);
    expect(reactKey(probe())).not.toBe(keyBefore);
    expect(input().props.mountId).toBe(inputMount);
    expect(input().props.value).toBe('还没保存');
    expect(reactKey(input())).toBe(inputKey);
    mockBridge.windowWidth = 280;
    await act(async () => {
      tree.update(mount('dark'));
    });
    expect(input().props.mountId).toBe(inputMount);
    expect(input().props.value).toBe('还没保存');
    expect(reactKey(input())).toBe(inputKey);
    act(() => {
      stale({ nativeEvent: { lines: [{ height: 34, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(30 * 3);
    act(() => {
      probe().props.onTextLayout({ nativeEvent: { lines: [{ height: 38, text: '字' }] } });
    });
    expect(flat(noteParent().props.style).height).toBeCloseTo(38 * 3);
    expect(input().props.value).toBe('还没保存');
    mockBridge.windowWidth = 393;
  });

  it.each(['light', 'dark'] as const)('入场券 %s 左右缺口是闭合轮廓，圆心那一行没有卡片直边', async (scheme) => {
    const { ADMISSION_CORNER, ADMISSION_NOTCH_RADIUS, sideNotchOutline } = require('@/components/ticketOutline');
    const { straightSegmentCrosses } = require('@/components/notch');
    const { darkPalette, lightPalette } = require('@/theme/palette');
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    let tree: any;
    await act(async () => {
      tree = TR.create(createElement(ThemeProvider, { forced: scheme }, createElement(FontScaleProvider, { forced: 1 }, createElement(RecordForm, { workId: 'w1' }))));
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    const card = tree.root.findByProps({ testID: 'admission-card' });
    const cardStyle = flat(card.props.style);
    expect(cardStyle.borderWidth).toBe(1);
    expect(cardStyle.backgroundColor).toBe(palette.card);
    expect(cardStyle.borderColor).toBe(palette.cardLine);
    expect(cardStyle.overflow).toBe('hidden');
    expect(flat(card.findByProps({ testID: 'admission-body' }).props.style).padding).toBe(0);
    const row = tree.root.findAll((node: any) => node.type === 'View' && node.props.onLayout && flat(node.props.style).height === 16)[0];
    act(() => {
      row.props.onLayout({ nativeEvent: { layout: { x: 0, y: 120, width: 358, height: 16 } } });
      card.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 400 } } });
    });
    expect(flat(card.props.style).borderWidth).toBeUndefined();
    expect(flat(card.props.style).backgroundColor).toBeUndefined();
    expect(flat(card.findByProps({ testID: 'admission-body' }).props.style).padding).toBe(1);
    const decor = card.parent.findByProps({ testID: 'admission-decor' });
    expect(decor.props.pointerEvents).toBe('none');
    expect(flat(decor.props.style).position).toBe('absolute');
    expect(flat(decor.props.style).width).toBe(358);
    expect(flat(decor.props.style).height).toBe(400);
    expect(flat(card.props.style).position).toBe('relative');
    const zHits: { type: unknown; testID: unknown; zIndex: unknown }[] = [];
    const cardId = card.props?.testID;
    const walkZ = (node: any) => {
      for (const child of node?.children ?? []) {
        if (!child || typeof child === 'string') continue;
        const style = flat(child.props?.style);
        if (child.props?.testID !== cardId && style.zIndex != null) zHits.push({ type: typeof child.type === 'string' ? child.type : child.type?.name, testID: child.props?.testID, zIndex: style.zIndex });
        walkZ(child);
      }
    };
    walkZ(card);
    expect(zHits).toEqual([]);
    const siblings = card.parent.children.filter((child: { props?: { testID?: string } }) => child?.props?.testID);
    expect(siblings.map((child: { props: { testID: string } }) => child.props.testID)).toEqual(['admission-decor', 'admission-card']);
    expect(card.findAll((node: any) => node.props?.testID === 'admission-outline')).toHaveLength(0);
    const outline = decor.findByProps({ testID: 'admission-outline' });
    expect(outline.props.fill).toBe(palette.card);
    expect(outline.props.stroke).toBe(palette.cardLine);
    expect(outline.props.strokeWidth).toBe(1);
    expect(outline.props.d).toBe(sideNotchOutline(358, 400, 128, ADMISSION_NOTCH_RADIUS, ADMISSION_CORNER));
    expect(straightSegmentCrosses(outline.props.d, 128, 0, ADMISSION_NOTCH_RADIUS)).toBe(false);
    expect(straightSegmentCrosses(outline.props.d, 128, 358 - ADMISSION_NOTCH_RADIUS, 358)).toBe(false);
    const oldDiscs = card.findAll((node: any) => node.type === 'View' && flat(node.props.style).width === 16 && flat(node.props.style).borderRadius === 8);
    expect(oldDiscs).toHaveLength(0);
    const dots = card.findAll((node: any) => node.type === 'Circle' && node.props.r === 1);
    expect(dots.length).toBeGreaterThan(0);
    for (const dot of dots) expect(dot.props.fill).toBe(palette.perf);
  });

  it('最后一行把卡片撑高后，背景按新高度重画', async () => {
    const { ADMISSION_NOTCH_RADIUS, ADMISSION_CORNER, sideNotchOutline } = require('@/components/ticketOutline');
    let tree: any;
    await act(async () => {
      tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, createElement(FontScaleProvider, { forced: 2 }, createElement(RecordForm, { workId: 'w1' }))));
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    const card = tree.root.findByProps({ testID: 'admission-card' });
    const row = tree.root.findAll((node: any) => node.type === 'View' && node.props.onLayout && flat(node.props.style).height === 16)[0];
    const svg = () => tree.root.findByProps({ testID: 'admission-outline' }).parent;
    act(() => {
      row.props.onLayout({ nativeEvent: { layout: { x: 0, y: 120, width: 358, height: 16 } } });
      card.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 400 } } });
    });
    expect(svg().props.height).toBe(400);
    const svgMounts = require('react-native-svg').__mounts as { svg: number };
    const mounted = svgMounts.svg;
    expect(mounted).toBeGreaterThan(0);
    act(() => {
      card.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 438 } } });
    });
    expect(svg().props.height).toBe(438);
    expect(svgMounts.svg).toBe(mounted + 1);
    expect(svg().findByProps({ testID: 'admission-outline' }).props.d).toBe(sideNotchOutline(358, 438, 128, ADMISSION_NOTCH_RADIUS, ADMISSION_CORNER));
  });

  it('卡片变高后再量一次滚动，不用最后一行出现前的位置', async () => {
    let tree: any;
    await act(async () => {
      tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, createElement(FontScaleProvider, { forced: 2 }, createElement(RecordForm, { workId: 'w1' }))));
    });
    trees.push(tree);
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      tree.root.findByType('ScrollView').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 420 } } });
    });
    emitShow(280);
    const before = mockBridge.measures;
    expect(before).toBeGreaterThan(0);
    act(() => {
      tree.root.findByProps({ testID: 'admission-card' }).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 328, height: 520 } } });
    });
    expect(mockBridge.measures).toBeGreaterThan(before);
  });
});
