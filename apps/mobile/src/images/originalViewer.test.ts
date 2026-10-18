import { createElement } from 'react';

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return {
    Image: host('Image'),
    View: host('View'),
    Pressable: host('Pressable'),
    Modal: (props: { visible?: boolean; children?: unknown }) => (props.visible ? h('Modal', props, props.children) : null),
    PanResponder: { create: (handlers: unknown) => ({ panHandlers: handlers }) },
    useWindowDimensions: () => ({ width: 1080, height: 2400, scale: 3, fontScale: 1 }),
  };
});
jest.mock('@/theme/Theme', () => ({
  useTheme: () => ({ palette: { viewerScrim: '#111111', alphaMat: '#FFFFFF' } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 44, right: 3, bottom: 20, left: 0 }),
}));
jest.mock('react-native-svg', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Line: host('Line') };
});

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { OriginalViewer } = require('./OriginalViewer');

describe('看原图的底', () => {
  it('透明 PNG 的白底只盖住 contain 出来的图，周围仍是黑幕', () => {
    const { containFractions } = require('./timelineFrame');
    let pngTree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string; position?: string; left?: number; top?: number; width?: number; height?: number; transform?: unknown }; onLoad?: (event: { nativeEvent: { source: { width: number; height: number } } }) => void; onPanResponderMove?: unknown } }> }; unmount: () => void };
    let jpegTree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string } } }> }; unmount: () => void };
    renderer.act(() => {
      pngTree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/sticker.png?v=1', imageWidth: 400, imageHeight: 2000, onClose: () => {} }));
      jpegTree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/land.jpg', imageWidth: 1600, imageHeight: 900, onClose: () => {} }));
    });
    const scrim = pngTree!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#111111');
    expect(scrim).toBeTruthy();
    expect(pngTree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBeUndefined();
    const rect = containFractions(400 / 2000, 1080 / 2400);
    const white = pngTree!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    expect(white?.props.style).toMatchObject({
      position: 'absolute',
      backgroundColor: '#FFFFFF',
      left: rect.left * 1080,
      top: rect.top * 2400,
      width: rect.width * 1080,
      height: rect.height * 2400,
      transform: [{ translateY: 0 }, { scale: 1 }],
    });
    expect(white?.props.onPanResponderMove).toEqual(expect.any(Function));
    expect(scrim?.props.onPanResponderMove).toBeUndefined();
    expect(pngTree!.root.findAllByType('Image')[0]?.props.style).toMatchObject({
      width: rect.width * 1080,
      height: rect.height * 2400,
    });
    expect(jpegTree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBeUndefined();
    expect(jpegTree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      pngTree!.unmount();
      jpegTree!.unmount();
    });
  });

  it('还不知道像素尺寸时，onLoad 之后才垫上那一块白', () => {
    const { containFractions } = require('./timelineFrame');
    let tree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string; left?: number }; onLoad?: (event: { nativeEvent: { source: { width: number; height: number } } }) => void } }> }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/sticker.png', onClose: () => {} }));
    });
    expect(tree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBeUndefined();
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      tree!.root.findAllByType('Image')[0]?.props.onLoad?.({ nativeEvent: { source: { width: 1000, height: 1000 } } });
    });
    const rect = containFractions(1, 1080 / 2400);
    const white = tree!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    expect(white?.props.style).toMatchObject({
      left: rect.left * 1080,
      top: rect.top * 2400,
      width: rect.width * 1080,
      height: rect.height * 2400,
    });
    renderer.act(() => tree!.unmount());
  });
});

describe('看原图关闭按钮', () => {
  it('44dp 半透明黑圆，白色两条线，停在安全区下方，不盖住挖孔', () => {
    let tree: { root: { findAllByType: (type: string) => Array<{ props: Record<string, unknown> }> }; unmount: () => void };
    const onClose = jest.fn();
    renderer.act(() => {
      tree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/land.jpg', onClose }));
    });
    const close = tree!.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === '关闭');
    const style = close?.props.style as {
      top?: number;
      right?: number;
      width?: number;
      height?: number;
      borderRadius?: number;
      backgroundColor?: string;
    };
    expect(close?.props.accessibilityRole).toBe('button');
    expect(style.top).toBe(52);
    expect(style.right).toBe(19);
    expect(style.top).toBeGreaterThan(44);
    expect(style.width).toBe(44);
    expect(style.height).toBe(44);
    expect(close?.props.hitSlop).toBe(2);
    expect((style.width ?? 0) + 2 * (close?.props.hitSlop as number)).toBeGreaterThanOrEqual(48);
    expect(style.borderRadius).toBe(22);
    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0.5)');
    const lines = tree!.root.findAllByType('Line');
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line.props.stroke).toBe('#FFFFFF');
      expect(line.props.strokeWidth).toBe(2);
    }
    expect(lines[0]?.props).toMatchObject({ x1: 15, y1: 15, x2: 29, y2: 29 });
    expect(lines[1]?.props).toMatchObject({ x1: 29, y1: 15, x2: 15, y2: 29 });
    expect(tree!.root.findAllByType('Text')).toHaveLength(0);
    const press = close?.props.onPress;
    renderer.act(() => {
      if (typeof press === 'function') press();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    renderer.act(() => tree!.unmount());
  });
});
