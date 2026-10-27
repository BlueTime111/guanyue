import { createElement } from 'react';

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { Image: host('Image'), Text: host('Text'), View: host('View') };
});

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('@/theme/Theme', () => ({
  useTheme: () => ({
    scheme: mockScheme,
    palette: { surface2: '#E7E2D6', text3: '#66625A', imageMissing: mockScheme === 'dark' ? '#3A3A3A' : '#E8E4DC', alphaMat: '#FFFFFF', imgMat: '#ECE8DE' },
  }),
}));

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { ImageFrame } = require('./frame');

function texts(tree: { root: { findAllByType: (type: string) => { props: { children?: unknown } }[] } }): string[] {
  return tree.root.findAllByType('Text').map((node) => String(node.props.children ?? ''));
}

describe('缺图占位', () => {
  it('IMG-F03 未传 fadeDuration 时默认 0，不再走安卓 300ms 淡入', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { fadeDuration?: number } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(ImageFrame, { uri: 'file://ok.jpg', width: 160, height: 90, radius: 12 }));
    });
    expect(tree!.root.findAllByType('Image')[0]?.props.fadeDuration).toBe(0);
    renderer.act(() => {
      tree.unmount();
    });
  });

  it('文件读不到时换成同尺寸灰底，并写图片无法显示', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { children?: unknown; onError?: () => void; style?: { width?: number; height?: number; backgroundColor?: string } } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(ImageFrame, { uri: 'missing', width: 320, height: 180, radius: 12 }));
    });
    renderer.act(() => {
      tree.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(texts(tree!)).toContain('图片无法显示');
    const box = tree!.root.findAllByType('View')[0]?.props.style;
    expect(box?.width).toBe(320);
    expect(box?.height).toBe(180);
    expect(box?.backgroundColor).toBe('#E8E4DC');
    renderer.act(() => {
      tree.unmount();
    });
    const onSettle = jest.fn();
    renderer.act(() => {
      tree = renderer.create(createElement(ImageFrame, { uri: 'missing', width: 704, height: 396, radius: 16, onSettle }));
    });
    renderer.act(() => {
      tree.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(texts(tree!)).toContain('图片无法显示');
    renderer.act(() => {
      tree.unmount();
    });
  });

  it('深色缺图占位用 #3A3A3A', () => {
    mockScheme = 'dark';
    let tree: { root: { findAllByType: (type: string) => { props: { onError?: () => void; style?: { backgroundColor?: string } } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(ImageFrame, { uri: 'missing', width: 160, height: 90, radius: 12 }));
    });
    renderer.act(() => {
      tree.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(tree!.root.findAllByType('View')[0]?.props.style?.backgroundColor).toBe('#3A3A3A');
    renderer.act(() => {
      tree.unmount();
    });
    mockScheme = 'light';
  });

  it('传了尺寸也要等 onLoad 才垫白，加载失败或换图都不垫白', () => {
    type Node = { props: { style?: { backgroundColor?: string; width?: number; height?: number }; onLoad?: () => void; onError?: () => void } };
    let tree: { root: { findAllByType: (type: string) => Node[] }; update: (node: unknown) => void; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(ImageFrame, { uri: 'file:///images/e/sticker.png', width: 80, height: 80, radius: 12, imageWidth: 80, imageHeight: 80 }));
    });
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    expect(tree!.root.findAllByType('View')[0]?.props.style?.backgroundColor).toBe('#ECE8DE');
    renderer.act(() => {
      tree!.root.findAllByType('Image')[0]?.props.onLoad?.();
    });
    expect(tree!.root.findAllByType('View')[0]?.props.style?.backgroundColor).toBe('#FFFFFF');
    renderer.act(() => {
      tree!.update(createElement(ImageFrame, { uri: 'file:///images/e/next.png', width: 80, height: 80, radius: 12, imageWidth: 80, imageHeight: 80 }));
    });
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      tree!.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    expect(tree!.root.findAllByType('View')[0]?.props.style?.backgroundColor).toBe('#E8E4DC');
    renderer.act(() => tree!.unmount());
  });

  it('contain 的超长透明 PNG 白底只在图上，框仍是 img-mat', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { style?: { backgroundColor?: string; position?: string; left?: string; top?: string; width?: string; height?: string; aspectRatio?: number }; onLoad?: () => void; onError?: () => void } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(
        createElement(ImageFrame, {
          uri: 'file:///images/e/sticker.png',
          width: 200,
          height: 500,
          radius: 12,
          resizeMode: 'contain',
          mat: '#ECE8DE',
          imageWidth: 400,
          imageHeight: 2000,
        }),
      );
    });
    expect(tree!.root.findAllByType('View')[0]?.props.style?.backgroundColor).toBe('#ECE8DE');
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      tree!.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => tree!.unmount());
    renderer.act(() => {
      tree = renderer.create(
        createElement(ImageFrame, {
          uri: 'file:///images/e/sticker.png',
          width: 200,
          height: 500,
          radius: 12,
          resizeMode: 'contain',
          mat: '#ECE8DE',
          imageWidth: 400,
          imageHeight: 2000,
        }),
      );
    });
    renderer.act(() => {
      tree!.root.findAllByType('Image')[0]?.props.onLoad?.();
    });
    expect(tree!.root.findAllByType('View')[0]?.props.style?.backgroundColor).toBe('#ECE8DE');
    const white = tree!.root.findAllByType('View').find((node) => node.props.style?.backgroundColor === '#FFFFFF');
    const { containPixels } = require('./timelineFrame');
    const pixels = containPixels(400 / 2000, 200, 500);
    expect(white?.props.style).toMatchObject({
      position: 'absolute',
      left: pixels.left,
      top: pixels.top,
      width: pixels.width,
      height: pixels.height,
    });
    expect(`${white?.props.style?.left ?? ''}`).not.toContain('%');
    renderer.act(() => tree!.unmount());
  });

  it('contain 且没传尺寸时，onLoad 之前不垫白', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { style?: { backgroundColor?: string }; onLoad?: (event: { nativeEvent: { source: { width: number; height: number } } }) => void } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(
        createElement(ImageFrame, {
          uri: 'file:///images/e/sticker.png',
          width: 200,
          height: 500,
          radius: 12,
          resizeMode: 'contain',
          mat: '#ECE8DE',
        }),
      );
    });
    expect(tree!.root.findAllByType('View')[0]?.props.style?.backgroundColor).toBe('#ECE8DE');
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      tree!.root.findAllByType('Image')[0]?.props.onLoad?.({ nativeEvent: { source: { width: 400, height: 2000 } } });
    });
    expect(tree!.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(true);
    renderer.act(() => tree!.unmount());
  });

  it('图还在时不显示占位文案', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { children?: unknown } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(ImageFrame, { uri: 'file://ok.jpg', width: 160, height: 90, radius: 12 }));
    });
    expect(texts(tree!)).not.toContain('图片无法显示');
    renderer.act(() => {
      tree.unmount();
    });
  });
});
