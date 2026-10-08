import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { Image: host('Image'), Text: host('Text'), View: host('View') };
});
jest.mock('@/theme/Theme', () => ({
  useTheme: () => ({ palette: { surface2: '#eee', text3: '#666', imageMissing: '#ddd', imgMat: '#ECE8DE' } }),
}));
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => `file:///${path}` }));

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { EntryImages } = require('./EntryImages');
const { ImageFrame } = require('@/images/frame');
const { entryImageAspect, entryImageStackHeight } = require('@/image');
const { SHARE_IMAGE_GAP_PX } = require('@/share/canvas');

describe('正文插图', () => {
  it('IMG-A01 超宽整张铺满，超长竖图图框收到 0.4 并 contain', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { style?: { aspectRatio?: number; backgroundColor?: string }; resizeMode?: string } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(
        createElement(EntryImages, {
          paths: ['images/e/wide.jpg', 'images/e/tall.jpg', 'images/e/shot.jpg'],
          sizes: [
            { width: 3000, height: 1000 },
            { width: 1000, height: 3000 },
            { width: 1080, height: 2400 },
          ],
        }),
      );
    });
    const frames = tree!.root.findAllByType('View').filter((node) => node.props.style?.aspectRatio != null);
    expect(frames.map((node) => node.props.style?.aspectRatio)).toEqual([3, 0.4, 1080 / 2400]);
    const images = tree!.root.findAllByType('Image');
    expect(images.map((node) => node.props.resizeMode)).toEqual(['cover', 'contain', 'cover']);
    expect(frames[1]?.props.style?.backgroundColor).toBe('#ECE8DE');
    expect(frames[0]?.props.style?.backgroundColor).not.toBe('#ECE8DE');
    renderer.act(() => tree.unmount());
  });

  it('IMG-A17 宽高未知先按 16:9 cover，补到真实宽高后换成真实比例', () => {
    let tree!: { root: { findAllByType: (type: string) => { props: { style?: { aspectRatio?: number }; resizeMode?: string } }[] }; unmount: () => void; update: (node: unknown) => void };
    renderer.act(() => {
      tree = renderer.create(createElement(EntryImages, { paths: ['images/e/a.jpg'] }));
    });
    const frame = () => tree.root.findAllByType('View').filter((node) => node.props.style?.aspectRatio != null)[0];
    expect(frame()?.props.style?.aspectRatio).toBeCloseTo(16 / 9);
    expect(tree.root.findAllByType('Image')[0]?.props.resizeMode).toBe('cover');
    renderer.act(() => {
      tree.update(createElement(EntryImages, { paths: ['images/e/a.jpg'], sizes: [{ width: 1080, height: 2400 }] }));
    });
    expect(frame()?.props.style?.aspectRatio).toBeCloseTo(0.45);
    expect(tree.root.findAllByType('Image')[0]?.props.resizeMode).toBe('cover');
    renderer.act(() => tree.unmount());
  });

  it('缺一边或一边不是正数时，时间线和详情按 16:9 cover', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { style?: { aspectRatio?: number }; resizeMode?: string } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(
        createElement(EntryImages, {
          paths: ['images/e/w.jpg', 'images/e/h.jpg', 'images/e/z.jpg', 'images/e/ok.jpg'],
          sizes: [
            { width: 1920, height: null },
            { width: null, height: 1080 },
            { width: 0, height: 1080 },
            { width: 1920, height: 1080 },
          ],
        }),
      );
    });
    const frames = tree!.root.findAllByType('View').filter((node) => node.props.style?.aspectRatio != null);
    expect(frames.map((node) => node.props.style?.aspectRatio)).toEqual([16 / 9, 16 / 9, 16 / 9, 1920 / 1080]);
    expect(tree!.root.findAllByType('Image').map((node) => node.props.resizeMode)).toEqual(['cover', 'cover', 'cover', 'cover']);
    renderer.act(() => tree.unmount());
  });

  it('IMG-F05 首帧就是最终比例，没有高度 0 的占位', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/EntryImages.tsx'), 'utf8');
    expect(source).toContain('aspectRatio={ratio}');
    expect(source).not.toContain('height: 0');
    let tree: { root: { findAllByType: (type: string) => { props: { style?: { aspectRatio?: number; height?: number } } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(createElement(EntryImages, { paths: ['images/e/a.jpg'], sizes: [{ width: 1600, height: 900 }] }));
    });
    const frames = tree!.root.findAllByType('View').filter((node) => node.props.style?.aspectRatio != null);
    expect(frames).toHaveLength(1);
    expect(frames[0]?.props.style?.aspectRatio).toBeCloseTo(1600 / 900);
    expect(frames[0]?.props.style?.height).toBeUndefined();
    renderer.act(() => tree.unmount());
  });

  it('超宽图框高小于 24 时圆角取框高的一半', () => {
    const { frameCornerRadius } = require('@/image');
    let tree: {
      root: { findAllByType: (type: string) => { props: { style?: { aspectRatio?: number; borderRadius?: number; height?: number }; onLayout?: (event: { nativeEvent: { layout: { height: number } } }) => void }; parent: { props: { onLayout?: (event: { nativeEvent: { layout: { height: number } } }) => void } } | null }[] };
      unmount: () => void;
    };
    renderer.act(() => {
      tree = renderer.create(
        createElement(EntryImages, {
          paths: ['images/e/wide.jpg', 'images/e/normal.jpg'],
          sizes: [
            { width: 2400, height: 100 },
            { width: 1600, height: 900 },
          ],
        }),
      );
    });
    const frames = () => tree.root.findAllByType('View').filter((node) => node.props.style?.aspectRatio != null);
    const slots = () => tree.root.findAllByType('View').filter((node) => typeof node.props.onLayout === 'function');
    expect(frames().map((node) => node.props.style?.borderRadius)).toEqual([12, 12]);
    expect(slots()).toHaveLength(2);
    renderer.act(() => {
      slots()[0]?.props.onLayout?.({ nativeEvent: { layout: { height: 20 } } });
      slots()[1]?.props.onLayout?.({ nativeEvent: { layout: { height: 180 } } });
    });
    expect(frames()[0]?.props.style?.borderRadius).toBe(frameCornerRadius(12, 20));
    expect(frames()[0]?.props.style?.borderRadius).toBe(10);
    expect(frames()[1]?.props.style?.borderRadius).toBe(12);
    expect(frames()[0]?.props.style?.height).toBeUndefined();
    renderer.act(() => tree.unmount());
  });

  it('三张图竖排时，从第 2 张起 marginTop 8，总高等于各图高之和加 16', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/EntryImages.tsx'), 'utf8');
    expect(source).toContain('entryImageStackHeight(');
    const heights = [120, 80, 40];
    const gaps = heights.map((height, index) => {
      const through = entryImageStackHeight(heights.slice(0, index + 1));
      const before = entryImageStackHeight(heights.slice(0, index));
      return through - before - height;
    });
    expect(entryImageStackHeight(heights)).toBe(heights.reduce((sum, height) => sum + height, 0) + 16);
    expect(gaps).toEqual([0, 8, 8]);
    expect(SHARE_IMAGE_GAP_PX).toBe(28);
    let tree: {
      root: {
        findAllByType: (type: string) => {
          props: { style?: { aspectRatio?: number; marginTop?: number; gap?: number; width?: string } };
          parent: { parent: { props: { style?: { marginTop?: number } } } | null; props: { style?: { marginTop?: number } } } | null;
        }[];
      };
      unmount: () => void;
    };
    renderer.act(() => {
      tree = renderer.create(
        createElement(EntryImages, {
          paths: ['images/e/a.jpg', 'images/e/b.jpg', 'images/e/c.jpg'],
          sizes: [
            { width: 3, height: 4 },
            { width: 1, height: 3 },
            { width: 3, height: 1 },
          ],
        }),
      );
    });
    const shots = tree!.root.findAllByType(ImageFrame);
    expect(shots).toHaveLength(3);
    const shown = [
      { width: 3, height: 4 },
      { width: 1, height: 3 },
      { width: 3, height: 1 },
    ].map((size) => 1 / entryImageAspect(size.width, size.height));
    const renderedGaps = shown.map((height, index) => {
      const through = entryImageStackHeight(shown.slice(0, index + 1));
      const before = entryImageStackHeight(shown.slice(0, index));
      return through - before - height;
    });
    expect(shots.map((node) => node.parent?.props.style?.marginTop ?? 0)).toEqual(renderedGaps);
    const stack = tree!.root.findAllByType('View').find((node) => node.props.style?.width === '100%');
    expect(stack?.props.style?.gap).toBeUndefined();
    renderer.act(() => tree.unmount());
  });
});
