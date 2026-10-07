import { createElement } from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';

const mockFontScale = { value: 1 };

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { View: host('View'), Text: host('Text'), Pressable: host('Pressable'), Image: host('Image') };
});
jest.mock('@/theme/scale', () => ({
  useFontScale: () => mockFontScale.value,
}));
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
const { EDIT_IMAGE_GAP, editMoveAxis, editMoveButtonStyle, editMoveSlotWidth, editThumbFrame } = require('@/image');

const images = [{ path: 'images/e/a.jpg' }, { path: 'images/e/b.jpg' }, { path: 'images/e/c.jpg' }];
/** 360 宽记录页图片区：屏宽 − 两侧卡片边距 − 两侧内边距。 */
const CONTENT_WIDTH = 360 - 16 * 2 - 18 * 2;

function render(fontScale = 1) {
  mockFontScale.value = fontScale;
  let tree: { root: { findAllByType: (type: string) => Styled[] }; unmount: () => void };
  renderer.act(() => {
    tree = renderer.create(
      createElement(DraftThumbs, {
        images,
        width: CONTENT_WIDTH,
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

type Styled = {
  props: {
    style?: { flexWrap?: unknown; gap?: unknown; flexDirection?: unknown; width?: unknown };
    children?: unknown;
    accessibilityLabel?: unknown;
    width?: unknown;
    height?: unknown;
    radius?: unknown;
  };
};

function childList(children: unknown): Styled[] {
  if (children == null || children === false) return [];
  const list = Array.isArray(children) ? children : [children];
  return list.filter(Boolean);
}

describe('编辑页缩略图', () => {
  it('IMG-A07 一行三格 1:1、圆角 12、间距 8，首张没有前移，末张没有后移', () => {
    const tree = render();
    const row = tree.root.findAllByType('View')[0];
    expect(row?.props.style).toEqual({ flexDirection: 'row', gap: 8 });
    expect(row?.props.style?.flexWrap).toBeUndefined();
    const frames = tree.root.findAllByType('ImageFrame');
    expect(frames).toHaveLength(3);
    const cell = Math.floor((CONTENT_WIDTH - 16) / 3);
    for (const frame of frames) {
      expect(frame.props.width).toBe(frame.props.height);
      expect(frame.props.width).toBe(cell);
      expect(frame.props.radius).toBe(12);
    }
    const labels = tree.root.findAllByType('Pressable').map((node) => String(node.props.accessibilityLabel));
    expect(labels).toContain('删除第 1 张图片');
    expect(labels).not.toContain('第 1 张图片前移');
    expect(labels).toContain('第 1 张图片后移');
    expect(labels).toContain('第 2 张图片前移');
    expect(labels).toContain('第 2 张图片后移');
    expect(labels).toContain('第 3 张图片前移');
    expect(labels).not.toContain('第 3 张图片后移');
    renderer.act(() => tree.unmount());
  });

  it('外层比格子宽 8，左右各外扩 4，两个按钮 flex 平分、中间无间距', () => {
    const cell = Math.floor((CONTENT_WIDTH - EDIT_IMAGE_GAP * 2) / 3);
    expect(cell).toBe(92);
    const odd = Math.floor((290 - EDIT_IMAGE_GAP * 2) / 3);
    expect(odd).toBe(91);
    expect(3 * odd + 2 * EDIT_IMAGE_GAP).toBeLessThanOrEqual(290);
    expect(editThumbFrame(cell)).toEqual({ width: 100, marginHorizontal: -4 });
    expect(editMoveSlotWidth(cell, 2)).toBe(50);
    expect(editMoveSlotWidth(cell, 1)).toBe(100);
    const tree = render();
    const cells = childList(tree.root.findAllByType('View')[0]?.props.children);
    expect(cells).toHaveLength(3);
    cells.forEach((item, index) => {
      expect(item.props.style).toEqual({ width: 100, marginHorizontal: -4 });
      const moveRow = childList(item.props.children)[1];
      expect(moveRow?.props.style).toEqual({ flexDirection: 'row' });
      expect(moveRow?.props.style?.gap).toBeUndefined();
      const buttons = childList(moveRow?.props.children);
      for (const button of buttons) {
        expect(button.props.style).toEqual(editMoveButtonStyle());
      }
      const labels = buttons.map((button) => String(button.props.accessibilityLabel));
      if (index === 1) expect(labels).toEqual(['第 2 张图片前移', '第 2 张图片后移']);
    });
    renderer.act(() => tree.unmount());
  });

  it('IMG-24 360dp 下字号 1.0 和 2.0 都并排，点击区在父视图内', () => {
    const source = readFileSync(join(process.cwd(), 'src/screens/DraftThumbs.tsx'), 'utf8');
    expect(source).not.toContain('maxFontSizeMultiplier');
    expect(source).not.toContain("flexDirection: 'column'");
    const cell = Math.floor((CONTENT_WIDTH - EDIT_IMAGE_GAP * 2) / 3);
    const parent = editThumbFrame(cell).width;
    const style = editMoveButtonStyle();
    expect(style.minWidth).toBe(48);
    expect(style.minHeight).toBe(48);
    expect(style.paddingHorizontal).toBeGreaterThan(0);
    expect(style.flexBasis).toBe(0);
    expect(editMoveSlotWidth(cell, 2)).toBe(50);
    expect(editMoveSlotWidth(cell, 2) * 2).toBeLessThanOrEqual(parent);
    expect(editMoveSlotWidth(cell, 1)).toBe(parent);
    for (const fontScale of [1, 2]) {
      expect(editMoveAxis(fontScale)).toBe('row');
      const tree = render(fontScale);
      const cells = childList(tree.root.findAllByType('View')[0]?.props.children);
      cells.forEach((item, index) => {
        expect(item.props.style?.width).toBe(parent);
        const moveRow = childList(item.props.children)[1];
        expect(moveRow?.props.style?.flexDirection).toBe('row');
        const buttons = childList(moveRow?.props.children);
        const count = buttons.length as 1 | 2;
        const slot = editMoveSlotWidth(cell, count);
        let cursor = 0;
        for (const button of buttons) {
          expect(button.props.style).toEqual(style);
          const hit: [number, number] = [cursor, cursor + slot];
          expect(hit[0]).toBeGreaterThanOrEqual(0);
          expect(hit[1]).toBeLessThanOrEqual(parent);
          cursor = hit[1];
        }
        expect(cursor).toBe(parent);
        if (index === 1) expect(buttons).toHaveLength(2);
      });
      renderer.act(() => tree.unmount());
    }
  });
});
