import type { Entry, Work, WorkType } from '@guanyue/shared';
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

export async function insertEntry(db: SQLiteDatabase, entry: Entry): Promise<void> {
  await db.runAsync(
    'INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [entry.id, entry.workId, entry.note, entry.recordedAt, entry.updatedAt],
  );
  notifyChanged();
}

/** 只改正文和 updatedAt。recordedAt 保持第一次保存的时间。 */
export async function updateEntryNote(db: SQLiteDatabase, id: string, note: string, updatedAt: number): Promise<void> {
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
