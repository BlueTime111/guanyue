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
    palette: { surface2: '#E7E2D6', text3: '#66625A', imageMissing: mockScheme === 'dark' ? '#3A3A3A' : '#E8E4DC' },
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
