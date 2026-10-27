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
    const { containPixels } = require('./timelineFrame');
    let pngTree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string; position?: string; left?: number; top?: number; width?: number; height?: number; transform?: unknown }; pointerEvents?: string; onLoad?: (event: { nativeEvent: { source: { width: number; height: number } } }) => void; onError?: () => void; onPanResponderMove?: unknown } }> }; update: (node: unknown) => void; unmount: () => void };
    let jpegTree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string } } }> }; unmount: () => void };
    renderer.act(() => {
      pngTree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/sticker.png?v=1', imageWidth: 400, imageHeight: 2000, onClose: () => {} }));
      jpegTree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/land.jpg', imageWidth: 1600, imageHeight: 900, onClose: () => {} }));
    });
    const scrim = pngTree!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#111111');
    expect(scrim).toBeTruthy();
    expect(pngTree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBeUndefined();
    expect(pngTree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      pngTree!.root.findAllByType('Image')[0]?.props.onLoad?.({ nativeEvent: { source: { width: 400, height: 2000 } } });
    });
    const rect = containPixels(400 / 2000, 1080, 2400);
    const white = pngTree!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    expect(white?.props.style).toMatchObject({
      position: 'absolute',
      backgroundColor: '#FFFFFF',
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      transform: [{ translateY: 0 }, { scale: 1 }],
    });
    expect(white?.props.pointerEvents).toBe('none');
    expect(white?.props.onPanResponderMove).toBeUndefined();
    expect(scrim?.props.onPanResponderMove).toEqual(expect.any(Function));
    expect(pngTree!.root.findAllByType('Image')[0]?.props.style).toMatchObject({
      width: rect.width,
      height: rect.height,
    });
    expect(jpegTree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBeUndefined();
    expect(jpegTree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      pngTree!.update(createElement(OriginalViewer, { uri: 'file:///images/e/next.png?v=2', imageWidth: 400, imageHeight: 2000, onClose: () => {} }));
    });
    expect(pngTree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      pngTree!.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(pngTree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      pngTree!.unmount();
      jpegTree!.unmount();
    });
  });

  it('还不知道像素尺寸时，onLoad 之后才垫上那一块白', () => {
    const { containPixels } = require('./timelineFrame');
    let tree: { root: { findAllByType: (type: string) => Array<{ props: { style?: { backgroundColor?: string; left?: number }; onLoad?: (event: { nativeEvent: { source: { width: number; height: number } } }) => void } }> }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/sticker.png', onClose: () => {} }));
    });
    expect(tree!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).toBeUndefined();
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      tree!.root.findAllByType('Image')[0]?.props.onLoad?.({ nativeEvent: { source: { width: 1000, height: 1000 } } });
    });
    const rect = containPixels(1, 1080, 2400);
    const white = tree!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    expect(white?.props.style).toMatchObject({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    });
    renderer.act(() => tree!.unmount());
  });
});

describe('看原图的手势在黑幕上', () => {
  function scrimOf(tree: { root: { findAllByType: (type: string) => Array<{ props: Record<string, unknown> }> } }) {
    return tree.root.findAllByType('View').find((node) => {
      const style = node.props.style as { backgroundColor?: string } | undefined;
      return style?.backgroundColor === '#111111';
    });
  }

  it('从黑色区域起手下滑会关闭，双指缩放作用在图和白底上', () => {
    const onClose = jest.fn();
    let tree: { root: { findAllByType: (type: string) => Array<{ props: Record<string, unknown>; parent?: { props: Record<string, unknown> } }> }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/sticker.png', imageWidth: 400, imageHeight: 2000, onClose }));
    });
    const scrim = scrimOf(tree!);
    expect(tree!.root.findAllByType('View').some((node) => (node.props.style as { backgroundColor?: string } | undefined)?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      (scrim?.props.onPanResponderRelease as (event: unknown, gesture: { dy: number }) => void)?.({}, { dy: 80 });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    renderer.act(() => {
      (tree!.root.findAllByType('Image')[0]?.props.onLoad as ((event: { nativeEvent: { source: { width: number; height: number } } }) => void) | undefined)?.({ nativeEvent: { source: { width: 400, height: 2000 } } });
    });
    const white = () => tree.root.findAllByType('View').find((node) => (node.props.style as { backgroundColor?: string } | undefined)?.backgroundColor === '#FFFFFF');
    renderer.act(() => {
      (scrim?.props.onPanResponderGrant as (event: { nativeEvent: { touches: { pageX: number; pageY: number }[] } }) => void)?.({
        nativeEvent: { touches: [{ pageX: 0, pageY: 0 }, { pageX: 100, pageY: 0 }] },
      });
      (scrim?.props.onPanResponderMove as (event: { nativeEvent: { touches: { pageX: number; pageY: number }[] } }, gesture: { dy: number }) => void)?.(
        { nativeEvent: { touches: [{ pageX: 0, pageY: 0 }, { pageX: 200, pageY: 0 }] } },
        { dy: 0 },
      );
    });
    expect((white()?.props.style as { transform?: unknown }).transform).toEqual([{ translateY: 0 }, { scale: 2 }]);
    expect(tree!.root.findAllByType('Image')[0]?.props.style).toMatchObject({
      width: (white()?.props.style as { width?: number }).width,
      height: (white()?.props.style as { height?: number }).height,
    });
    renderer.act(() => tree!.unmount());
  });

  it('还不知道尺寸时，黑幕上的下滑和缩放仍然可用', () => {
    const onClose = jest.fn();
    let tree: { root: { findAllByType: (type: string) => Array<{ props: Record<string, unknown>; parent?: unknown }> }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(OriginalViewer, { uri: 'file:///images/e/sticker.png', onClose }));
    });
    const scrim = scrimOf(tree!);
    expect(scrim?.props.onPanResponderMove).toEqual(expect.any(Function));
    expect(tree!.root.findAllByType('View').some((node) => (node.props.style as { backgroundColor?: string } | undefined)?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      (scrim?.props.onPanResponderRelease as (event: unknown, gesture: { dy: number }) => void)?.({}, { dy: 90 });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    renderer.act(() => {
      (scrim?.props.onPanResponderGrant as (event: { nativeEvent: { touches: { pageX: number; pageY: number }[] } }) => void)?.({
        nativeEvent: { touches: [{ pageX: 10, pageY: 10 }, { pageX: 110, pageY: 10 }] },
      });
      (scrim?.props.onPanResponderMove as (event: { nativeEvent: { touches: { pageX: number; pageY: number }[] } }, gesture: { dy: number }) => void)?.(
        { nativeEvent: { touches: [{ pageX: 10, pageY: 10 }, { pageX: 210, pageY: 10 }] } },
        { dy: 0 },
      );
    });
    const scaled = tree!.root.findAllByType('View').find((node) => JSON.stringify((node.props.style as { transform?: unknown } | undefined)?.transform)?.includes('"scale":2'));
    expect(scaled?.props.pointerEvents).toBe('none');
    expect((scaled?.props.style as { transform?: unknown }).transform).toEqual([{ translateY: 0 }, { scale: 2 }]);
    const image = tree!.root.findAllByType('Image')[0];
    expect(image?.props.style).toMatchObject({
      width: (scaled?.props.style as { width?: number }).width,
      height: (scaled?.props.style as { height?: number }).height,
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
