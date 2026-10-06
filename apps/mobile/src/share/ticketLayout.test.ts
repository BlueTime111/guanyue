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
  };
});
jest.mock('react-native-svg', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => (props: any) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Circle: host('Circle'), Path: host('Path') };
});
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => path }));
jest.mock('@/images/frame', () => {
  const { createElement: h } = require('react');
  return { ImageFrame: (props: any) => h('ImageFrame', props) };
});

const { shareCanvasMetrics } = require('./canvas');
const { ShareTicket } = require('./ShareTicket');
const { lightPalette } = require('@/theme/palette');
const TR = require('react-test-renderer');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function textsUnder(node: any): string[] {
  return node.findAll((child: any) => child.type === 'Text').map((child: any) => String(child.props.children ?? ''));
}

function renderTicket(props: Record<string, unknown>) {
  let tree: any;
  TR.act(() => {
    tree = TR.create(createElement(ShareTicket, { palette: lightPalette, type: 'MANGA', clock: '21:24', date: '10月6日', onImageLoad: undefined, onMeasure: undefined, ...props }));
  });
  return tree;
}

describe('分享图 A 竖版票根', () => {
  it('短内容高度是 1440，头部没有时间，存根有日期和时间', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '想起那时候',
      layout: { lines: ['想起那时候'], fullInApp: false },
      images: ['file://one.jpg'],
    });
    const canvas = tree.root.findByProps({ testID: 'share-canvas' });
    expect(canvas.props.style.height).toBe(1440);
    expect(shareCanvasMetrics({ titleLines: 1, bodyLines: 1, fullInApp: false, imageCount: 1 }).height).toBe(1440);
    const header = textsUnder(tree.root.findByProps({ testID: 'share-header' }));
    expect(header.join('')).not.toContain('21:24');
    const stub = textsUnder(tree.root.findByProps({ testID: 'share-stub' }));
    expect(stub).toContain('10月6日  21:24');
    expect(stub).toContain('哆啦 · 漫画');
  });

  it('8 行截断加 3 张图高于 1440，存根贴底', () => {
    const lines = ['一', '二', '三', '四', '五', '六', '七', '八…'];
    const metrics = shareCanvasMetrics({ titleLines: 1, bodyLines: 8, fullInApp: true, imageCount: 3 });
    expect(metrics.height).toBeGreaterThan(1440);
    expect(metrics.stubTop + 220).toBe(metrics.height);
    const tree = renderTicket({
      title: '哆啦',
      note: '很长',
      layout: { lines, fullInApp: true },
      images: ['a', 'b', 'c'],
    });
    const canvas = tree.root.findByProps({ testID: 'share-canvas' });
    const stub = tree.root.findByProps({ testID: 'share-stub' });
    expect(canvas.props.style.height).toBe(metrics.height);
    expect(stub.props.style.top + stub.props.style.height).toBe(canvas.props.style.height);
    expect(textsUnder(canvas)).toContain('全文见 App');
  });

  it('正文为空时不画正文', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '   ',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const all = textsUnder(tree.root);
    expect(all).not.toContain('记录了一次');
    expect(all.join('')).not.toContain('想起那时候');
    expect(tree.root.findByProps({ testID: 'share-canvas' }).props.style.height).toBe(1440);
  });
});
