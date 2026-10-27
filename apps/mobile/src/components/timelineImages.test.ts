import { createElement } from 'react';

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  const Pressable = (props: { children?: unknown; style?: unknown }) => h('Pressable', props, props.children);
  return {
    Image: host('Image'),
    Text: host('Text'),
    View: host('View'),
    Pressable,
    Modal: (props: { visible?: boolean; children?: unknown }) => (props.visible ? h('Modal', props, props.children) : null),
    PanResponder: { create: (handlers: unknown) => ({ panHandlers: handlers }) },
    useWindowDimensions: () => ({ width: 1080, height: 2400, scale: 2.625, fontScale: 1 }),
  };
});
jest.mock('@/theme/Theme', () => ({
  useTheme: () => ({ palette: { imgMat: '#ECE8DE', alphaMat: '#FFFFFF' } }),
}));
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => `file:///${path}` }));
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
const { TimelineImages } = require('./TimelineImages');
const { EntryImages } = require('./EntryImages');

type Frame = {
  props: {
    style?: { aspectRatio?: number; backgroundColor?: string; borderRadius?: number; overflow?: string; height?: number | string; width?: unknown; top?: number | string; right?: number; left?: number | string; position?: string };
    resizeMode?: string;
    fadeDuration?: number;
    accessibilityRole?: string;
    accessibilityLabel?: string;
    onPress?: () => void;
    onLayout?: (event: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } }) => void;
    source?: { uri?: string; cache?: string };
    children?: unknown;
    onLoad?: () => void;
    onError?: () => void;
  };
};

function loadImages(tree: { root: { findAllByType: (type: string) => Frame[] } }) {
  renderer.act(() => {
    for (const image of tree.root.findAllByType('Image')) image.props.onLoad?.();
  });
}

function frames(tree: { root: { findAllByType: (type: string) => Frame[] } }) {
  return tree.root.findAllByType('View').filter((node: Frame) => node.props.style?.aspectRatio != null);
}

describe('透明 PNG 的白底', () => {
  it('时间线和详情把 PNG 放在白底上，JPEG 仍用 img-mat', () => {
    let timeline: { root: { findAllByType: (type: string) => Frame[] }; update: (node: unknown) => void; unmount: () => void };
    let detail: { root: { findAllByType: (type: string) => Frame[] }; update: (node: unknown) => void; unmount: () => void };
    renderer.act(() => {
      timeline = renderer.create(createElement(TimelineImages, { paths: ['images/e/sticker.png'], sizes: [{ width: 1920, height: 1920 }] }));
      detail = renderer.create(createElement(EntryImages, { paths: ['images/e/sticker.png'], sizes: [{ width: 1920, height: 1920 }] }));
    });
    expect(timeline!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    expect(detail!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    loadImages(timeline!);
    loadImages(detail!);
    const timelineBox = timeline!.root.findAllByType('View').find((node) => node.props.style?.aspectRatio != null);
    expect(timelineBox?.props.style?.backgroundColor).toBe('#FFFFFF');
    const detailBox = detail!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    expect(detailBox).toBeTruthy();
    renderer.act(() => {
      timeline!.update(createElement(TimelineImages, { paths: ['images/e/next.png'], sizes: [{ width: 1920, height: 1920 }] }));
      detail!.update(createElement(EntryImages, { paths: ['images/e/next.png'], sizes: [{ width: 1920, height: 1920 }] }));
    });
    expect(timeline!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    expect(detail!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      timeline!.unmount();
      detail!.unmount();
    });
  });

  it('超长竖 PNG 的白底只盖住 contain 出来的图，左右留 img-mat', () => {
    let timeline: { root: { findAllByType: (type: string) => Frame[] }; unmount: () => void };
    let detail: { root: { findAllByType: (type: string) => Frame[] }; unmount: () => void };
    renderer.act(() => {
      timeline = renderer.create(createElement(TimelineImages, { paths: ['images/e/sticker.png'], sizes: [{ width: 900, height: 1950 }] }));
      detail = renderer.create(createElement(EntryImages, { paths: ['images/e/sticker.png'], sizes: [{ width: 400, height: 2000 }] }));
    });
    const timelineFrame = timeline!.root.findAllByType('View').find((node) => node.props.style?.aspectRatio != null);
    expect(timelineFrame?.props.style?.backgroundColor).toBe('#ECE8DE');
    const timelinePress = timeline!.root.findAllByType('Pressable')[0];
    renderer.act(() => {
      timelinePress?.props.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 500 } } });
    });
    expect(timeline!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      timeline!.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(timeline!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    loadImages(timeline!);
    const { containPixels } = require('@/images/timelineFrame');
    const timelineWhite = timeline!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    const timelinePixels = containPixels(900 / 1950, 400, 500);
    expect(timelineWhite?.props.style).toMatchObject({
      position: 'absolute',
      backgroundColor: '#FFFFFF',
      left: timelinePixels.left,
      top: timelinePixels.top,
      width: timelinePixels.width,
      height: timelinePixels.height,
    });
    expect(`${timelineWhite?.props.style?.left ?? ''}`).not.toContain('%');
    expect(timeline!.root.findAllByType('Image')[0]?.props.style?.backgroundColor).not.toBe('#FFFFFF');
    const detailFrame = detail!.root.findAllByType('View').find((node) => node.props.style?.aspectRatio != null);
    expect(detailFrame?.props.style?.backgroundColor).toBe('#ECE8DE');
    const detailHost = detail!.root.findAllByType('View').find((node) => node.props.style?.aspectRatio != null);
    renderer.act(() => {
      detailHost?.props.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 1000 } } });
    });
    expect(detail!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    loadImages(detail!);
    const detailWhite = detail!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    const detailPixels = containPixels(400 / 2000, 400, 1000);
    expect(detailWhite?.props.style).toMatchObject({
      position: 'absolute',
      backgroundColor: '#FFFFFF',
      left: detailPixels.left,
      top: detailPixels.top,
      width: detailPixels.width,
      height: detailPixels.height,
    });
    renderer.act(() => {
      timeline!.unmount();
      detail!.unmount();
    });
  });
});

describe('时间线插图', () => {
  const samples = [
    { name: '16:9', width: 1600, height: 900, aspect: 16 / 9 },
    { name: '4:3', width: 1600, height: 1200, aspect: 4 / 3 },
    { name: '1:1', width: 800, height: 800, aspect: 1 },
    { name: '4:5', width: 800, height: 1000, aspect: 0.8 },
    { name: '3:4', width: 750, height: 1000, aspect: 0.8 },
    { name: '9:19.5', width: 900, height: 1950, aspect: 0.8 },
  ];

  it('IMG-01 图框 aspectRatio = max(r, 0.8)，contain，圆角 12，img-mat，无角标', () => {
    let tree: { root: { findAllByType: (type: string) => Frame[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(
        createElement(TimelineImages, {
          paths: samples.map((item) => `images/e/${item.name}.jpg`),
          sizes: samples.map((item) => ({ width: item.width, height: item.height })),
        }),
      );
    });
    const boxes = frames(tree!);
    expect(boxes.map((node) => node.props.style?.aspectRatio)).toEqual(samples.map((item) => item.aspect));
    for (const box of boxes) {
      expect(box.props.style?.overflow).toBe('hidden');
      expect(box.props.style?.borderRadius).toBe(12);
      expect(box.props.style?.backgroundColor).toBe('#ECE8DE');
      expect(box.props.style?.width).toBe('100%');
      expect(box.props.style?.height).toBeUndefined();
    }
    const images = tree!.root.findAllByType('Image');
    expect(images.map((node) => node.props.resizeMode)).toEqual(samples.map(() => 'contain'));
    expect(images.every((node) => node.props.fadeDuration === 0)).toBe(true);
    const buttons = tree!.root.findAllByType('Pressable');
    expect(buttons).toHaveLength(samples.length);
    for (const button of buttons) {
      expect(button.props.accessibilityRole).toBe('imagebutton');
      expect(button.props.accessibilityLabel).toBe('图片，点按查看大图');
    }
    expect(tree!.root.findAllByType('Text').map((node) => String(node.props.children ?? '')).join('')).not.toContain('查看原图');
    renderer.act(() => tree.unmount());
  });

  it('IMG-03 点开是整张原图；9:19.5 在详情页仍按真实比例，不收到 0.8', () => {
    let timeline: { root: { findAllByType: (type: string) => Frame[] }; unmount: () => void };
    let detail: { root: { findAllByType: (type: string) => Frame[] }; unmount: () => void };
    renderer.act(() => {
      timeline = renderer.create(
        createElement(TimelineImages, { paths: ['images/e/long.jpg'], sizes: [{ width: 900, height: 1950 }], revision: '3-60' }),
      );
      detail = renderer.create(
        createElement(EntryImages, { paths: ['images/e/long.jpg'], sizes: [{ width: 900, height: 1950 }], revision: '3-60' }),
      );
    });
    expect(frames(timeline!)[0]?.props.style?.aspectRatio).toBeCloseTo(0.8);
    expect(timeline!.root.findAllByType('Image')[0]?.props.resizeMode).toBe('contain');
    expect(timeline!.root.findAllByType('Image')[0]?.props.source?.uri).toBe('file:///images/e/long.jpg?v=3-60');
    expect(timeline!.root.findAllByType('Image')[0]?.props.source?.cache).toBeUndefined();
    expect(detail!.root.findAllByType('Image')[0]?.props.source?.uri).toBe('file:///images/e/long.jpg?v=3-60');
    expect(frames(detail!)[0]?.props.style?.aspectRatio).toBeCloseTo(900 / 1950);
    expect(detail!.root.findAllByType('Image')[0]?.props.resizeMode).toBe('cover');
    expect(timeline!.root.findAllByType('Modal')).toHaveLength(0);
    renderer.act(() => {
      timeline!.root.findAllByType('Pressable')[0]?.props.onPress?.();
    });
    const opened = timeline!.root.findAllByType('Modal');
    expect(opened).toHaveLength(1);
    const full = timeline!.root.findAllByType('Image').find((node) => node.props.source?.uri === 'file:///images/e/long.jpg?v=3-60' && node.props.resizeMode === 'contain');
    expect(full).toBeTruthy();
    const close = timeline!.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === '关闭');
    expect(close?.props.accessibilityRole).toBe('button');
    expect(close?.props.style?.top).toBe(52);
    expect(close?.props.style?.right).toBe(19);
    expect(close?.props.style?.top).not.toBe(48);
    expect(close?.props.style?.width).toBe(44);
    expect(close?.props.style?.height).toBe(44);
    expect(close?.props.style?.borderRadius).toBe(22);
    expect(close?.props.style?.backgroundColor).toBe('rgba(0, 0, 0, 0.5)');
    renderer.act(() => {
      timeline.unmount();
      detail.unmount();
    });
  });

  it('宽高未知先 16:9 cover，补到 9:19.5 后换成 0.8 contain', () => {
    let tree: { root: { findAllByType: (type: string) => Frame[] }; update: (node: unknown) => void; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(TimelineImages, { paths: ['images/e/a.jpg'] }));
    });
    expect(frames(tree!)[0]?.props.style?.aspectRatio).toBeCloseTo(16 / 9);
    expect(tree!.root.findAllByType('Image')[0]?.props.resizeMode).toBe('cover');
    renderer.act(() => {
      tree.update(createElement(TimelineImages, { paths: ['images/e/a.jpg'], sizes: [{ width: 900, height: 1950 }] }));
    });
    expect(frames(tree!)[0]?.props.style?.aspectRatio).toBeCloseTo(0.8);
    expect(tree!.root.findAllByType('Image')[0]?.props.resizeMode).toBe('contain');
    renderer.act(() => tree.unmount());
  });
});