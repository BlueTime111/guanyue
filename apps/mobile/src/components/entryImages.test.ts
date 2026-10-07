import { createElement } from 'react';

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { Image: host('Image'), Text: host('Text'), View: host('View') };
});
jest.mock('@/theme/Theme', () => ({
  useTheme: () => ({ palette: { surface2: '#eee', text3: '#666', imageMissing: '#ddd' } }),
}));
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => `file:///${path}` }));

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { EntryImages } = require('./EntryImages');

describe('正文插图', () => {
  it('IMG-A01 超宽超高按夹紧后的比例 cover 居中', () => {
    let tree: { root: { findAllByType: (type: string) => { props: { style?: { aspectRatio?: number }; resizeMode?: string } }[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(
        createElement(EntryImages, {
          paths: ['images/e/wide.jpg', 'images/e/tall.jpg'],
          sizes: [
            { width: 3000, height: 1000 },
            { width: 1000, height: 3000 },
          ],
        }),
      );
    });
    const frames = tree!.root.findAllByType('View').filter((node) => node.props.style?.aspectRatio != null);
    expect(frames.map((node) => node.props.style?.aspectRatio)).toEqual([2, 0.75]);
    const images = tree!.root.findAllByType('Image');
    expect(images.every((node) => node.props.resizeMode === 'cover')).toBe(true);
    renderer.act(() => tree.unmount());
  });
});
