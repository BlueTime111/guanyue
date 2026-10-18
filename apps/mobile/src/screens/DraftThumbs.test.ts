import { createElement } from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';

const mockFontScale = { value: 1 };

jest.mock('react-native', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  const Pressable = (props: { children?: unknown; style?: unknown }) => {
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    return h('Pressable', { ...props, style }, props.children);
  };
  return { View: host('View'), Text: host('Text'), Pressable, Image: host('Image'), ActivityIndicator: host('ActivityIndicator') };
});
jest.mock('@/theme/scale', () => ({
  useFontScale: () => mockFontScale.value,
}));
jest.mock('@/theme/Theme', () => {
  const state = {
    palette: {
      surface2: '#eee',
      text3: '#666',
      imageMissing: '#ddd',
      text: '#232E28',
      card: '#FFFEFA',
      perf: '#C9C1AF',
      surfacePressed: '#E8E4DA',
      imgMat: '#ECE8DE',
      accent: '#345E48',
      text2: '#5E5A50',
    },
  };
  return {
    useTheme: () => ({ palette: state.palette }),
    __setThemePalette: (palette: typeof state.palette) => {
      state.palette = palette;
    },
  };
});
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => path }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: { children?: unknown }) => h('Icon', props) };
});
jest.mock('@/images/frame', () => {
  const { createElement: h } = require('react');
  return { ImageFrame: (props: { children?: unknown }) => h('ImageFrame', props) };
});
jest.mock('react-native-svg', () => {
  const { createElement: h } = require('react');
  const host = (name: string) => (props: { children?: unknown }) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Line: host('Line') };
});

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { DraftThumbs } = require('./DraftThumbs');
const { REMOVE_BADGE_BACKGROUND, REMOVE_MARK_COLOR, darkPalette, lightPalette } = require('@/theme/palette');
const theme = require('@/theme/Theme');
const { EDIT_IMAGE_GAP, editMoveAxis, editMoveButtonStyle, editMoveSlotWidth, editThumbFrame } = require('@/image');

const images = [{ path: 'images/e/a.jpg' }, { path: 'images/e/b.jpg' }, { path: 'images/e/c.jpg' }];
/** 360 宽记录页图片区：屏宽 − 两侧卡片边距 − 两侧内边距。 */
const CONTENT_WIDTH = 360 - 16 * 2 - 18 * 2;

function render(fontScale = 1, width = CONTENT_WIDTH, next = images) {
  mockFontScale.value = fontScale;
  let tree: { root: { findAllByType: (type: string) => Styled[] }; unmount: () => void };
  renderer.act(() => {
    tree = renderer.create(
      createElement(DraftThumbs, {
        images: next,
        width,
        ink: '#3d7a5a',
        onMove: () => {},
        onRemove: () => {},
        onAdd: () => {},
      }),
    );
  });
  return tree!;
}

function removeBadges(tree: { root: { findAllByType: (type: string) => Styled[] } }) {
  return tree.root
    .findAllByType('View')
    .filter((node) => node.props.style?.width === 22 && node.props.style?.height === 22)
    .map((node) => ({
      backgroundColor: node.props.style?.backgroundColor,
      marks: node.findAllByType('Line').map((line) => line.props.stroke),
      widths: node.findAllByType('Line').map((line) => line.props.strokeWidth),
    }));
}

type Styled = {
  props: {
    style?: { flexWrap?: unknown; gap?: unknown; flexDirection?: unknown; width?: unknown; height?: unknown; backgroundColor?: unknown; color?: unknown };
    children?: unknown;
    accessibilityLabel?: unknown;
    accessibilityState?: unknown;
    accessible?: unknown;
    disabled?: unknown;
    color?: unknown;
    numberOfLines?: unknown;
    maxFontSizeMultiplier?: unknown;
    width?: unknown;
    height?: unknown;
    radius?: unknown;
    uri?: unknown;
    stroke?: unknown;
    strokeWidth?: unknown;
    size?: unknown;
  };
  findAllByType: (type: string) => Styled[];
};

function childList(children: unknown): Styled[] {
  if (children == null || children === false) return [];
  const list = Array.isArray(children) ? children : [children];
  return list.filter(Boolean);
}

describe('编辑页缩略图', () => {
  it('处理中的占位格和缩略图一样大，添加格不能点', () => {
    mockFontScale.value = 1;
    let tree: { root: { findAllByType: (type: string) => Styled[] } };
    renderer.act(() => {
      tree = renderer.create(
        createElement(DraftThumbs, {
          images: [{ path: 'images/e/a.jpg' }, { pending: true, id: 'p1' }],
          width: CONTENT_WIDTH,
          ink: '#345E48',
          addDisabled: true,
          onMove: () => {},
          onRemove: () => {},
          onAdd: () => {},
        }),
      );
    });
    const placeholder = tree!.root.findAllByType('View').find((node) => node.props.accessibilityLabel === '正在添加图片');
    expect(placeholder).toBeTruthy();
    expect(placeholder?.props.accessible).toBe(true);
    expect(placeholder?.props.accessibilityLabel).toBe('正在添加图片');
    expect(placeholder?.props.accessibilityState).toEqual({ busy: true });
    const mat = placeholder?.props.style;
    const frame = Array.isArray(mat) ? Object.assign({}, ...mat) : mat;
    expect(frame.backgroundColor).toBe('#ECE8DE');
    expect(frame.borderRadius).toBe(12);
    expect(frame.width).toBe(frame.height);
    const spinner = placeholder?.findAllByType('ActivityIndicator')[0];
    expect(spinner?.props.size).toBe(20);
    expect(spinner?.props.color).toBe('#5E5A50');
    const labels = tree!.root.findAllByType('Pressable').map((node) => node.props.accessibilityLabel);
    expect(labels).toContain('删除第 1 张图片');
    expect(labels.some((label) => String(label).includes('第 2 张'))).toBe(false);
    const add = tree!.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === '添加图片');
    expect(add?.props.disabled).toBe(true);
    expect(add?.props.accessibilityState).toEqual({ disabled: true });
  });

  it('深色占位格用深色 img-mat', () => {
    theme.__setThemePalette({
      surface2: '#eee',
      text3: '#666',
      imageMissing: '#ddd',
      text: '#F2F0EA',
      card: '#272E36',
      perf: '#5A636D',
      surfacePressed: '#343B44',
      imgMat: '#1E242B',
      accent: '#86BC9A',
      text2: '#B9B4A8',
    });
    mockFontScale.value = 1;
    let tree: { root: { findAllByType: (type: string) => Styled[] } };
    renderer.act(() => {
      tree = renderer.create(
        createElement(DraftThumbs, {
          images: [{ pending: true, id: 'p1' }, { pending: true, id: 'p2' }, { pending: true, id: 'p3' }],
          width: CONTENT_WIDTH,
          ink: '#86BC9A',
          addDisabled: true,
          onMove: () => {},
          onRemove: () => {},
          onAdd: () => {},
        }),
      );
    });
    const mats = tree!.root.findAllByType('View').filter((node) => node.props.accessibilityLabel === '正在添加图片');
    expect(mats).toHaveLength(3);
    expect(mats[0]?.props.style?.backgroundColor ?? (Array.isArray(mats[0]?.props.style) ? mats[0]?.props.style.find((item: { backgroundColor?: string }) => item?.backgroundColor)?.backgroundColor : undefined)).toBe('#1E242B');
    expect(mats[0]?.props.accessible).toBe(true);
    expect(mats[0]?.findAllByType('ActivityIndicator')[0]?.props.color).toBe('#B9B4A8');
    expect(mats[0]?.findAllByType('ActivityIndicator')[0]?.props.size).toBe(20);
    expect(tree!.root.findAllByType('Pressable').some((node) => node.props.accessibilityLabel === '添加图片')).toBe(false);
    theme.__setThemePalette({
      surface2: '#eee',
      text3: '#666',
      imageMissing: '#ddd',
      text: '#232E28',
      card: '#FFFEFA',
      perf: '#C9C1AF',
      surfacePressed: '#E8E4DA',
      imgMat: '#ECE8DE',
      accent: '#345E48',
      text2: '#5E5A50',
    });
  });

  it('删除按钮圆底和 × 在深色浅色下是同一套', () => {
    const expected = [
      { backgroundColor: REMOVE_BADGE_BACKGROUND, marks: [REMOVE_MARK_COLOR, REMOVE_MARK_COLOR], widths: [1.75, 1.75] },
      { backgroundColor: REMOVE_BADGE_BACKGROUND, marks: [REMOVE_MARK_COLOR, REMOVE_MARK_COLOR], widths: [1.75, 1.75] },
      { backgroundColor: REMOVE_BADGE_BACKGROUND, marks: [REMOVE_MARK_COLOR, REMOVE_MARK_COLOR], widths: [1.75, 1.75] },
    ];
    theme.__setThemePalette(lightPalette);
    const lightTree = render();
    const light = removeBadges(lightTree);
    renderer.act(() => lightTree.unmount());
    theme.__setThemePalette(darkPalette);
    const darkTree = render();
    const dark = removeBadges(darkTree);
    renderer.act(() => darkTree.unmount());
    expect(light).toEqual(expected);
    expect(dark).toEqual(expected);
    expect(lightPalette.text).not.toBe(darkPalette.text);
    expect(REMOVE_BADGE_BACKGROUND).toBe('rgba(35, 46, 40, 0.9)');
    expect(REMOVE_MARK_COLOR).toBe('#FFFFFF');
  });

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
        expect(button.props.style).toEqual(editMoveButtonStyle('row'));
      }
      const labels = buttons.map((button) => String(button.props.accessibilityLabel));
      if (index === 1) expect(labels).toEqual(['第 2 张图片前移', '第 2 张图片后移']);
    });
    renderer.act(() => tree.unmount());
  });

  it('IMG-A10 IMG-24 360×640 下字号 1.3 并排、2.0 上下排，点击区不压出本格', () => {
    const screen = { width: 360, height: 640 };
    expect(CONTENT_WIDTH).toBe(screen.width - 16 * 2 - 18 * 2);
    const imageSource = readFileSync(join(process.cwd(), 'src/image.ts'), 'utf8');
    expect(imageSource).not.toContain('maxFontSizeMultiplier');
    const cell = Math.floor((CONTENT_WIDTH - EDIT_IMAGE_GAP * 2) / 3);
    const parent = editThumbFrame(cell).width;
    expect(editMoveAxis(1.3, cell)).toBe('row');
    expect(editMoveAxis(2, cell)).toBe('column');
    expect(editMoveAxis(1, cell)).toBe('row');
    const rowStyle = editMoveButtonStyle('row');
    const columnStyle = editMoveButtonStyle('column');
    expect(rowStyle.minWidth).toBe(48);
    expect(rowStyle.minHeight).toBe(48);
    expect(rowStyle.flexBasis).toBe(0);
    expect(columnStyle.minHeight).toBeGreaterThanOrEqual(48);
    expect(columnStyle.width).toBe('100%');
    expect(editMoveSlotWidth(cell, 2, 'row')).toBe(50);
    expect(editMoveSlotWidth(cell, 2, 'row') * 2).toBeLessThanOrEqual(parent);
    expect(editMoveSlotWidth(cell, 1, 'row')).toBe(parent);
    expect(editMoveSlotWidth(cell, 2, 'column')).toBe(parent);
    expect(editMoveSlotWidth(cell, 1, 'column')).toBe(parent);

    const treeRow = render(1.3);
    const rowCells = childList(treeRow.root.findAllByType('View')[0]?.props.children);
    rowCells.forEach((item, index) => {
      expect(item.props.style).toEqual({ width: parent, marginHorizontal: -4 });
      const moveRow = childList(item.props.children)[1];
      expect(moveRow?.props.style).toEqual({ flexDirection: 'row' });
      expect(moveRow?.props.style?.gap).toBeUndefined();
      const buttons = childList(moveRow?.props.children);
      const count = buttons.length as 1 | 2;
      const slot = editMoveSlotWidth(cell, count, 'row');
      let cursor = 0;
      for (const button of buttons) {
        expect(button.props.style).toEqual(rowStyle);
        const hit: [number, number] = [cursor, cursor + slot];
        expect(hit[0]).toBeGreaterThanOrEqual(0);
        expect(hit[1]).toBeLessThanOrEqual(parent);
        cursor = hit[1];
      }
      expect(cursor).toBe(parent);
      if (index === 0) expect(buttons).toHaveLength(1);
      if (index === 1) expect(buttons).toHaveLength(2);
      if (index === 2) expect(buttons).toHaveLength(1);
    });
    renderer.act(() => treeRow.unmount());

    const treeColumn = render(2);
    const columnCells = childList(treeColumn.root.findAllByType('View')[0]?.props.children);
    columnCells.forEach((item, index) => {
      expect(item.props.style).toEqual({ width: parent, marginHorizontal: -4 });
      const moveRow = childList(item.props.children)[1];
      expect(moveRow?.props.style).toEqual({ flexDirection: 'column' });
      expect(moveRow?.props.style?.gap).toBeUndefined();
      const buttons = childList(moveRow?.props.children);
      const labels = buttons.map((button) => String(button.props.accessibilityLabel));
      for (const button of buttons) {
        expect(button.props.style).toEqual(columnStyle);
        expect(editMoveSlotWidth(cell, 1, 'column')).toBe(parent);
      }
      if (index === 0) expect(labels).toEqual(['第 1 张图片后移']);
      if (index === 1) expect(labels).toEqual(['第 2 张图片前移', '第 2 张图片后移']);
      if (index === 2) expect(labels).toEqual(['第 3 张图片前移']);
    });
    const moveLabels = treeColumn.root.findAllByType('Text').map((node) => node.props.children);
    for (const node of treeColumn.root.findAllByType('Text')) {
      if (node.props.children === '前移' || node.props.children === '后移') {
        expect(node.props.numberOfLines).toBe(1);
        expect(node.props.maxFontSizeMultiplier).toBeUndefined();
      }
    }
    expect(moveLabels).toEqual(expect.arrayContaining(['前移', '后移']));
    renderer.act(() => treeColumn.unmount());
  });

  it('IMG-A10 320dp 字号 1.0 上下排且不压到隔壁格，360dp 字号 1.0 仍并排', () => {
    const wide = 360 - 16 * 2 - 18 * 2;
    const narrow = 320 - 16 * 2 - 18 * 2;
    expect(wide).toBe(CONTENT_WIDTH);
    expect(narrow).toBe(252);
    const cellWide = Math.floor((wide - EDIT_IMAGE_GAP * 2) / 3);
    const cellNarrow = Math.floor((narrow - EDIT_IMAGE_GAP * 2) / 3);
    expect(cellWide).toBe(92);
    expect(cellNarrow).toBe(78);
    expect(cellWide + EDIT_IMAGE_GAP).toBeGreaterThanOrEqual(96);
    expect(cellNarrow + EDIT_IMAGE_GAP).toBeLessThan(96);
    expect(editMoveAxis(1, cellWide)).toBe('row');
    expect(editMoveAxis(1, cellNarrow)).toBe('column');

    const treeWide = render(1, wide);
    const wideMove = childList(childList(treeWide.root.findAllByType('View')[0]?.props.children)[1]?.props.children)[1];
    expect(wideMove?.props.style).toEqual({ flexDirection: 'row' });
    renderer.act(() => treeWide.unmount());

    const frame = editThumbFrame(cellNarrow).width;
    expect(frame).toBe(86);
    const gap = EDIT_IMAGE_GAP;
    const tree = render(1, narrow);
    const cells = childList(tree.root.findAllByType('View')[0]?.props.children);
    expect(cells).toHaveLength(3);
    cells.forEach((item, index) => {
      expect(item.props.style).toEqual({ width: frame, marginHorizontal: -4 });
      const moveRow = childList(item.props.children)[1];
      expect(moveRow?.props.style).toEqual({ flexDirection: 'column' });
      const buttons = childList(moveRow?.props.children);
      const origin = index * (cellNarrow + gap);
      for (const button of buttons) {
        expect(button.props.style).toEqual(editMoveButtonStyle('column'));
        const hit: [number, number] = [origin, origin + frame];
        const nextImage = origin + cellNarrow + gap;
        expect(hit[1]).toBeLessThanOrEqual(nextImage);
        expect(hit[0]).toBeGreaterThanOrEqual(origin);
      }
      if (index === 1) expect(buttons).toHaveLength(2);
    });
    renderer.act(() => tree.unmount());
  });

  it('REC-02 添加图片是虚线方格，0 张在第一格，满 3 张消失；删除钮直径 22', () => {
    const { REMOVE_BADGE_BACKGROUND, REMOVE_BADGE_DIAMETER, REMOVE_BADGE_HIT, lightPalette } = require('@/theme/palette');
    theme.__setThemePalette(lightPalette);
    const empty = render(1, CONTENT_WIDTH, []);
    const add = empty.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === '添加图片');
    const cell = Math.floor((CONTENT_WIDTH - 16) / 3);
    expect(add?.props.style).toMatchObject({
      width: cell,
      aspectRatio: 1,
      borderRadius: 12,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: lightPalette.perf,
      backgroundColor: 'transparent',
    });
    expect(empty.root.findAllByType('ImageFrame')).toHaveLength(0);
    renderer.act(() => empty.unmount());

    const full = render();
    expect(full.root.findAllByType('Pressable').some((node) => node.props.accessibilityLabel === '添加图片')).toBe(false);
    const remove = full.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === '删除第 1 张图片');
    expect(remove?.props.style).toMatchObject({ width: REMOVE_BADGE_HIT, height: REMOVE_BADGE_HIT });
    const badge = full.root.findAllByType('View').find((node) => node.props.style?.width === REMOVE_BADGE_DIAMETER);
    expect(badge?.props.style).toMatchObject({
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: REMOVE_BADGE_BACKGROUND,
    });
    expect(REMOVE_BADGE_BACKGROUND).toBe('rgba(35, 46, 40, 0.9)');
    const marks = full.root.findAllByType('Line');
    expect(marks).toHaveLength(6);
    for (const mark of marks) {
      expect(mark.props.strokeWidth).toBe(1.75);
      expect(mark.props.stroke).toBe(REMOVE_MARK_COLOR);
    }
    expect(full.root.findAllByType('Text').some((node) => node.props.children === '×')).toBe(false);
    const badgeSvg = full.root.findAllByType('Svg')[0];
    expect(badgeSvg?.props.width).toBe(22);
    expect(badgeSvg?.props.height).toBe(22);
    renderer.act(() => full.unmount());
  });

  it('REC-02 360dp 字号 1 显示图标和「添加」，字号 2 只留 24dp 图标，格子大小不变', () => {
    const { addTileShowsLabel, ADD_TILE_ICON, ADD_TILE_FONT_CAP } = require('./addTile');
    const cell = Math.floor((CONTENT_WIDTH - 16) / 3);
    expect(cell).toBe(92);
    expect(addTileShowsLabel(1, cell)).toBe(true);
    expect(addTileShowsLabel(1.3, cell)).toBe(true);
    expect(addTileShowsLabel(2, cell)).toBe(false);
    expect(addTileShowsLabel(2, 400)).toBe(false);

    const atOne = render(1, CONTENT_WIDTH, images.slice(0, 1));
    const addOne = atOne.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === '添加图片');
    expect(addOne?.props.style).toMatchObject({ width: cell, aspectRatio: 1, overflow: 'hidden' });
    expect(atOne.root.findAllByType('Icon')[0]?.props.size).toBe(ADD_TILE_ICON);
    const label = atOne.root.findAllByType('Text').find((node) => node.props.children === '添加');
    expect(label?.props.maxFontSizeMultiplier).toBe(ADD_TILE_FONT_CAP);
    expect(label?.props.numberOfLines).toBe(1);
    expect(addOne?.props.accessibilityLabel).toBe('添加图片');
    renderer.act(() => atOne.unmount());

    const atTwo = render(2, CONTENT_WIDTH, images.slice(0, 2));
    const addTwo = atTwo.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === '添加图片');
    expect(addTwo?.props.style).toMatchObject({ width: cell, aspectRatio: 1 });
    expect(atTwo.root.findAllByType('Icon')[0]?.props.size).toBe(24);
    expect(atTwo.root.findAllByType('Text').some((node) => node.props.children === '添加' || node.props.children === '添加图片')).toBe(false);
    expect(addTwo?.props.accessibilityLabel).toBe('添加图片');
    const grown = atTwo.root.findAllByType('Svg')[0];
    expect(grown?.props.width).toBe(22);
    expect(grown?.props.height).toBe(22);
    renderer.act(() => atTwo.unmount());
  });

  it('缩略图显示地址带修订号，格子的 key 和删除仍用原路径', () => {
    const { readFileSync } = require('fs');
    const { join } = require('path');
    mockFontScale.value = 1;
    let tree: { root: { findAllByType: (type: string) => Styled[] }; unmount: () => void };
    renderer.act(() => {
      tree = renderer.create(
        createElement(DraftThumbs, {
          images: images.slice(0, 2),
          width: CONTENT_WIDTH,
          ink: '#3d7a5a',
          revision: '4-20',
          onMove: () => {},
          onRemove: () => {},
          onAdd: () => {},
        }),
      );
    });
    const frames = tree!.root.findAllByType('ImageFrame');
    expect(frames.map((frame) => frame.props.uri)).toEqual(['images/e/a.jpg?v=4-20', 'images/e/b.jpg?v=4-20']);
    const source = readFileSync(join(process.cwd(), 'src/screens/DraftThumbs.tsx'), 'utf8');
    const form = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
    expect(source).toContain('key={path}');
    expect(source).toContain('withImageRevision(imageDisplayUri(path), revision)');
    expect(source).not.toContain('removeImages');
    expect(form).toContain('revision={imageRevision}');
    expect(form).toContain('imageContentRevision');
    expect(form).toContain('removeImages([path])');
    expect(form).not.toContain('removeImages([withImageRevision');
    renderer.act(() => tree!.unmount());
  });
});
