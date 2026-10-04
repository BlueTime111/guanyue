import assert from 'node:assert/strict';
import { test } from 'node:test';

import { countGraphemes } from './grapheme.ts';
import { isSameTitle, isWorkUnchanged, normalizeTitle, trimTitleEdges, validateTitle } from './title.ts';

test('isSameTitle 只折首尾空白和 ASCII 大小写', () => {
  assert.equal(isSameTitle('Frieren', ' frieren '), true);
  assert.equal(isSameTitle('Frieren', 'Ｆｒｉｅｒｅｎ'), false);
  assert.equal(isSameTitle('芙莉莲', '芙莉蓮'), false);
  assert.equal(isSameTitle('漫长的季节', '漫长的 季节'), false);
  assert.equal(isSameTitle(' 阿达\u3000', '阿达'), true);
});

test('名称里的换行换成一个空格，再去首尾空白', () => {
  assert.equal(normalizeTitle('漫长的\n季节'), '漫长的 季节');
  assert.equal(normalizeTitle('漫长的\r\n季节'), '漫长的 季节');
  assert.equal(normalizeTitle('漫长的\r季节'), '漫长的 季节');
  assert.equal(normalizeTitle('\u3000  葬送 \u3000'), '葬送');
});

test('名称按字素簇计 1 到 100', () => {
  const emoji = '👍'.repeat(100);
  const ok = validateTitle(emoji);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(countGraphemes(ok.title), 100);

  const over = validateTitle(`${emoji}👍`);
  assert.equal(over.ok, false);
  if (!over.ok) assert.equal(over.message, '名称最多 100 个字');

  const blank = validateTitle(' \n\u3000 ');
  assert.equal(blank.ok, false);
  if (!blank.ok) assert.equal(blank.message, '请填写作品名称');
});

test('作品没改才跳过写入：两边整理后逐字相同，只改大小写或中间空白算改了', () => {
  assert.equal(isWorkUnchanged('abc', 'MANGA', ' abc ', 'MANGA'), true);
  assert.equal(isWorkUnchanged('abc', 'MANGA', 'abc\n', 'MANGA'), true);
  assert.equal(isWorkUnchanged('  abc  ', 'MANGA', 'abc', 'MANGA'), true);
  assert.equal(isWorkUnchanged('abc', 'MANGA', 'ABC', 'MANGA'), false);
  assert.equal(isWorkUnchanged('a b', 'MANGA', 'a  b', 'MANGA'), false);
  assert.equal(isWorkUnchanged('abc', 'MANGA', 'abc', 'MOVIE'), false);
  assert.equal(trimTitleEdges('  a\nb  '), 'a\nb');
  assert.equal(isWorkUnchanged('a\nb', 'MANGA', 'a b', 'MANGA'), false);
});

test('一个汉字、字母、组合 emoji 都计 1', () => {
  assert.equal(countGraphemes('字'), 1);
  assert.equal(countGraphemes('A'), 1);
  assert.equal(countGraphemes('👍'), 1);
  assert.equal(countGraphemes('👍🏽'), 1);
  assert.equal(countGraphemes('👨‍👩‍👧'), 1);
  assert.equal(countGraphemes('🇨🇳'), 1);
  assert.equal(countGraphemes('e\u0301'), 1);
  assert.equal(countGraphemes('你好'), 2);
});
