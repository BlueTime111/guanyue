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
const { EDIT_IMAGE_GAP, EDIT_MOVE_HIT, editMoveAxis, editMoveButtonStyle, editMoveButtonWidth, editMoveRowMetrics } = require('@/image');

const images = [{ path: 'images/e/a.jpg' }, { path: 'images/e/b.jpg' }, { path: 'images/e/c.jpg' }];
/** 360 宽记录页图片区，与 recordFormContentHeight 同一条：屏宽 − 两侧卡片边距 − 两侧内边距。 */
const CONTENT_WIDTH = 360 - 16 * 2 - 18 * 2;

function render(fontScale = 1) {
  mockFontScale.value = fontScale;
  let tree: {
    root: {
      findAllByType: (type: string) => { props: Record<string, unknown>; parent: { props: Record<string, unknown>; children: { props: Record<string, unknown> }[] } }[];
    };
    unmount: () => void;
  };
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

function overlaps(a: [number, number], b: [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

function childList(children: unknown): { props: Record<string, unknown> }[] {
  if (children == null || children === false) return [];
  const list = Array.isArray(children) ? children : [children];
  return list.filter(Boolean);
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
      expect(frame.props.width).toBeCloseTo((CONTENT_WIDTH - 16) / 3);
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
      expect(move.props.style).toMatchObject({ minWidth: EDIT_MOVE_HIT, minHeight: EDIT_MOVE_HIT });
    }
    renderer.act(() => tree.unmount());
  });

  it('IMG-A10 IMG-24 360×640 下字号 1.3 并排、2.0 上下排', () => {
    const source = readFileSync(join(process.cwd(), 'src/screens/DraftThumbs.tsx'), 'utf8');
    expect(source).not.toContain('maxFontSizeMultiplier');
    expect(editMoveAxis(1.3)).toBe('row');
    expect(editMoveAxis(2)).toBe('column');
    const cell = (CONTENT_WIDTH - EDIT_IMAGE_GAP * 2) / 3;
    expect(cell).toBe(92);
    expect(editMoveButtonWidth(cell, 'row', 2)).toBe(50);
    expect(editMoveButtonWidth(cell, 'row', 1)).toBe(cell + EDIT_IMAGE_GAP);
    expect(editMoveButtonWidth(cell, 'column', 2)).toBe(cell + EDIT_IMAGE_GAP);

    for (const fontScale of [1.3, 2]) {
      const axis = editMoveAxis(fontScale);
      const tree = render(fontScale);
      const row = tree.root.findAllByType('View')[0];
      expect(row?.props.style).toEqual({ flexDirection: 'row', flexWrap: 'wrap', gap: EDIT_IMAGE_GAP });
      const cells = childList(row?.props.children);
      expect(cells).toHaveLength(3);
      const rowBox = editMoveRowMetrics(cell);
      const buttonStyle = editMoveButtonStyle(axis);
      expect(buttonStyle.minWidth).toBe(48);
      expect(buttonStyle.minHeight).toBe(48);
      cells.forEach((item, index) => {
        expect(item.props.style).toEqual({ width: cell });
        const moveRow = childList(item.props.children)[1];
        expect(moveRow?.props.style).toEqual({
          width: rowBox.width,
          marginLeft: rowBox.marginLeft,
          marginRight: rowBox.marginRight,
          flexDirection: axis,
        });
        const buttons = childList(moveRow?.props.children);
        for (const button of buttons) {
          expect(button.props.style).toEqual(buttonStyle);
          const text = button.props.children as { props: Record<string, unknown> };
          expect(text.props.maxFontSizeMultiplier).toBeUndefined();
        }
        const labels = buttons.map((button) => String(button.props.accessibilityLabel));
        if (index === 0) expect(labels).toEqual(['第 1 张图片后移']);
        if (index === 1) expect(labels).toEqual(['第 2 张图片前移', '第 2 张图片后移']);
        if (index === 2) expect(labels).toEqual(['第 3 张图片前移']);
        const count = buttons.length as 1 | 2;
        const width = editMoveButtonWidth(cell, axis, count);
        expect(width).toBeGreaterThanOrEqual(48);
        const cellLeft = index * (cell + EDIT_IMAGE_GAP);
        const rowLeft = cellLeft + rowBox.marginLeft;
        const hits: [number, number][] =
          axis === 'column' || count === 1
            ? [[rowLeft, rowLeft + width]]
            : [
                [rowLeft, rowLeft + width],
                [rowLeft + width, rowLeft + width * 2],
              ];
        for (const hit of hits) {
          expect(hit[0]).toBeGreaterThanOrEqual(rowLeft - 0.01);
          expect(hit[1]).toBeLessThanOrEqual(rowLeft + rowBox.width + 0.01);
          for (let other = 0; other < 3; other += 1) {
            if (other === index) continue;
            const otherLeft = other * (cell + EDIT_IMAGE_GAP);
            expect(overlaps(hit, [otherLeft, otherLeft + cell])).toBe(false);
          }
        }
      });
      expect(3 * cell + 2 * EDIT_IMAGE_GAP).toBe(CONTENT_WIDTH);
      renderer.act(() => tree.unmount());
    }
  });
});
