/* eslint-disable @typescript-eslint/no-require-imports */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';

jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  const listeners = { remove() {} };
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: host('TextInput'),
    Pressable: host('Pressable'),
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    StyleSheet: { create: (styles: any) => styles, flatten: (style: any) => style ?? {}, hairlineWidth: 1 },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (value: number) => value },
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
  };
});

const { ShareSloganSettings } = require('./ShareSloganSettings');
const TR = require('react-test-renderer');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function render(props: Record<string, unknown>) {
  let tree: any;
  TR.act(() => {
    tree = TR.create(createElement(ShareSloganSettings, {
      saved: '拾忆',
      open: true,
      draft: '拾忆',
      onOpen: () => {},
      onDraft: () => {},
      onReset: () => {},
      ...props,
    }));
  });
  return tree;
}

function previewText(tree: any): string {
  const preview = tree.root.findByProps({ testID: 'slogan-preview' });
  return preview.findAll((node: { type: string }) => node.type === 'Text').map((node: { props: { children?: unknown } }) => (typeof node.props.children === 'string' ? node.props.children : '')).join('');
}

describe('分享落款设置', () => {
  it('粘贴换行变成空格，空落款预览没有中点', () => {
    const onDraft = jest.fn();
    const tree = render({ draft: '拾忆', onDraft });
    const input = tree.root.findByType('TextInput');
    input.props.onChangeText('拾\n忆');
    expect(onDraft).toHaveBeenCalledWith('拾 忆');
    expect(previewText(tree)).toBe('回首 · 拾忆');
    expect(tree.root.findByProps({ testID: 'slogan-preview' }).props.allowFontScaling).toBeUndefined();

    const empty = render({ draft: '   ', saved: '', open: true });
    expect(previewText(empty)).toBe('回首');
    expect(previewText(empty)).not.toContain('·');
  });

  it('恢复默认在输入框右侧', () => {
    const onReset = jest.fn();
    const tree = render({ onReset });
    const button = tree.root.findAll((node: { type: string; props: { accessibilityLabel?: string } }) => node.type === 'Pressable' && node.props.accessibilityLabel === '恢复默认')[0];
    expect(button).toBeTruthy();
    button.props.onPress();
    expect(onReset).toHaveBeenCalled();
    const ordered = tree.root.findAll((node: { type: string; props: { accessibilityLabel?: string } }) => node.type === 'TextInput' || node.props.accessibilityLabel === '恢复默认');
    const kinds = ordered.map((node: { type: string; props: { accessibilityLabel?: string } }) => (node.type === 'TextInput' ? 'input' : node.props.accessibilityLabel));
    expect(kinds[0]).toBe('input');
    expect(kinds.indexOf('恢复默认')).toBeGreaterThan(0);
  });

  it('落款行在关于上面，导出和恢复都带这个字段', () => {
    const settings = readFileSync(join(process.cwd(), 'src/app/settings.tsx'), 'utf8');
    expect(settings.indexOf('<ShareSloganSettings')).toBeLessThan(settings.indexOf('关于 · 回首'));
    expect(settings).toContain('shareSlogan: await readShareSlogan(db)');
    expect(settings).toContain('writeShareSlogan(db, pending.backup.shareSlogan ?? DEFAULT_SHARE_SLOGAN');
    expect(settings).not.toContain('versionCode');
  });
});
