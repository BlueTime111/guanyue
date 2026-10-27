import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clampSloganInput, DEFAULT_SHARE_SLOGAN, nextSloganDraft, saveSlogan, shareSloganFromBackup, sloganInputIsComposing, sloganWidth } from './slogan.ts';

test('汉字和 ASCII 按显示宽度计，上限 8', () => {
  assert.equal(sloganWidth('拾忆'), 2);
  assert.equal(sloganWidth('ABCDEFGH'), 4);
  assert.equal(sloganWidth('A拾'), 1.5);
  assert.equal(clampSloganInput('一二三四五六七八九'), '一二三四五六七八');
  assert.equal(sloganWidth(clampSloganInput('一二三四五六七八九')), 8);
  assert.equal(clampSloganInput('ABCDEFGHIJKLMNOPQ'), 'ABCDEFGHIJKLMNOP');
  assert.equal(sloganWidth('ABCDEFGHIJKLMNOP'), 8);
  assert.equal(clampSloganInput('ABCDEFGHIJKLMNO中'), 'ABCDEFGHIJKLMNO');
});

test('emoji 按完整字素簇计 1，ZWJ 序列不拆开', () => {
  assert.equal(sloganWidth('😀'), 1);
  assert.equal(sloganWidth('👍🏻'), 1);
  const family = '👨‍👩‍👧‍👦';
  assert.equal(sloganWidth(family), 1);
  assert.equal(clampSloganInput(`${family}一二三四五六七八`), `${family}一二三四五六七`);
  assert.equal(clampSloganInput(family.repeat(9)).includes('‍'), true);
  assert.equal(sloganWidth(clampSloganInput(family.repeat(9))), 8);
});

test('粘贴的换行变成空格，保存时去掉首尾空白', () => {
  assert.equal(clampSloganInput('拾\n忆'), '拾 忆');
  assert.equal(clampSloganInput('拾\r\n忆'), '拾 忆');
  assert.equal(saveSlogan('  拾忆  '), '拾忆');
  assert.equal(saveSlogan('\n拾忆\n'), '拾忆');
  assert.equal(saveSlogan('   '), '');
  assert.equal(saveSlogan('\u3000拾忆\u3000'), '拾忆');
});

test('空落款没有字，默认文案仍是拾忆', () => {
  assert.equal(saveSlogan(''), '');
  assert.equal(DEFAULT_SHARE_SLOGAN, '拾忆');
});

test('逐字超出退回上一份，插在中间不吃掉最后一个字', () => {
  const full = '一二三四五六七八';
  assert.equal(nextSloganDraft(full, '一二三九四五六七八'), full);
  assert.equal(nextSloganDraft(full, `${full}九`), full);
  assert.equal(nextSloganDraft('ABCDEFGHIJKLMNOP', '中BCDEFGHIJKLMNOP'), 'ABCDEFGHIJKLMNOP');
  assert.equal(nextSloganDraft('一二三', '一二九三'), '一二九三');
  assert.equal(nextSloganDraft('拾', '拾 '), '拾 ');
});

test('粘贴超长仍截到 8，组合中的拼音不截断', () => {
  assert.equal(nextSloganDraft('', '一二三四五六七八九'), '一二三四五六七八');
  assert.equal(nextSloganDraft('拾', '一二三四五六七八九'), '一二三四五六七八');
  const composing = '一二三四五六七八nihao';
  assert.equal(sloganInputIsComposing('一二三四五六七八', composing), true);
  assert.equal(nextSloganDraft('一二三四五六七八', composing, { composing: true }), composing);
  assert.equal(nextSloganDraft('一二三四五六七八', composing), '一二三四五六七八');
  assert.equal(sloganInputIsComposing('', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), false);
  assert.equal(nextSloganDraft('', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ABCDEFGHIJKLMNOP');
});

test('输入和备份导入去掉制表符、零宽字符和双向控制符', () => {
  const family = '👨‍👩‍👧‍👦';
  assert.equal(clampSloganInput('春\t风'), '春风');
  assert.equal(clampSloganInput('春\u200b风'), '春风');
  assert.equal(clampSloganInput('\u202e春风\u202c'), '春风');
  assert.equal(clampSloganInput(`\u200b\u202e${family}`), family);
  assert.equal(sloganWidth(family), 1);
  assert.equal(saveSlogan(' \u200b拾忆\u202c '), '拾忆');
  assert.equal(shareSloganFromBackup('春\t\u200b风\u202e'), '春风');
  assert.equal(shareSloganFromBackup(family), family);
  assert.equal(nextSloganDraft('春', '春\t风'), '春风');
});
