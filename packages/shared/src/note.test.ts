import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isNoteUnchanged, normalizeNote, noteExceedsLimit, noteLiveCount, validateNote } from './note.ts';

test('备注去掉首尾空白和空行，只剩空白则是空字符串', () => {
  assert.equal(normalizeNote('  你好 \n'), '你好');
  assert.equal(normalizeNote('\n\n 第一行\n第二行 \n\n'), '第一行\n第二行');
  assert.equal(normalizeNote('   \n \t \u3000 '), '');
  assert.equal(normalizeNote(''), '');
  assert.equal(normalizeNote('中间\n留着'), '中间\n留着');
});

test('1000 个 emoji 可以保存，1001 个不行', () => {
  const ok = validateNote('👍'.repeat(1000));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.note, '👍'.repeat(1000));

  const over = validateNote('👍'.repeat(1001));
  assert.equal(over.ok, false);
  if (!over.ok) assert.equal(over.message, '最多 1000 个字，请删减后再保存');
  assert.equal(noteExceedsLimit(`\n${'啊'.repeat(1000)}\n`), false);
  assert.equal(noteExceedsLimit(`\n${'啊'.repeat(1001)}\n`), true);
});

test('正文两边去掉首尾空白后逐字相同才算没改，大小写或中间空白不同算改了', () => {
  assert.equal(isNoteUnchanged('第一句', '  第一句 \n'), true);
  assert.equal(isNoteUnchanged('  海  ', '海'), true);
  assert.equal(isNoteUnchanged('海', '  海\n'), true);
  assert.equal(isNoteUnchanged('abc', 'ABC'), false);
  assert.equal(isNoteUnchanged('a b', 'a  b'), false);
  assert.equal(isNoteUnchanged('第一句', '第一句。'), false);
});

test('实时计数看原文，超限看去掉首尾空白之后', () => {
  assert.equal(noteLiveCount('  啊  '), 5);
  assert.equal(noteExceedsLimit('  啊  '), false);
  assert.equal(noteLiveCount(' '), 1);
  const spaces = validateNote('   \n');
  assert.equal(spaces.ok, true);
  if (spaces.ok) assert.equal(spaces.note, '');
});
