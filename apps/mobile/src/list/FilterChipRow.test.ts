import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('react-native', () => {
  const React = require('react');
  const scrollTo = jest.fn();
  return {
    scrollTo,
    ScrollView: React.forwardRef((props: { children?: unknown }, ref: { current?: { scrollTo: typeof scrollTo } } | null) => {
      React.useImperativeHandle(ref, () => ({ scrollTo }));
      return React.createElement('ScrollView', props, props.children);
    }),
    View: (props: { children?: unknown }) => React.createElement('View', props, props.children),
  };
});

jest.mock('@/components/ui', () => {
  const React = require('react');
  return {
    Chip: (props: { label: string; numberOfLines?: number }) => React.createElement('Chip', props),
  };
});

const renderer = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { FilterChipRow } = require('./FilterChipRow');
const { scrollTo, ScrollView, View } = require('react-native') as {
  scrollTo: jest.Mock;
  ScrollView: unknown;
  View: unknown;
};

const items = [
  { id: 'a', label: '全部' },
  { id: 'b', label: '漫画' },
  { id: 'c', label: '电影' },
  { id: 'd', label: '剧集' },
  { id: 'e', label: '游戏' },
];

function layout(node: { props: { onLayout?: (event: unknown) => void } }, width: number) {
  node.props.onLayout?.({ nativeEvent: { layout: { width, height: 34, x: 0, y: 0 } } });
}

describe('筛选栏选中项滚进可视区', () => {
  it('点到半露出的项时用真实间距和留白滚进来，不再等下一次 onLayout', () => {
    scrollTo.mockClear();
    let tree!: { root: { findByType: (type: unknown) => { props: { onLayout?: (event: unknown) => void } }; findAllByType: (type: unknown) => { props: { onLayout?: (event: unknown) => void; numberOfLines?: number } }[] }; unmount: () => void; update: (node: unknown) => void };
    renderer.act(() => {
      tree = renderer.create(createElement(FilterChipRow, { items, selectedId: 'a', onSelect() {} }));
    });
    renderer.act(() => {
      layout(tree.root.findByType(ScrollView), 328);
      for (const chip of tree.root.findAllByType(View)) layout(chip, 100);
    });
    expect(scrollTo).toHaveBeenCalledWith({ x: 0, animated: false });
    for (const chip of tree.root.findAllByType('Chip')) {
      expect(chip.props.numberOfLines).toBe(1);
    }
    scrollTo.mockClear();
    renderer.act(() => {
      tree.update(createElement(FilterChipRow, { items, selectedId: 'c', onSelect() {} }));
    });
    expect(scrollTo).toHaveBeenCalledWith({ x: 62, animated: false });
    renderer.act(() => {
      tree.unmount();
    });
  });

  it('只有筛选栏的 Chip 单行，别的 Chip 不写死 numberOfLines', () => {
    const ui = readFileSync(join(process.cwd(), 'src/components/ui.tsx'), 'utf8');
    const chip = ui.slice(ui.indexOf('export function Chip'), ui.indexOf('export function FieldError'));
    expect(chip).toContain('numberOfLines={numberOfLines}');
    expect(chip).not.toContain('numberOfLines={1}');
    const row = readFileSync(join(process.cwd(), 'src/list/FilterChipRow.tsx'), 'utf8');
    expect(row).toContain('numberOfLines={1}');
  });
});
