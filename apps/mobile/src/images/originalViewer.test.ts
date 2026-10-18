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
  it('透明 PNG 铺在白底上，JPEG 仍透出幕布', () => {
    let pngTree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string } } }> }; unmount: () => void };
    let jpegTree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string } } }> }; unmount: () => void };
    renderer.act(() => {
      pngTree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/sticker.png?v=1', onClose: () => {} }));
      jpegTree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/land.jpg', onClose: () => {} }));
    });
    expect(pngTree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBe('#FFFFFF');
    expect(jpegTree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBeUndefined();
    renderer.act(() => {
      pngTree!.unmount();
      jpegTree!.unmount();
    });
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
