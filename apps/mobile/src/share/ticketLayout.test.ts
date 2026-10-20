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

const { SHARE_BEFORE_STUB_PX, SHARE_BRAND_BLOCK_PX, SHARE_BRAND_FONT_PX, SHARE_BRAND_LINE_PX, SHARE_BRAND_TOP_PX, SHARE_BRAND_TRACKING_PX, SHARE_MARGIN_PX, shareCanvasMetrics } = require('./canvas');
const { SHARE_BRAND_CLEARANCE_PX, SHARE_BRAND_DOT_GAP_PX, shareFooterLayout } = require('./brandLayout');

/** build_v2.py 的 LONG。标题「哆啦」一行；这段超过 8 行，截断后 fullInApp。 */
const LONG_NOTE =
  '小时候每天放学都守着电视等这部动画，最喜欢的道具一直是任意门。这次重新翻漫画，才发现大雄其实一直在学着长大，每一次哭着求助之后，最后总要自己去面对。哆啦A梦的口袋里什么都有，唯独没有让人不用长大的道具。读到他回未来那一话还是会鼻子发酸，想起那时候坐在小板凳上看电视，外婆在厨房做饭，窗外是夏天的蝉声。现在再看，好像又多懂了一点点。下次想把大长篇也补完，再去看看那几部剧场版。';

function expectStubFlush(canvas: { props: { style: { height: number } } }, stub: { props: { style: { top: number; height: number } } }) {
  expect(stub.props.style.top + stub.props.style.height).toBe(canvas.props.style.height - 32);
}
const { ShareTicket } = require('./ShareTicket');
const { darkPalette, lightPalette } = require('@/theme/palette');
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
  it('短内容按 16:9 槽高 527，画布是 1535，头部没有时间，存根有日期和时间', () => {
    const metrics = shareCanvasMetrics({ titleLines: 1, bodyLines: 1, fullInApp: false, imageHeights: [527] });
    const tree = renderTicket({
      title: '哆啦',
      note: '想起那时候',
      layout: { lines: ['想起那时候'], fullInApp: false },
      images: ['file://one.jpg'],
    });
    const canvas = tree.root.findByProps({ testID: 'share-canvas' });
    const stub = tree.root.findByProps({ testID: 'share-stub' });
    expect(metrics.height).toBe(1535);
    expect(canvas.props.style.height).toBe(1535);
    expect(metrics.stubTop - metrics.contentBottom).toBeGreaterThanOrEqual(SHARE_BEFORE_STUB_PX);
    expectStubFlush(canvas, stub);
    const header = textsUnder(tree.root.findByProps({ testID: 'share-header' }));
    expect(header.join('')).not.toContain('21:24');
    const stubText = textsUnder(stub);
    expect(stubText).toContain('10月6日  21:24');
    expect(stubText).toContain('哆啦 · 漫画');
  });

  it('8 行截断加 3 张图高度是 3265，存根贴票根底边', () => {
    const lines = ['一', '二', '三', '四', '五', '六', '七', '八…'];
    const metrics = shareCanvasMetrics({ titleLines: 1, bodyLines: 8, fullInApp: true, imageHeights: [527, 527, 527] });
    expect(metrics.height).toBe(3265);
    expect(metrics.stubTop - metrics.contentBottom).toBeGreaterThanOrEqual(SHARE_BEFORE_STUB_PX);
    expect(metrics.stubTop + 220).toBe(metrics.height - 32);
    const tree = renderTicket({
      title: '哆啦',
      note: LONG_NOTE,
      layout: { lines, fullInApp: true },
      images: ['a', 'b', 'c'],
    });
    const canvas = tree.root.findByProps({ testID: 'share-canvas' });
    const stub = tree.root.findByProps({ testID: 'share-stub' });
    expect(canvas.props.style.height).toBe(3265);
    expectStubFlush(canvas, stub);
    expect(textsUnder(canvas)).toContain('全文见 App');
    expect(LONG_NOTE.length).toBeGreaterThan(8);
  });

  it('正文为空时不画正文，高度仍是 1440，撕线前至少留 64', () => {
    const metrics = shareCanvasMetrics({ titleLines: 1, bodyLines: 0, fullInApp: false, imageHeights: [] });
    const tree = renderTicket({
      title: '哆啦',
      note: '   ',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const canvas = tree.root.findByProps({ testID: 'share-canvas' });
    const stub = tree.root.findByProps({ testID: 'share-stub' });
    const all = textsUnder(tree.root);
    expect(all).not.toContain('记录了一次');
    expect(all.join('')).not.toContain('想起那时候');
    expect(metrics.height).toBe(1440);
    expect(canvas.props.style.height).toBe(1440);
    expect(metrics.stubTop - metrics.contentBottom).toBeGreaterThanOrEqual(SHARE_BEFORE_STUB_PX);
    expectStubFlush(canvas, stub);
  });

  it('波浪盒子包住波峰波谷和线宽，中心仍在 162/180/198', () => {
    const amplitude = 8;
    const strokeWidth = 4;
    const canvasCenters = [162, 180, 198];
    const tree = renderTicket({
      title: '哆啦',
      note: '',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const wave = tree.root.findAll((node: any) => node.type === 'Svg' && node.props.width === 700)[0];
    const top = wave.props.style.top;
    const height = wave.props.height;
    const paths = wave.findAll((node: any) => node.type === 'Path');
    expect(paths).toHaveLength(3);
    const locals = paths.map((path: any) => {
      const match = /^M 0 (-?\d+(?:\.\d+)?)/.exec(String(path.props.d));
      expect(path.props.strokeWidth).toBe(strokeWidth);
      return Number(match?.[1]);
    });
    expect(height).toBe(canvasCenters[2] - canvasCenters[0] + amplitude * 2 + strokeWidth);
    locals.forEach((local: number, index: number) => {
      expect(top + local).toBe(canvasCenters[index]);
      expect(local - amplitude - strokeWidth / 2).toBeGreaterThanOrEqual(0);
      expect(local + amplitude + strokeWidth / 2).toBeLessThanOrEqual(height);
    });
    expect(locals[0] - amplitude - strokeWidth / 2).toBe(0);
    expect(locals[2] + amplitude + strokeWidth / 2).toBe(height);
    expect(wave.props.style.left).toBe(308);
  });

  it('邮戳左上角在 (72, 72)，画布没有阴影', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const canvas = tree.root.findByProps({ testID: 'share-canvas' });
    expect(canvas.props.style.backgroundColor).toBe(lightPalette.shareMat);
    expect(canvas.props.style.boxShadow).toBeUndefined();
    const stamp = tree.root.findAll((node: any) => node.type === 'View' && node.props.style?.width === 216 && node.props.style?.height === 216)[0];
    expect(stamp.props.style.left).toBe(72);
    expect(stamp.props.style.top).toBe(72);
  });

  it('9:20 铺满，1:3 留边，0.4 边界、超宽和未知尺寸各走各的槽', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '',
      layout: { lines: [], fullInApp: false },
      images: ['tall', 'thin', 'edge', 'just', 'wide', 'unknown'],
      imageSizes: [
        { width: 1080, height: 2400 },
        { width: 640, height: 1920 },
        { width: 800, height: 2000 },
        { width: 799, height: 2000 },
        { width: 1920, height: 96 },
        undefined as unknown as { width: number; height: number },
      ],
    });
    const frames = tree.root.findAll((node: any) => node.type === 'ImageFrame');
    expect(frames.map((frame: any) => frame.props.height)).toEqual([2080, 2340, 2340, 2340, 47, 527]);
    expect(frames.map((frame: any) => frame.props.resizeMode)).toEqual(['cover', 'contain', 'cover', 'contain', 'cover', 'cover']);
    expect(frames[0].props.mat).toBeUndefined();
    expect(frames[1].props.mat).toBe(lightPalette.imgMat);
    expect(frames[2].props.mat).toBeUndefined();
    expect(frames[3].props.mat).toBe(lightPalette.imgMat);
    expect(frames[1].props.radius).toBe(32);
    expect(frames[4].props.radius).toBeCloseTo(23.5);
    expect(frames[5].props.radius).toBe(32);
    const canvas = tree.root.findByProps({ testID: 'share-canvas' });
    expect(canvas.props.style.height).toBeGreaterThanOrEqual(1440);
  });

  it('撕线 44 个点，首尾圆心在 72 和 1008，等距', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const xs = tree.root
      .findAll((node: { type: string; props: { r?: number; cx: number } }) => node.type === 'Circle' && node.props.r === 3.5)
      .map((node: { props: { cx: number } }) => node.props.cx);
    expect(xs).toHaveLength(44);
    expect(xs[0]).toBe(72);
    expect(xs[43]).toBe(1008);
    const step = 936 / 43;
    xs.forEach((x: number, index: number) => {
      expect(x).toBeCloseTo(72 + index * step);
    });
    for (let index = 1; index < xs.length; index += 1) {
      expect(xs[index] - xs[index - 1]).toBeCloseTo(step);
    }
  });

  it('分享图缺一边或一边不是正数时，槽高按 16:9', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '',
      layout: { lines: [], fullInApp: false },
      images: ['only-w', 'only-h', 'zero-w', 'both'],
      imageSizes: [
        { width: 1920, height: null },
        { width: null, height: 1080 },
        { width: 0, height: 1080 },
        { width: 1920, height: 1080 },
      ],
    });
    const frames = tree.root.findAll((node: { type: string }) => node.type === 'ImageFrame');
    expect(frames.map((frame: { props: { height: number; resizeMode: string } }) => frame.props.height)).toEqual([527, 527, 527, 527]);
    expect(frames.map((frame: { props: { resizeMode: string } }) => frame.props.resizeMode)).toEqual(['cover', 'cover', 'cover', 'cover']);
  });

  it('页脚是回首加落款：右距等于日期左距，垂直落在两行日期中间', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const stub = tree.root.findByProps({ testID: 'share-stub' });
    const joined = textsUnder(stub).join('');
    expect(joined).toContain('回首');
    expect(joined).toContain('拾忆');
    expect(joined).not.toContain('票根手账');
    expect(joined).not.toContain('手账');
    expect(joined).not.toContain('阅');
    const brand = stub.findByProps({ testID: 'share-brand' });
    expect(brand.props.style.right).toBe(SHARE_MARGIN_PX);
    expect(brand.props.style.top).toBe(SHARE_BRAND_TOP_PX);
    expect(brand.props.style.height).toBe(SHARE_BRAND_BLOCK_PX);
    expect(brand.props.style.justifyContent).toBe('center');
    const name = brand.findByProps({ testID: 'share-brand-name' });
    const slogan = brand.findByProps({ testID: 'share-brand-slogan' });
    expect(name.props.children).toBe('回首');
    expect(name.props.allowFontScaling).toBe(false);
    expect(slogan.props.allowFontScaling).toBe(false);
    expect(slogan.props.children).toBe('拾忆');
    expect(slogan.props.numberOfLines).toBe(1);
    expect(slogan.props.ellipsizeMode).toBe('tail');
    expect(name.props.style).toMatchObject({
      color: '#676C66',
      fontFamily: 'sans-serif',
      fontSize: SHARE_BRAND_FONT_PX,
      fontWeight: '500',
      letterSpacing: SHARE_BRAND_TRACKING_PX,
      lineHeight: SHARE_BRAND_LINE_PX,
    });
    expect(slogan.props.style).toMatchObject({
      color: '#676C66',
      fontFamily: 'sans-serif',
      fontWeight: '400',
      letterSpacing: SHARE_BRAND_TRACKING_PX,
      marginRight: -SHARE_BRAND_TRACKING_PX,
    });
    expect(name.props.style.marginRight).toBe(-SHARE_BRAND_TRACKING_PX);
    expect(name.props.style.flexShrink).toBe(0);
    const dot = brand.findAll((node: { type: string; props: { children?: string } }) => node.type === 'Text' && node.props.children === '·')[0];
    expect(dot.props.style.letterSpacing).toBe(0);
    expect(dot.props.style.lineHeight).toBe(SHARE_BRAND_LINE_PX);
    expect(dot.props.style.flexShrink).toBe(0);
    expect(dot.props.style.marginHorizontal).toBeUndefined();
    expect(dot.props.style.color).toBe('#676C66');
    const gaps = brand.findAll((node: { type: string; props: { testID?: string } }) => node.type === 'View' && node.props.testID === 'share-brand-gap');
    expect(gaps).toHaveLength(2);
    expect(gaps.map((gap: { props: { style: { width: number; flexShrink: number } } }) => gap.props.style)).toEqual([
      { width: SHARE_BRAND_DOT_GAP_PX, flexShrink: 0 },
      { width: SHARE_BRAND_DOT_GAP_PX, flexShrink: 0 },
    ]);
    expect(SHARE_BRAND_DOT_GAP_PX).toBe(18);
    expect(SHARE_BRAND_DOT_GAP_PX).toBeGreaterThan(SHARE_BRAND_TRACKING_PX);
    expect(SHARE_BRAND_FONT_PX).toBe(39);
    expect(SHARE_BRAND_LINE_PX).toBe(51);
    expect(SHARE_BRAND_TRACKING_PX).toBeCloseTo(5.85);
    const source = require('node:fs').readFileSync(require('node:path').join(process.cwd(), 'src/share/ShareTicket.tsx'), 'utf8');
    expect(source).not.toContain('票根手账');
    expect(source).not.toContain('手账');
    expect(source).not.toContain('>阅<');
    expect(source).toContain("fontFamily: 'sans-serif'");
    expect(source).not.toContain('fontFamily: SERIF, fontSize: SHARE_BRAND_FONT_PX');
  });

  it('空落款只有回首，没有中点', () => {
    const tree = renderTicket({
      title: '哆啦',
      note: '',
      slogan: '',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const brand = tree.root.findByProps({ testID: 'share-brand' });
    expect(brand.findByProps({ testID: 'share-brand-name' }).props.style.marginRight).toBe(-SHARE_BRAND_TRACKING_PX);
    expect(brand.findByProps({ testID: 'share-brand-name' }).props.children).toBe('回首');
    expect(brand.findAll((node: { type: string; props: { children?: string } }) => node.type === 'Text' && node.props.children === '·')).toHaveLength(0);
    expect(brand.findAll((node: { props: { testID?: string } }) => node.props.testID === 'share-brand-slogan')).toHaveLength(0);
  });

  it('360dp 上 8 个全角落款和长分类不盖住日期', () => {
    const date = '2025年12月30日';
    const clock = '23:59';
    const slogan = '一二三四五六七八';
    const title = '夜航船用来检查落款会不会压住日期和很长的分类名';
    const tree = renderTicket({
      title,
      type: 'SERIES',
      date,
      clock,
      slogan,
      note: '',
      layout: { lines: [], fullInApp: false },
      images: [],
    });
    const dateLine = `${date}  ${clock}`;
    const layout = shareFooterLayout(dateLine, slogan, 1080);
    expect(layout.canvasWidth).toBe(1080);
    expect(layout.ellipsized).toBe(true);
    expect(layout.brandMaxWidth + layout.dateWidth + SHARE_BRAND_CLEARANCE_PX + SHARE_MARGIN_PX * 2).toBeLessThanOrEqual(1080 + 0.01);
    const dateNode = tree.root.findByProps({ testID: 'share-date' });
    expect(dateNode.props.children).toBe(dateLine);
    expect(dateNode.props.numberOfLines).toBeUndefined();
    expect(dateNode.props.ellipsizeMode).toBeUndefined();
    const meta = tree.root.findByProps({ testID: 'share-meta' });
    expect(meta.props.children).toBe(`${title} · 剧集`);
    expect(meta.props.numberOfLines).toBeUndefined();
    expect(meta.props.style.right).toBe(layout.metaRight);
    expect(layout.metaRight).toBeGreaterThanOrEqual(SHARE_MARGIN_PX + SHARE_BRAND_CLEARANCE_PX);
    const brand = tree.root.findByProps({ testID: 'share-brand' });
    expect(brand.props.style.maxWidth).toBe(layout.brandMaxWidth);
    expect(brand.findByProps({ testID: 'share-brand-slogan' }).props.ellipsizeMode).toBe('tail');
    expect(brand.findByProps({ testID: 'share-brand-slogan' }).props.style.flexShrink).toBe(1);
    const gaps = brand.findAll((node: { type: string; props: { testID?: string; style?: { width?: number; flexShrink?: number } } }) => node.type === 'View' && node.props.testID === 'share-brand-gap');
    expect(gaps.map((gap: { props: { style: { width: number; flexShrink: number } } }) => gap.props.style.width)).toEqual([SHARE_BRAND_DOT_GAP_PX, SHARE_BRAND_DOT_GAP_PX]);
    expect(gaps.every((gap: { props: { style: { flexShrink: number } } }) => gap.props.style.flexShrink === 0)).toBe(true);
  });

  it('深色页脚整行用 #8E968F', () => {
    let tree: any;
    TR.act(() => {
      tree = TR.create(createElement(ShareTicket, {
        palette: darkPalette,
        type: 'MANGA',
        clock: '21:24',
        date: '10月6日',
        title: '哆啦',
        note: '',
        layout: { lines: [], fullInApp: false },
        images: [],
      }));
    });
    const brand = tree.root.findByProps({ testID: 'share-brand' });
    const colors = brand.findAll((node: { type: string }) => node.type === 'Text').map((node: { props: { style: { color: string } } }) => node.props.style.color);
    expect(colors.length).toBeGreaterThan(0);
    expect(new Set(colors)).toEqual(new Set(['#8E968F']));
    expect(darkPalette.shareBrand).toBe('#8E968F');
    expect(lightPalette.shareBrand).toBe('#676C66');
  });
});
