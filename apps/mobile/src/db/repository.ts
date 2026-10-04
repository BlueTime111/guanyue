import { normalizeNote, normalizeTitle, trimTitleEdges, type Entry, type Work, type WorkType } from '@guanyue/shared';
import type { SQLiteDatabase } from 'expo-sqlite';

import { notifyChanged } from '@/db/signal';

interface WorkRow {
  id: string;
  title: string;
  type: WorkType;
  created_at: number;
  updated_at: number;
}

interface EntryRow {
  id: string;
  work_id: string;
  note: string;
  recorded_at: number;
  updated_at: number;
}

function toWork(row: WorkRow): Work {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    workId: row.work_id,
    note: row.note,
    recordedAt: row.recorded_at,
    updatedAt: row.updated_at,
  };
}

export async function insertWork(db: SQLiteDatabase, work: Work): Promise<void> {
  await db.runAsync(
    'INSERT INTO works (id, title, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [work.id, work.title, work.type, work.createdAt, work.updatedAt],
  );
  notifyChanged();
}

/** 重试时沿用同一个 id。上次其实已经写进去了，就当成功，不覆盖已有的那一行。 */
export async function insertWorkOnce(db: SQLiteDatabase, work: Work): Promise<void> {
  if (await getWork(db, work.id)) return;
  try {
    await insertWork(db, work);
  } catch (error) {
    if (await getWork(db, work.id)) return;
    throw error;
  }
}

export async function insertEntry(db: SQLiteDatabase, entry: Entry): Promise<void> {
  await db.runAsync(
    'INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [entry.id, entry.workId, entry.note, entry.recordedAt, entry.updatedAt],
  );
  notifyChanged();
}

/** 只改正文和 updatedAt。recordedAt 保持第一次保存的时间。两边去掉首尾空白后相同就不写，库里的原文保持原样。 */
export async function updateEntryNote(db: SQLiteDatabase, id: string, note: string, updatedAt: number): Promise<void> {
  const current = await getEntry(db, id);
  if (!current || normalizeNote(current.note) === normalizeNote(note)) return;
  await db.runAsync('UPDATE entries SET note = ?, updated_at = ? WHERE id = ?', [note, updatedAt, id]);
  notifyChanged();
}

export async function deleteWork(db: SQLiteDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM entries WHERE work_id = ?', [id]);
    await db.runAsync('DELETE FROM works WHERE id = ?', [id]);
  });
  notifyChanged();
}

export async function getEntry(db: SQLiteDatabase, id: string): Promise<Entry | null> {
  const row = await db.getFirstAsync<EntryRow>('SELECT * FROM entries WHERE id = ?', [id]);
  return row ? toEntry(row) : null;
}

export async function listEntries(db: SQLiteDatabase, workId: string): Promise<Entry[]> {
  const rows = await db.getAllAsync<EntryRow>(
    'SELECT * FROM entries WHERE work_id = ? ORDER BY recorded_at DESC, id DESC',
    [workId],
  );
  return rows.map(toEntry);
}

export async function countWorks(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM works');
  return row?.count ?? 0;
}

export async function countEntries(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM entries');
  return row?.count ?? 0;
}

export async function listWorks(db: SQLiteDatabase): Promise<Work[]> {
  const rows = await db.getAllAsync<WorkRow>('SELECT * FROM works ORDER BY created_at DESC, id DESC');
  return rows.map(toWork);
}

export async function getWork(db: SQLiteDatabase, id: string): Promise<Work | null> {
  const row = await db.getFirstAsync<WorkRow>('SELECT * FROM works WHERE id = ?', [id]);
  return row ? toWork(row) : null;
}

export interface WorkSummaryRow extends Work {
  entryCount: number;
  latestRecordedAt: number | null;
  latestNote: string | null;
}

interface SummarySql extends WorkRow {
  entry_count: number;
  latest_recorded_at: number | null;
  latest_note: string | null;
}

export async function listWorkSummaries(db: SQLiteDatabase): Promise<WorkSummaryRow[]> {
  const rows = await db.getAllAsync<SummarySql>(`
    SELECT
      w.*,
      (SELECT COUNT(*) FROM entries e WHERE e.work_id = w.id) AS entry_count,
      (SELECT e.recorded_at FROM entries e WHERE e.work_id = w.id ORDER BY e.recorded_at DESC, e.id DESC LIMIT 1) AS latest_recorded_at,
      (SELECT e.note FROM entries e WHERE e.work_id = w.id ORDER BY e.recorded_at DESC, e.id DESC LIMIT 1) AS latest_note
    FROM works w
  `);
  return rows.map((row) => ({
    ...toWork(row),
    entryCount: row.entry_count,
    latestRecordedAt: row.latest_recorded_at,
    latestNote: row.latest_note,
  }));
}

export async function updateWork(db: SQLiteDatabase, id: string, title: string, type: WorkType, updatedAt: number): Promise<void> {
  const current = await getWork(db, id);
  // 原名只去首尾空白，传入的名称再把换行转成空格。中间换行或空格不同就要写入。
  if (current && normalizeTitle(title) === trimTitleEdges(current.title) && current.type === type) return;
  await db.runAsync('UPDATE works SET title = ?, type = ?, updated_at = ? WHERE id = ?', [title, type, updatedAt, id]);
  notifyChanged();
}

export async function deleteEntry(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM entries WHERE id = ?', [id]);
  notifyChanged();
}

export async function entryExists(db: SQLiteDatabase, id: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ id: string }>('SELECT id FROM entries WHERE id = ?', [id]);
  return row != null;
}

export interface TimelineItem extends Entry {
  title: string;
  type: WorkType;
}

interface TimelineSql extends EntryRow {
  title: string;
  type: WorkType;
}

export async function queryTimeline(
  db: SQLiteDatabase,
  options: { type: WorkType | null; cursor: { recordedAt: number; id: string } | null; limit: number },
): Promise<TimelineItem[]> {
  const type = options.type;
  const cursor = options.cursor;
  const rows = await db.getAllAsync<TimelineSql>(
    `
    SELECT e.*, w.title AS title, w.type AS type
    FROM entries e
    JOIN works w ON w.id = e.work_id
    WHERE (? IS NULL OR w.type = ?)
      AND (
        ? IS NULL
        OR e.recorded_at < ?
        OR (e.recorded_at = ? AND e.id < ?)
      )
    ORDER BY e.recorded_at DESC, e.id DESC
    LIMIT ?
    `,
    [
      type,
      type,
      cursor ? 1 : null,
      cursor?.recordedAt ?? 0,
      cursor?.recordedAt ?? 0,
      cursor?.id ?? '',
      options.limit,
    ],
  );
  return rows.map((row) => ({ ...toEntry(row), title: row.title, type: row.type }));
}

export async function readLibrary(db: SQLiteDatabase): Promise<{ works: Work[]; entries: Entry[] }> {
  let works: Work[] = [];
  let entries: Entry[] = [];
  await db.withTransactionAsync(async () => {
    works = await listWorks(db);
    const rows = await db.getAllAsync<EntryRow>('SELECT * FROM entries ORDER BY recorded_at DESC, id DESC');
    entries = rows.map(toEntry);
  });
  return { works, entries };
}

/** 事务内清空并写入备份。失败时由调用方的事务回滚。 */
export async function replaceLibrary(db: SQLiteDatabase, works: readonly Work[], entries: readonly Entry[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM entries');
    await db.runAsync('DELETE FROM works');
    for (const work of works) {
      await db.runAsync('INSERT INTO works (id, title, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
        work.id,
        work.title,
        work.type,
        work.createdAt,
        work.updatedAt,
      ]);
    }
    for (const entry of entries) {
      await db.runAsync('INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
        entry.id,
        entry.workId,
        entry.note,
        entry.recordedAt,
        entry.updatedAt,
      ]);
    }
  });
  notifyChanged();
}

export async function getMeta(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setMeta(db: SQLiteDatabase, key: string, value: string, updatedAt: number, notify = true): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    [key, value, updatedAt],
  );
  if (notify) notifyChanged();
}
