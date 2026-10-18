import { readFileSync } from 'fs';
import { join } from 'path';

import { clearAllMemoryDrafts, readMemoryDraft, writeMemoryDraft } from '@/draft/memory';

const mockGates: Array<{
  resolve: (image: { path: string; width: number; height: number }) => void;
  reject: (error: Error) => void;
}> = [];
const mockCommits: Array<{ draft: string[] }> = [];

jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: { children?: unknown }, ref: unknown) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  const Pressable = React.forwardRef((props: any, ref: any) => {
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    const children = typeof props.children === 'function' ? props.children({ pressed: false }) : props.children;
    return h('Pressable', { ...props, style, ref }, children);
  });
  const listeners = { remove() {} };
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: host('TextInput'),
    Image: host('Image'),
    ScrollView: host('ScrollView'),
    Pressable,
    KeyboardAvoidingView: host('KeyboardAvoidingView'),
    ActivityIndicator: host('ActivityIndicator'),
    Modal: (props: { visible?: boolean; children?: unknown }) => (props.visible ? h('Modal', props, props.children) : null),
    Keyboard: { addListener: () => listeners },
    Platform: { OS: 'android', Version: 35, select: (options: { android?: unknown; default?: unknown }) => options.android ?? options.default },
    StyleSheet: { create: (styles: unknown) => styles, flatten: (style: unknown) => style ?? {}, hairlineWidth: 1, absoluteFill: {} },
    PixelRatio: { get: () => 3, getFontScale: () => 1, roundToNearestPixel: (value: number) => value },
    Dimensions: { get: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    BackHandler: { addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 32, bottom: 48, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: unknown) => h('Icon', props) };
});
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));
jest.mock('expo-router', () => ({ router: { back() {}, replace() {} }, useNavigation: () => ({ addListener: () => () => {}, dispatch() {} }) }));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: async () => ({ canceled: true, assets: [] }) }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg', PNG: 'png' } }));
jest.mock('expo-file-system', () => {
  class File {
    delete() {}
    bytes() { return Promise.resolve(new Uint8Array()); }
  }
  class Directory { create() {} }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } } };
});
jest.mock('@/time/Timezone', () => ({ usePhoneTime: () => ({ timeZone: 'Asia/Shanghai', now: 0 }) }));
jest.mock('@/db/repository', () => ({
  getWork: async () => ({ id: 'w1', title: '标记合集', type: 'MANGA', createdAt: 1, updatedAt: 1 }),
  getEntry: async () => null,
  entryExists: async () => false,
  readImageCacheRevision: async () => 0,
}));
jest.mock('@/images/commit', () => ({
  EntryImageCleanupError: class EntryImageCleanupError extends Error {},
  commitEntryImages: async (input: any) => {
    mockCommits.push({ draft: input.draft.slice() });
  },
}));
jest.mock('@/images/files', () => ({ removeImages: async () => {} }));
jest.mock('@/images/pick', () => ({
  launchRecordImagePicker: async () => ({ canceled: true, assets: [] }),
  storePickedStill: () => new Promise((resolve, reject) => {
    mockGates.push({ resolve, reject });
  }),
}));
jest.mock('@/screens/debugImport', () => ({
  debugImportCachedStills: async () => [],
  debugStageCachedStills: (spec?: string) => (
    spec ? spec.split(',').filter(Boolean).map((name) => ({ uri: `file:///cache/${name}`, width: 12, height: 12 })) : []
  ),
}));
jest.mock('@/screens/debugSeed', () => ({ debugSeedImages: () => [] }));
jest.mock('react-native-svg', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Circle: host('Circle'), Path: host('Path'), Line: host('Line') };
});

const { createElement } = require('react');
const renderer = require('react-test-renderer');
const { act } = renderer;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { ThemeProvider } = require('@/theme/Theme');
const { FontScaleProvider } = require('@/theme/scale');
const { RecordForm } = require('@/screens/RecordForm');

function textOf(node: { props: { children?: unknown } }): string {
  return ([] as unknown[]).concat(node.props.children).filter((child) => typeof child === 'string').join('');
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

type SaveNode = { type: string; props: { accessibilityLabel?: string; onPress?: () => void | Promise<void>; children?: unknown } };

function renderForm(stageStill?: string) {
  let tree: { root: { findAll: (pred: (node: SaveNode) => boolean) => SaveNode[] }; unmount: () => void };
  act(() => {
    tree = renderer.create(createElement(ThemeProvider, { forced: 'light' }, createElement(FontScaleProvider, { forced: 1 }, createElement(RecordForm, { workId: 'w1', stageStill }))));
  });
  return tree!;
}

function saveButton(tree: { root: { findAll: (pred: (node: SaveNode) => boolean) => SaveNode[] } }) {
  return tree.root.findAll((node) => node.type === 'Pressable' && node.props.accessibilityLabel === '保存记录' || node.type === 'Pressable' && node.props.accessibilityLabel === '正在保存…')[0];
}

describe('RecordForm.save', () => {
  beforeEach(() => {
    mockGates.length = 0;
    mockCommits.length = 0;
    clearAllMemoryDrafts();
    writeMemoryDraft('draft:entry:new:w1', JSON.stringify({
      note: '还在',
      images: [{ path: 'images/e/keep.jpg', width: 8, height: 8 }],
    }));
  });

  it('保存交给 intake.saveReady，页面不再自己数失败次数', () => {
    const source = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    const save = source.slice(source.indexOf('async function save()'), source.indexOf('async function addImage()'));
    expect(save).toContain('saveReady(');
    expect(save).not.toContain('failures()');
    expect(save).not.toContain('waitIdle(');
    expect(save).not.toContain('readyImages()');
  });

  it('处理中有图失败就不写库，按钮回到保存记录，草稿还在；再点只存成功的图', async () => {
    const tree = renderForm('ok.png,bad.png');
    await settle();
    expect(mockGates).toHaveLength(2);
    await act(async () => {
      await saveButton(tree)?.props.onPress?.();
    });
    mockGates[0]?.resolve({ path: 'images/tmp/ok.jpg', width: 4, height: 4 });
    mockGates[1]?.reject(new Error('read'));
    await settle();
    expect(mockCommits).toEqual([]);
    expect(saveButton(tree)?.props.accessibilityLabel).toBe('保存记录');
    const draft = JSON.parse(readMemoryDraft('draft:entry:new:w1') ?? '{}') as { note?: string; images?: { path: string }[] };
    expect(draft.note).toBe('还在');
    expect(draft.images?.map((image) => image.path)).toEqual(['images/e/keep.jpg', 'images/tmp/ok.jpg']);
    expect(tree.root.findAll((node) => node.type === 'Text').map(textOf).join('')).toContain('还在');
    await act(async () => {
      await saveButton(tree)?.props.onPress?.();
    });
    expect(mockCommits).toEqual([{ draft: ['images/e/keep.jpg', 'images/tmp/ok.jpg'] }]);
    act(() => tree.unmount());
  });

  it('连点保存只写一次库', async () => {
    clearAllMemoryDrafts();
    const tree = renderForm('only.png');
    await settle();
    expect(mockGates).toHaveLength(1);
    const button = saveButton(tree);
    let first: Promise<unknown> = Promise.resolve();
    let second: Promise<unknown> = Promise.resolve();
    act(() => {
      first = Promise.resolve(button?.props.onPress?.());
      second = Promise.resolve(button?.props.onPress?.());
    });
    mockGates[0]?.resolve({ path: 'images/tmp/only.jpg', width: 4, height: 4 });
    await act(async () => {
      await first;
      await second;
    });
    expect(mockCommits).toEqual([{ draft: ['images/tmp/only.jpg'] }]);
    act(() => tree.unmount());
  });
});
