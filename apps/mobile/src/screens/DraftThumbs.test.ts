import { createElement } from 'react';

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { View: host('View'), Text: host('Text'), Pressable: host('Pressable'), Image: host('Image') };
});
jest.mock('@/theme/Theme', () => ({
  useTheme: () => ({ palette: { surface2: '#eee', text3: '#666', imageMissing: '#ddd' } }),
}));
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => path }));
jest.mock('@/images/frame', () => {
  const { createElement: h } = require('react');
  return { ImageFrame: (props: { children?: unknown }) => h('ImageFrame', props) };
});

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { DraftThumbs } = require('./DraftThumbs');

const images = [{ path: 'images/e/a.jpg' }, { path: 'images/e/b.jpg' }, { path: 'images/e/c.jpg' }];

function render() {
  let tree: { root: { findAllByType: (type: string) => { props: Record<string, unknown> }[] }; unmount: () => void };
  renderer.act(() => {
    tree = renderer.create(
      createElement(DraftThumbs, {
        images,
        width: 292,
        ink: '#3d7a5a',
        text: '#222',
        card: '#fff',
        onMove: () => {},
        onRemove: () => {},
      }),
    );
  });
  return tree!;
}

describe('编辑页缩略图', () => {
  it('IMG-A07 一行三格 1:1、圆角 12、间距 8，首张没有前移，末张没有后移', () => {
    const tree = render();
    const row = tree.root.findAllByType('View')[0];
    expect(row?.props.style).toEqual({ flexDirection: 'row', flexWrap: 'wrap', gap: 8 });
    const frames = tree.root.findAllByType('ImageFrame');
    expect(frames).toHaveLength(3);
    for (const frame of frames) {
      expect(frame.props.width).toBe(frame.props.height);
      expect(frame.props.width).toBeCloseTo((292 - 16) / 3);
      expect(frame.props.radius).toBe(12);
    }
    const labels = tree.root.findAllByType('Pressable').map((node) => String(node.props.accessibilityLabel));
    expect(labels).toContain('删除第 1 张图片');
    expect(labels).toContain('删除第 3 张图片');
    expect(labels).not.toContain('第 1 张图片前移');
    expect(labels).toContain('第 1 张图片后移');
    expect(labels).toContain('第 2 张图片前移');
    expect(labels).toContain('第 2 张图片后移');
    expect(labels).toContain('第 3 张图片前移');
    expect(labels).not.toContain('第 3 张图片后移');
    const moves = tree.root.findAllByType('Pressable').filter((node) => String(node.props.accessibilityLabel).includes('图片前移') || String(node.props.accessibilityLabel).includes('图片后移'));
    for (const move of moves) {
      expect(move.props.style).toMatchObject({ width: 48, height: 48 });
    }
    renderer.act(() => tree.unmount());
  });
});
