import { addCalendarDays, zonedDateTimeToUtc, zonedParts } from '@guanyue/shared';
import type { SQLiteDatabase } from 'expo-sqlite';

import { countWorks, insertEntry, insertWork, setMeta } from '@/db/repository';
import { readPhoneTimeZone } from '@/hooks/usePhoneTimeZone';

/** 截图用的示例数据。已有作品时不重复写入。 */
export async function seedShowcase(db: SQLiteDatabase): Promise<void> {
  if ((await countWorks(db)) > 0) return;
  const timeZone = readPhoneTimeZone();
  const now = Date.now();
  const today = zonedParts(now, timeZone);
  const at = (year: number, month: number, day: number, hour: number, minute: number) =>
    zonedDateTimeToUtc(year, month, day, hour, minute, 0, timeZone);
  const todayAt = at(today.year, today.month, today.day, 21, 8);
  const yesterdayParts = addCalendarDays(today.year, today.month, today.day, -1);
  const weekParts = addCalendarDays(today.year, today.month, today.day, -3);
  const longNote = '有些故事，要走很远以后才读得懂。今晚又翻到了那一话，纸页边角都磨软了。想把这一刻留下来，不写进度，只记得自己还在看。';

  const works = [
    { id: 'seed-frieren', title: '葬送的芙莉莲', type: 'MANGA' as const, createdAt: at(today.year, today.month, today.day, 9, 0) },
    { id: 'seed-1917', title: '1917', type: 'MOVIE' as const, createdAt: at(weekParts.year, weekParts.month, weekParts.day, 20, 0) },
    { id: 'seed-season', title: '漫长的季节', type: 'SERIES' as const, createdAt: at(2025, 11, 2, 18, 0) },
  ];
  for (const work of works) {
    await insertWork(db, { ...work, updatedAt: work.createdAt });
  }
  await insertEntry(db, {
    id: 'seed-e1',
    workId: 'seed-frieren',
    note: longNote,
    recordedAt: todayAt,
    updatedAt: todayAt,
  });
  await insertEntry(db, {
    id: 'seed-e2',
    workId: 'seed-frieren',
    note: '',
    recordedAt: at(yesterdayParts.year, yesterdayParts.month, yesterdayParts.day, 20, 40),
    updatedAt: at(yesterdayParts.year, yesterdayParts.month, yesterdayParts.day, 20, 40) + 60_000,
  });
  await insertEntry(db, {
    id: 'seed-e3',
    workId: 'seed-1917',
    note: '一口气看完，中间没有停。',
    recordedAt: at(weekParts.year, weekParts.month, weekParts.day, 21, 12),
    updatedAt: at(weekParts.year, weekParts.month, weekParts.day, 21, 12),
  });
  const old = at(2025, 12, 30, 19, 30);
  await insertEntry(db, {
    id: 'seed-e4',
    workId: 'seed-season',
    note: '第一集的雪还没化。',
    recordedAt: old,
    updatedAt: old + 1000,
  });
  await setMeta(db, 'worksSort', 'recent', now, false);
  await setMeta(db, 'timelineType', 'ALL', now, false);
}
