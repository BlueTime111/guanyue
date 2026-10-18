import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { Image: host('Image'), Text: host('Text'), View: host('View'), StyleSheet: { hairlineWidth: 1 / 3 } };
});
jest.mock('@/theme/scale', () => ({ usePx: () => (size: number) => size }));
jest.mock('@/theme/Theme', () => ({
  useTheme: () => ({ palette: { alphaMat: '#FFFFFF' } }),
}));
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => `file:///${path}` }));

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { WorkCover, COVER_RADIUS, COVER_SIZE, COVER_STROKE_DARK, COVER_STROKE_LIGHT } = require('./WorkCover');
const { StyleSheet } = require('react-native');

function render(path: string | null, revision: number | string | null = 1) {
  let tree: {
    root: { findAllByType: (type: string) => Styled[] };
    unmount: () => void;
    update: (node: unknown) => void;
  };
  renderer.act(() => {
    tree = renderer.create(
      createElement(WorkCover, {
        title: '葬送的芙莉莲',
        path,
        revision,
        background: '#E5F0E8',
        foreground: '#345E48',
        stroke: COVER_STROKE_LIGHT,
      }),
    );
  });
  return tree!;
}

type Styled = {
  props: {
    style?: { width?: number; height?: number; borderRadius?: number; borderWidth?: number; borderColor?: string; backgroundColor?: string; fontWeight?: string };
    resizeMode?: string;
    fadeDuration?: number;
    accessible?: boolean;
    accessibilityElementsHidden?: boolean;
    importantForAccessibility?: string;
    source?: { uri?: string; cache?: string };
    onError?: () => void;
    onLoad?: () => void;
    children?: unknown;
  };
  findAllByType: (type: string) => Styled[];
};

function box(tree: { root: { findAllByType: (type: string) => Styled[] } }) {
  return tree.root.findAllByType('View')[0];
}

describe('作品列表封面', () => {
  it('COVER-02 有图时 40×40 圆角 9，cover 居中裁，不淡入，1px 内描边', () => {
    const tree = render('images/e1/a.jpg', 20);
    const root = box(tree);
    expect(root?.props.style).toMatchObject({
      width: COVER_SIZE,
      height: COVER_SIZE,
      borderRadius: COVER_RADIUS,
      backgroundColor: '#E5F0E8',
    });
    expect(COVER_SIZE).toBe(40);
    expect(COVER_RADIUS).toBe(9);
    expect(root?.props.accessible).toBe(false);
    expect(root?.props.accessibilityElementsHidden).toBe(true);
    expect(root?.props.importantForAccessibility).toBe('no-hide-descendants');
    const image = tree.root.findAllByType('Image')[0];
    expect(image?.props.resizeMode).toBe('cover');
    expect(image?.props.fadeDuration).toBe(0);
    expect(image?.props.accessible).toBe(false);
    expect(image?.props.source).toEqual({ uri: 'file:///images/e1/a.jpg?v=20' });
    expect(image?.props.source?.cache).toBeUndefined();
    expect(image?.props.style).toMatchObject({ width: 40, height: 40 });
    const stroke = tree.root.findAllByType('View').find((node) => node.props.style?.borderWidth === StyleSheet.hairlineWidth);
    expect(stroke?.props.style).toMatchObject({ borderRadius: 9, borderColor: COVER_STROKE_LIGHT, borderWidth: StyleSheet.hairlineWidth });
    expect(StyleSheet.hairlineWidth).toBeCloseTo(1 / 3);
    expect(StyleSheet.hairlineWidth).not.toBe(1);
    expect(tree.root.findAllByType('Text')).toHaveLength(0);
    expect(COVER_STROKE_LIGHT).toBe('rgba(0,0,0,0.10)');
    expect(COVER_STROKE_DARK).toBe('rgba(255,255,255,0.09)');
    renderer.act(() => tree.unmount());
  });

  it('透明 PNG 封面等 onLoad 才整格垫白，失败或未加载仍用类型色', () => {
    const png = render('images/e1/sticker.png');
    expect(box(png)?.props.style?.backgroundColor).toBe('#E5F0E8');
    expect(png.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => {
      png.root.findAllByType('Image')[0]?.props.onLoad?.();
    });
    expect(box(png)?.props.style?.backgroundColor).toBe('#FFFFFF');
    expect(png.root.findAllByType('Image')[0]?.props.resizeMode).toBe('cover');
    renderer.act(() => {
      png.update(
        createElement(WorkCover, {
          title: '葬送的芙莉莲',
          path: 'images/e1/next.png',
          revision: 2,
          background: '#E5F0E8',
          foreground: '#345E48',
          stroke: COVER_STROKE_LIGHT,
        }),
      );
    });
    expect(box(png)?.props.style?.backgroundColor).toBe('#E5F0E8');
    renderer.act(() => {
      png.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(box(png)?.props.style?.backgroundColor).toBe('#E5F0E8');
    expect(png.root.findAllByType('View').some((node) => node.props.style?.backgroundColor === '#FFFFFF')).toBe(false);
    renderer.act(() => png.unmount());

    const jpeg = render('images/e1/a.jpg');
    expect(box(jpeg)?.props.style?.backgroundColor).toBe('#E5F0E8');
    renderer.act(() => jpeg.unmount());
  });

  it('没有图，或文件读失败，显示首字，不出破图和灰块', () => {
    const empty = render(null);
    expect(empty.root.findAllByType('Image')).toHaveLength(0);
    expect(empty.root.findAllByType('Text')[0]?.props.children).toBe('葬');
    expect(box(empty)?.props.style?.backgroundColor).toBe('#E5F0E8');
    renderer.act(() => empty.unmount());

    const broken = render('images/e1/gone.jpg');
    renderer.act(() => {
      broken.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(broken.root.findAllByType('Image')).toHaveLength(0);
    expect(broken.root.findAllByType('Text')[0]?.props.children).toBe('葬');
    expect(broken.root.findAllByType('View').some((node) => node.props.style?.borderWidth === StyleSheet.hairlineWidth)).toBe(false);
    renderer.act(() => broken.unmount());
  });

  it('COVER-03 路径或修订号一变就换掉上一张，不把读失败留在新图上', () => {
    const tree = render('images/e1/old.jpg', 1);
    renderer.act(() => {
      tree.root.findAllByType('Image')[0]?.props.onError?.();
    });
    expect(tree.root.findAllByType('Text')).toHaveLength(1);
    renderer.act(() => {
      tree.update(
        createElement(WorkCover, {
          title: '葬送的芙莉莲',
          path: 'images/e1/new.jpg',
          revision: 2,
          background: '#E5F0E8',
          foreground: '#345E48',
          stroke: COVER_STROKE_DARK,
        }),
      );
    });
    const image = tree.root.findAllByType('Image')[0];
    expect(image?.props.source?.uri).toBe('file:///images/e1/new.jpg?v=2');
    expect(image?.props.source?.cache).toBeUndefined();
    expect(tree.root.findAllByType('Text')).toHaveLength(0);
    const stroke = tree.root.findAllByType('View').find((node) => node.props.style?.borderWidth === StyleSheet.hairlineWidth);
    expect(stroke?.props.style?.borderColor).toBe(COVER_STROKE_DARK);
    renderer.act(() => tree.unmount());
  });

  it('COVER-03 同一路径换内容时修订号写进 URI，cache reload 不算修好', () => {
    const tree = render('images/e1/a.jpg', '0-20');
    expect(tree.root.findAllByType('Image')[0]?.props.source).toEqual({ uri: 'file:///images/e1/a.jpg?v=0-20' });
    renderer.act(() => {
      tree.update(
        createElement(WorkCover, {
          title: '葬送的芙莉莲',
          path: 'images/e1/a.jpg',
          revision: '1-20',
          background: '#E5F0E8',
          foreground: '#345E48',
          stroke: COVER_STROKE_LIGHT,
        }),
      );
    });
    const image = tree.root.findAllByType('Image')[0];
    expect(image?.props.source).toEqual({ uri: 'file:///images/e1/a.jpg?v=1-20' });
    expect(image?.props.source?.cache).toBeUndefined();
    expect(image?.props.source?.uri).not.toBe('file:///images/e1/a.jpg');
    renderer.act(() => tree.unmount());
  });

  it('COVER-04 没有设为封面入口，整行读屏仍是原来的标签', () => {
    const files = ['src/components/rows.tsx', 'src/components/WorkCover.tsx', 'src/app/index.tsx', 'src/screens/RecordForm.tsx'];
    for (const file of files) {
      expect(readFileSync(join(process.cwd(), file), 'utf8')).not.toContain('设为封面');
    }
    const rows = readFileSync(join(process.cwd(), 'src/components/rows.tsx'), 'utf8');
    const row = rows.slice(rows.indexOf('export function ListWorkRow'), rows.indexOf('export function FoldingNote'));
    expect(row).toContain('accessibilityLabel={label}');
    expect(row).toContain('暂无记录');
    expect(row).toContain('<WorkCover');
    expect(row).not.toContain('zIndex');
  });
});
