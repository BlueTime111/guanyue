/* eslint-disable @typescript-eslint/no-require-imports */
import { createElement } from 'react';

jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  return {
    View: host('View'),
    Text: host('Text'),
    Image: host('Image'),
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    StyleSheet: { create: (styles: any) => styles, flatten: (style: any) => style ?? {}, hairlineWidth: 1 },
    useColorScheme: () => 'light',
  };
});
jest.mock('react-native-svg', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => (props: any) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Circle: host('Circle'), Path: host('Path') };
});
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => `file:///${path}` }));

const { ShareTicket } = require('./ShareTicket');
const { lightPalette } = require('@/theme/palette');
const TR = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function flat(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  if (style && typeof style === 'object') return style as Record<string, unknown>;
  return {};
}

describe('分享截图里的照片', () => {
  it('SHR-31 截图节点里的图不淡入、不透明、上面没有遮罩', () => {
    let tree: { root: any };
    TR.act(() => {
      tree = TR.create(
        createElement(ShareTicket, {
          palette: lightPalette,
          title: '无职转生',
          type: 'MANGA',
          clock: '15:34',
          date: '10月7日',
          note: '快来',
          layout: { lines: ['快来'], fullInApp: false },
          images: ['images/e1/photo.jpg'],
          imageRevision: '2-90',
        }),
      );
    });
    const images = tree!.root.findAll((node: { type: string }) => node.type === 'Image');
    expect(images.length).toBeGreaterThan(0);
    expect(images[0]?.props.source?.uri).toBe('file:///images/e1/photo.jpg?v=2-90');
    for (const image of images) {
      expect(image.props.fadeDuration).toBe(0);
      expect(image.props.transition).toBeUndefined();
      const opacity = flat(image.props.style).opacity;
      expect(opacity == null || opacity === 1).toBe(true);
      let node = image.parent;
      while (node) {
        const parentOpacity = flat(node.props?.style).opacity;
        expect(parentOpacity == null || parentOpacity === 1).toBe(true);
        node = node.parent;
      }
      const siblings = (image.parent?.children ?? []).filter((child: unknown) => child && typeof child === 'object');
      expect(siblings[siblings.length - 1]).toBe(image);
    }
  });
});
