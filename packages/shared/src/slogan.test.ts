import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clampSloganInput, DEFAULT_SHARE_SLOGAN, saveSlogan, sloganWidth } from './slogan.ts';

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
