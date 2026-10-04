import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compareByName, groupByName, nameGroup, nameSortUnits } from './sort.ts';

function row(title: string, createdAt = 1, id = title) {
  return { title, createdAt, id };
}

test('示例顺序：3D、Ab、阿达、Apple、bat', () => {
  const titles = ['bat', 'Apple', '阿达', '3D', 'Ab'];
  const sorted = titles.map((title) => row(title)).sort(compareByName);
  assert.deepEqual(
    sorted.map((item) => item.title),
    ['3D', 'Ab', '阿达', 'Apple', 'bat'],
  );
});

test('数字逐位比较，10 在 2 前面', () => {
  const sorted = ['2', '10', '3D'].map((title) => row(title)).sort(compareByName);
  assert.deepEqual(
    sorted.map((item) => item.title),
    ['10', '2', '3D'],
  );
});

test('字母相同时，英文排在中文前面', () => {
  const sorted = ['阿', 'a', 'A'].map((title) => row(title)).sort(compareByName);
  assert.deepEqual(
    sorted.map((item) => item.title),
    ['A', 'a', '阿'],
  );
  const a = nameSortUnits('a');
  const han = nameSortUnits('阿');
  assert.equal(a[0]?.origin, 'latin');
  assert.equal(han[0]?.origin, 'han');
  assert.equal(String.fromCharCode(han[0]?.value ?? 0), 'a');
});

test('全角数字和字母按半角，中间空格不进排序键', () => {
  assert.deepEqual(nameSortUnits('３Ｄ'), nameSortUnits('3D'));
  assert.deepEqual(nameSortUnits('Ａpple'), nameSortUnits('Apple'));
  assert.deepEqual(nameSortUnits('A pple'), nameSortUnits('Apple'));
  assert.equal(nameSortUnits('A pple').some((unit) => unit.origin === 'other'), false);
});

test('同名时添加时间早的在前，再按 id 升序', () => {
  const sorted = [row('阿达', 20, 'b'), row('阿达', 10, 'z'), row('阿达', 10, 'a')].sort(compareByName);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['a', 'z', 'b'],
  );
});

test('名称分组：0–9 最前，A–Z 居中，# 最后', () => {
  const items = [row('《三体》'), row('bat'), row('Apple'), row('阿达'), row('3D')].sort(compareByName);
  const groups = groupByName(items, (item) => item.title);
  assert.deepEqual(
    groups.map((group) => group.name),
    ['0–9', 'A', 'B', '#'],
  );
  assert.deepEqual(groups[0]?.items.map((item) => item.title), ['3D']);
  assert.deepEqual(groups[1]?.items.map((item) => item.title), ['阿达', 'Apple']);
  assert.deepEqual(groups[2]?.items.map((item) => item.title), ['bat']);
  assert.deepEqual(groups[3]?.items.map((item) => item.title), ['《三体》']);
  assert.equal(nameGroup('3D'), '0–9');
  assert.equal(nameGroup('《三体》'), '#');
  assert.equal(nameGroup('bat'), 'B');
});
