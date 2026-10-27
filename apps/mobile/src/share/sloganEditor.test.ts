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
    expect(previewText(tree)).toBe('分享图上显示：回首 · 拾忆');
    const preview = tree.root.findByProps({ testID: 'slogan-preview' });
    expect(preview.props.allowFontScaling).toBeUndefined();
    expect(preview.props.style).toMatchObject({ marginTop: 8, color: '#5E5A50', fontSize: 13 });
    expect(tree.root.findByType('TextInput').props.style.fontSize).toBe(16);
    expect(tree.root.findByProps({ testID: 'slogan-count' }).props.children).toBe('2/8');
    expect(tree.root.findByProps({ testID: 'slogan-editor-row' }).props.style.gap).toBe(12);

    const empty = render({ draft: '   ', saved: '', open: true });
    expect(previewText(empty)).toBe('分享图上显示：回首');
    expect(previewText(empty)).not.toContain('·');
    expect(empty.root.findByProps({ testID: 'slogan-count' }).props.children).toBe('3/8');

    const ascii = render({ draft: 'A', open: true });
    expect(ascii.root.findByProps({ testID: 'slogan-count' }).props.children).toBe('1/8');
    const pair = render({ draft: 'Ab', open: true });
    expect(pair.root.findByProps({ testID: 'slogan-count' }).props.children).toBe('1/8');
  });

  it('恢复默认在输入框右侧，已经是拾忆时变灰', () => {
    const onReset = jest.fn();
    const tree = render({ onReset, draft: '拾忆' });
    const button = tree.root.findAll((node: { type: string; props: { accessibilityLabel?: string } }) => node.type === 'Pressable' && node.props.accessibilityLabel === '恢复默认')[0];
    expect(button).toBeTruthy();
    expect(button.props.disabled).toBe(true);
    expect(button.props.style.minHeight).toBeGreaterThanOrEqual(44);
    expect(button.props.style.minWidth).toBeGreaterThanOrEqual(44);
    expect(button.findByType('Text').props.style.color).toBe('#ABA597');
    const ordered = tree.root.findAll((node: { type: string; props: { accessibilityLabel?: string } }) => node.type === 'TextInput' || node.props.accessibilityLabel === '恢复默认');
    const kinds = ordered.map((node: { type: string; props: { accessibilityLabel?: string } }) => (node.type === 'TextInput' ? 'input' : node.props.accessibilityLabel));
    expect(kinds[0]).toBe('input');
    expect(kinds.indexOf('恢复默认')).toBeGreaterThan(0);

    const changed = render({ onReset, draft: '夜航', saved: '拾忆' });
    const enabled = changed.root.findAll((node: { type: string; props: { accessibilityLabel?: string } }) => node.type === 'Pressable' && node.props.accessibilityLabel === '恢复默认')[0];
    expect(enabled.props.disabled).toBe(false);
    expect(enabled.findByType('Text').props.style.color).toBe('#345E48');
    enabled.props.onPress();
    expect(onReset).toHaveBeenCalled();
  });

  it('编辑时标题行不重复当前落款', () => {
    const open = render({ open: true, saved: '夜航', draft: '夜航' });
    const header = open.root.findAll((node: { type: string; props: { accessibilityLabel?: string } }) => node.type === 'Pressable' && node.props.accessibilityLabel === '分享落款')[0];
    expect(header.findAll((node: { type: string }) => node.type === 'Text').map((node: { props: { children?: string } }) => node.props.children)).toEqual(['分享落款']);
    expect(open.root.findAll((node: { type: string; props: { style?: { marginBottom?: number } } }) => node.type === 'View' && node.props.style?.marginBottom === 24)).toHaveLength(1);

    const closed = render({ open: false, saved: '夜航' });
    const row = closed.root.findByProps({ accessibilityLabel: '分享落款，夜航' });
    expect(row.findAll((node: { type: string }) => node.type === 'Text').map((node: { props: { children?: string } }) => node.props.children)).toEqual(['分享落款', '夜航']);
  });

  it('落款行在关于上面，导出和恢复都带这个字段', () => {
    const settings = readFileSync(join(process.cwd(), 'src/app/settings.tsx'), 'utf8');
    expect(settings.indexOf('<ShareSloganSettings')).toBeLessThan(settings.indexOf('关于 · 回首'));
    expect(settings).toContain('shareSlogan: await readShareSlogan(db)');
    expect(settings).toContain('saveSlogan(pending.backup.shareSlogan ?? DEFAULT_SHARE_SLOGAN)');
    expect(settings).toContain('key: SHARE_SLOGAN_META_KEY');
    const restoreAt = settings.indexOf('async function restore');
    const restoreBody = settings.slice(restoreAt, settings.indexOf('clearAllMemoryDrafts', restoreAt));
    expect(restoreBody).toContain('replaceLibrary');
    expect(restoreBody).not.toContain('writeShareSlogan');
    expect(settings).toContain('publishShareSlogan(value)');
    expect(settings).toContain('writeShareSlogan(db, next, nowMs(), false)');
    expect(settings).not.toContain('versionCode');
  });

  it('逐字超出退回原文，拼音组合不写回截断，粘贴仍截断', () => {
    const onDraft = jest.fn();
    const onCommit = jest.fn();
    const full = '一二三四五六七八';
    const tree = render({ draft: full, onDraft, onCommit });
    const input = tree.root.findByType('TextInput');
    input.props.onChangeText('一二三九四五六七八');
    expect(onDraft).toHaveBeenLastCalledWith(full);
    input.props.onChangeText(`${full}ni`);
    expect(onDraft).toHaveBeenLastCalledWith(`${full}ni`);
    input.props.onBlur();
    expect(onCommit).toHaveBeenCalledWith(full);

    const pasted = render({ draft: '', onDraft });
    pasted.root.findByType('TextInput').props.onChangeText('一二三四五六七八九');
    expect(onDraft).toHaveBeenLastCalledWith('一二三四五六七八');
  });

  it('离开页面和失焦同一条收口，半截拼音不会原样提交', () => {
    const onCommit = jest.fn();
    const commitRef = { current: null as null | (() => void) };
    const tree = render({ draft: '拾忆', onCommit, commitRef });
    tree.root.findByType('TextInput').props.onChangeText('拾n');
    expect(onCommit).not.toHaveBeenCalled();
    commitRef.current?.();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('拾忆');

    const settings = readFileSync(join(process.cwd(), 'src/app/settings.tsx'), 'utf8');
    const at = settings.indexOf('if (!sloganOpenRef.current) return;');
    const cleanup = settings.slice(at, at + 160);
    expect(cleanup).toContain('commitSloganRef.current?.()');
    expect(cleanup).not.toContain('sloganDraftRef');
    expect(cleanup).not.toContain('writeShareSlogan');
  });
});
