import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isEntryEdited } from './types.ts';
import {
  allocateAutoBackupFileName,
  autoBackupInstant,
  BACKUP_ARCHIVE_MAX_BYTES,
  BACKUP_IMAGE_MAX_BYTES,
  BACKUP_JSON_MAX_BYTES,
  backupZipSizeError,
  compareAutoBackupNames,
  parseBackup,
  planAutoBackupRetention,
} from './backup.ts';

const work = {
  id: 'w1',
  title: '葬送的芙莉莲',
  type: 'MANGA',
  createdAt: 10,
  updatedAt: 10,
};

const entry = {
  id: 'e1',
  workId: 'w1',
  note: '有些故事，要走很远以后才读得懂。',
  recordedAt: 20,
  updatedAt: 20,
};

function file(extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    app: 'guanyue',
    schemaVersion: 1,
    exportedAt: 30,
    works: [work],
    entries: [entry],
    ...extra,
  });
}

test('拒绝 WatchLog 备份', () => {
  const result = parseBackup(JSON.stringify({ app: 'watchlog', libraryItems: [], media: [] }));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.code, 'watchlog');
    assert.equal(result.message, '这是 WatchLog 的备份，回首不能导入');
  }
});

test('合法观阅备份可以通过，别的 app 不行', () => {
  const ok = parseBackup(file());
  assert.equal(ok.ok, true);
  const other = parseBackup(JSON.stringify({ app: 'other', schemaVersion: 1, works: [], entries: [], exportedAt: 1 }));
  assert.equal(other.ok, false);
  if (!other.ok) assert.equal(other.code, 'not-guanyue');
  const broken = parseBackup('{');
  assert.equal(broken.ok, false);
  if (!broken.ok) assert.equal(broken.code, 'unreadable');
});

test('更高的 schema、缺字段、坏类型、超长、换行、重复、坏时间和孤儿记录', () => {
  const newer = parseBackup(file({ schemaVersion: 4 }));
  assert.equal(newer.ok, false);
  if (!newer.ok) assert.equal(newer.code, 'newer-schema');

  const badSchema = parseBackup(file({ schemaVersion: 0 }));
  assert.equal(badSchema.ok, false);
  if (!badSchema.ok) assert.equal(badSchema.code, 'bad-schema');

  const missing = parseBackup(JSON.stringify({ app: 'guanyue', schemaVersion: 1, exportedAt: 1, works: [{}], entries: [] }));
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.code, 'incomplete');

  const badType = parseBackup(file({ works: [{ ...work, type: 'show' }] }));
  assert.equal(badType.ok, false);
  if (!badType.ok) assert.equal(badType.code, 'bad-type');

  const game = parseBackup(file({ works: [{ ...work, title: '原神', type: 'GAME' }] }));
  assert.equal(game.ok, true);

  const tooLong = parseBackup(file({ works: [{ ...work, title: '啊'.repeat(101) }] }));
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.equal(tooLong.code, 'too-long');

  const newline = parseBackup(file({ works: [{ ...work, title: '漫长的\n季节' }] }));
  assert.equal(newline.ok, false);
  if (!newline.ok) assert.equal(newline.code, 'bad-title');

  const duplicate = parseBackup(file({ works: [work, work] }));
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) assert.equal(duplicate.code, 'duplicate');

  const badTime = parseBackup(file({ works: [{ ...work, createdAt: -1 }] }));
  assert.equal(badTime.ok, false);
  if (!badTime.ok) assert.equal(badTime.code, 'bad-time');

  const orphan = parseBackup(file({ entries: [{ ...entry, workId: 'missing' }] }));
  assert.equal(orphan.ok, false);
  if (!orphan.ok) assert.equal(orphan.code, 'orphan');
});

test('updatedAt 晚于 recordedAt 才算已编辑', () => {
  assert.equal(isEntryEdited({ recordedAt: 20, updatedAt: 20 }), false);
  assert.equal(isEntryEdited({ recordedAt: 20, updatedAt: 21 }), true);
});

test('自动备份文件名用 UTC，冲突加 -2、-3', () => {
  const date = new Date(Date.parse('2026-10-03T19:38:00Z'));
  assert.equal(allocateAutoBackupFileName(date, []), 'guanyue-20261003-193800Z.zip');
  assert.equal(
    allocateAutoBackupFileName(date, ['guanyue-20261003-193800Z.zip']),
    'guanyue-20261003-193800Z-2.zip',
  );
  assert.equal(
    allocateAutoBackupFileName(date, ['guanyue-20261003-193800Z.zip', 'guanyue-20261003-193800Z-2.zip']),
    'guanyue-20261003-193800Z-3.zip',
  );
  assert.equal(autoBackupInstant('guanyue-20261003-193800Z-2.json'), Date.parse('2026-10-03T19:38:00Z'));
});

test('按文件名保留最新 3 份，且不删刚写入的那份', () => {
  const names = [
    'guanyue-20261001-000000Z.json',
    'guanyue-20261002-000000Z.json',
    'guanyue-20261003-000000Z.json',
    'guanyue-20261003-000000Z-2.json',
    'guanyue-20261003-000000Z-10.json',
    'guanyue-20261003-000000Z-9.json',
  ];
  const sorted = [...names].sort(compareAutoBackupNames);
  assert.deepEqual(sorted.slice(-4), [
    'guanyue-20261003-000000Z.json',
    'guanyue-20261003-000000Z-2.json',
    'guanyue-20261003-000000Z-9.json',
    'guanyue-20261003-000000Z-10.json',
  ]);

  const kept = planAutoBackupRetention(names, 'guanyue-20261003-000000Z-10.json');
  assert.deepEqual(kept.keep, [
    'guanyue-20261003-000000Z-2.json',
    'guanyue-20261003-000000Z-9.json',
    'guanyue-20261003-000000Z-10.json',
  ]);

  const old = 'guanyue-20261001-000000Z.json';
  const forced = planAutoBackupRetention(names, old);
  assert.equal(forced.keep.includes(old), true);
  assert.equal(forced.remove.includes(old), false);
  assert.equal(forced.keep.length, 4);
});

test('保留 3 份时 zip 和 json 放在一起，删最旧的，不管后缀', () => {
  const names = [
    'guanyue-20261001-000000Z.zip',
    'guanyue-20261002-000000Z.json',
    'guanyue-20261003-000000Z.zip',
    'guanyue-20261004-000000Z.json',
  ];
  const plan = planAutoBackupRetention(names, 'guanyue-20261004-000000Z.json');
  assert.deepEqual(plan.keep, [
    'guanyue-20261002-000000Z.json',
    'guanyue-20261003-000000Z.zip',
    'guanyue-20261004-000000Z.json',
  ]);
  assert.deepEqual(plan.remove, ['guanyue-20261001-000000Z.zip']);
});

test('清理只删除合法自动备份文件名，notes.txt 保留', () => {
  const names = [
    'notes.txt',
    'guanyue-bad.json',
    'guanyue-20261001-000000Z.json',
    'guanyue-20261002-000000Z.json',
    'guanyue-20261003-000000Z.json',
    'guanyue-20261004-000000Z.json',
  ];
  const plan = planAutoBackupRetention(names, 'guanyue-20261004-000000Z.json');
  assert.equal(plan.remove.includes('notes.txt'), false);
  assert.equal(plan.remove.includes('guanyue-bad.json'), false);
  assert.equal(plan.keep.includes('notes.txt'), false);
  assert.equal(plan.keep.includes('guanyue-bad.json'), false);
  assert.deepEqual(plan.remove, ['guanyue-20261001-000000Z.json']);
  assert.deepEqual(plan.keep, [
    'guanyue-20261002-000000Z.json',
    'guanyue-20261003-000000Z.json',
    'guanyue-20261004-000000Z.json',
  ]);
});

test('透明 PNG 的路径可以进备份', () => {
  const path = 'images/e1/sticker.png';
  const parsed = parseBackup(file({ schemaVersion: 2, entries: [{ ...entry, images: [path] }] }), new Set([path]));
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.backup.entries[0]?.images, [path]);
});

test('IMG-A09 非法 imageSizes 丢掉，整份备份仍然通过', () => {
  const path = 'images/e1/0.jpg';
  const files = new Set([path]);
  const base = { ...entry, images: [path] };
  const invalid = [
    [{ width: 640, height: 480 }, { width: 10, height: 10 }],
    [{ width: 1.5, height: 480 }],
    [{ width: 0, height: 480 }],
    [{ width: -1, height: 480 }],
    [{ width: '640', height: 480 }],
    [640],
    { width: 640, height: 480 },
    '640',
  ];
  for (const imageSizes of invalid) {
    const parsed = parseBackup(file({ schemaVersion: 2, entries: [{ ...base, imageSizes }] }), files);
    assert.equal(parsed.ok, true, JSON.stringify(imageSizes));
    if (parsed.ok) assert.equal(parsed.backup.entries[0]?.imageSizes, undefined);
  }
  const kept = parseBackup(
    file({ schemaVersion: 2, entries: [{ ...base, imageSizes: [{ width: 640, height: 480 }] }] }),
    files,
  );
  assert.equal(kept.ok, true);
  if (kept.ok) assert.deepEqual(kept.backup.entries[0]?.imageSizes, [{ width: 640, height: 480 }]);
});

test('v1 JSON 没有 images 字段时按 0 张图', () => {
  const parsed = parseBackup(file());
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.backup.entries[0]?.images, []);
});

test('v2 带图可以过，缺文件、越界、超过 3 张则失败', () => {
  const path = 'images/e1/0.jpg';
  const withImage = file({
    schemaVersion: 2,
    entries: [{ ...entry, images: [path] }],
  });
  const missing = parseBackup(withImage, new Set());
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.message, '备份里的插图不完整或无法读取');

  const bare = parseBackup(withImage);
  assert.equal(bare.ok, false);
  if (!bare.ok) assert.equal(bare.code, 'bad-images');

  const ok = parseBackup(withImage, new Set([path]));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.backup.entries[0]?.images, [path]);

  const escaped = parseBackup(
    file({ schemaVersion: 2, entries: [{ ...entry, images: ['images/../secret.jpg'] }] }),
    new Set(['images/../secret.jpg']),
  );
  assert.equal(escaped.ok, false);
  if (!escaped.ok) assert.equal(escaped.code, 'bad-images');

  const tooMany = parseBackup(
    file({
      schemaVersion: 2,
      entries: [{ ...entry, images: ['images/e1/0.jpg', 'images/e1/1.jpg', 'images/e1/2.jpg', 'images/e1/0.jpg'] }],
    }),
    new Set(['images/e1/0.jpg', 'images/e1/1.jpg', 'images/e1/2.jpg']),
  );
  assert.equal(tooMany.ok, false);
  if (!tooMany.ok) assert.equal(tooMany.code, 'bad-images');
});

test('v1 带非空 images 是格式错误，不是缺图', () => {
  const parsed = parseBackup(file({ entries: [{ ...entry, images: ['images/e1/0.jpg'] }] }));
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.equal(parsed.code, 'bad-schema');
    assert.equal(parsed.message, '备份格式不正确');
  }
  const empty = parseBackup(file({ entries: [{ ...entry, images: [] }] }));
  assert.equal(empty.ok, true);
});

test('备份体积、单图和压缩比超限都按读不了这份备份', () => {
  const jsonOk = { name: 'backup.json', compressed: BACKUP_JSON_MAX_BYTES, uncompressed: BACKUP_JSON_MAX_BYTES };
  assert.equal(backupZipSizeError([jsonOk]), null);
  const jsonOver = backupZipSizeError([{ ...jsonOk, compressed: jsonOk.compressed + 1, uncompressed: jsonOk.uncompressed + 1 }]);
  assert.equal(jsonOver?.code, 'unreadable');
  assert.equal(jsonOver?.message, '这个文件无法读取，不是回首的备份');

  const imageOk = { name: 'images/e1/0.jpg', compressed: BACKUP_IMAGE_MAX_BYTES, uncompressed: BACKUP_IMAGE_MAX_BYTES };
  assert.equal(backupZipSizeError([imageOk]), null);
  assert.equal(backupZipSizeError([{ ...imageOk, uncompressed: imageOk.uncompressed + 1, compressed: imageOk.compressed + 1 }])?.code, 'unreadable');

  assert.equal(backupZipSizeError([{ name: 'a.jpg', compressed: 10, uncompressed: 1000 }]), null);
  assert.equal(backupZipSizeError([{ name: 'a.jpg', compressed: 10, uncompressed: 1001 }])?.code, 'unreadable');
  assert.equal(backupZipSizeError([{ name: 'a.jpg', compressed: 0, uncompressed: 1 }])?.code, 'unreadable');

  const chunk = BACKUP_IMAGE_MAX_BYTES;
  const count = Math.floor(BACKUP_ARCHIVE_MAX_BYTES / chunk);
  const packed = Array.from({ length: count }, (_, index) => ({
    name: `images/e${index}/0.jpg`,
    compressed: chunk,
    uncompressed: chunk,
  }));
  const remain = BACKUP_ARCHIVE_MAX_BYTES - count * chunk;
  packed.push({ name: 'tail.bin', compressed: remain, uncompressed: remain });
  assert.equal(backupZipSizeError(packed), null);
  packed.push({ name: 'over.bin', compressed: 1, uncompressed: 1 });
  assert.equal(backupZipSizeError(packed)?.code, 'unreadable');
});

test('同一张图被两条记录引用时整份恢复失败', () => {
  const path = 'images/e1/0.jpg';
  const parsed = parseBackup(
    file({
      schemaVersion: 2,
      entries: [
        { ...entry, images: [path] },
        { ...entry, id: 'e2', images: [path] },
      ],
    }),
    new Set([path]),
  );
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.equal(parsed.code, 'duplicate');
    assert.equal(parsed.message, '备份里有重复的数据');
  }
});

test('旧备份没有落款时仍能导入，解析结果升到当前 schema，并补上四个内置分类', () => {
  const oldBackup = parseBackup(file({ schemaVersion: 2 }));
  assert.equal(oldBackup.ok, true);
  if (oldBackup.ok) {
    assert.equal(oldBackup.backup.schemaVersion, 3);
    assert.equal(oldBackup.backup.shareSlogan, undefined);
    assert.equal(oldBackup.backup.categories?.length, 4);
    assert.equal(oldBackup.backup.categories?.every((category) => category.builtin && !category.hidden), true);
  }
  const withSlogan = parseBackup(file({ schemaVersion: 2, shareSlogan: '  春风又绿  ' }));
  assert.equal(withSlogan.ok, true);
  if (withSlogan.ok) {
    assert.equal(withSlogan.backup.schemaVersion, 3);
    assert.equal(withSlogan.backup.shareSlogan, '春风又绿');
  }
  const empty = parseBackup(file({ schemaVersion: 2, shareSlogan: '   ' }));
  assert.equal(empty.ok, true);
  if (empty.ok) assert.equal(empty.backup.shareSlogan, '');
  const ignored = parseBackup(file({ schemaVersion: 2, shareSlogan: 12 }));
  assert.equal(ignored.ok, true);
  if (ignored.ok) assert.equal(ignored.backup.shareSlogan, undefined);
  const tooWide = parseBackup(file({ schemaVersion: 2, shareSlogan: '一二三四五六七八九' }));
  assert.equal(tooWide.ok, true);
  if (tooWide.ok) assert.equal(tooWide.backup.shareSlogan, '一二三四五六七八');
});
