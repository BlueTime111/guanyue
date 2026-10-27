import { compareByName, groupByName, groupByTime, type Work } from '@guanyue/shared';

export type WorksSort = 'recent' | 'added' | 'name';
/** `ALL`，或者分类 id（内置枚举或自定义 uuid）。 */
export type TypeFilter = string;

export interface WorkSummary extends Work {
  entryCount: number;
  latestRecordedAt: number | null;
  latestNote: string | null;
  /** 最近一条记录的第一张图。这一条没有图就是 null，不往更早的记录找。 */
  latestCoverPath: string | null;
  /** 最近一条记录的 updatedAt。和 imageCacheRevision 一起写进图片地址。 */
  latestCoverRevision: number | null;
  /** 同一路径被覆盖后递增。安卓按 URI 缓存，只换 key 不够。 */
  imageCacheRevision: number;
}

export const SORT_LABEL: Record<WorksSort, string> = {
  recent: '最近记录',
  added: '最近添加',
  name: '名称',
};

export function isWorksSort(value: string | null | undefined): value is WorksSort {
  return value === 'recent' || value === 'added' || value === 'name';
}

export function activityAt(work: WorkSummary): number {
  return work.latestRecordedAt ?? work.createdAt;
}

export function filterWorks(works: readonly WorkSummary[], query: string, type: TypeFilter): WorkSummary[] {
  const needle = query.trim().toLowerCase();
  return works.filter((work) => {
    if (type !== 'ALL' && work.type !== type) return false;
    if (!needle) return true;
    return work.title.toLowerCase().includes(needle);
  });
}

function byIdDesc(a: { id: string }, b: { id: string }): number {
  if (a.id === b.id) return 0;
  return a.id < b.id ? 1 : -1;
}

export function sortWorks(works: readonly WorkSummary[], sort: WorksSort): WorkSummary[] {
  const copy = [...works];
  if (sort === 'name') {
    copy.sort(compareByName);
    return copy;
  }
  if (sort === 'added') {
    copy.sort((a, b) => b.createdAt - a.createdAt || byIdDesc(a, b));
    return copy;
  }
  copy.sort((a, b) => activityAt(b) - activityAt(a) || byIdDesc(a, b));
  return copy;
}

export interface WorkSection {
  title: string;
  items: WorkSummary[];
}

export function sectionWorks(
  works: readonly WorkSummary[],
  sort: WorksSort,
  query: string,
  now: number,
  timeZone: string,
): WorkSection[] {
  const sorted = sortWorks(works, sort);
  if (sorted.length === 0) return [];
  if (query.trim()) return [{ title: '', items: sorted }];
  if (sort === 'name') {
    return groupByName(sorted, (work) => work.title).map((group) => ({ title: group.name, items: group.items }));
  }
  const timeOf = sort === 'added' ? (work: WorkSummary) => work.createdAt : activityAt;
  return groupByTime(sorted, timeOf, now, timeZone).map((group) => ({ title: group.name, items: group.items }));
}

const INITIAL_SKIP = /^[\s\u3000《「“"'‘’(（\[【]+/u;

export function workInitial(title: string): string {
  const stripped = title.replace(INITIAL_SKIP, '');
  const source = stripped.length > 0 ? stripped : title.trim();
  const first = Array.from(source)[0];
  if (!first) return '·';
  return /^[a-z]$/.test(first) ? first.toUpperCase() : first;
}

/** 多部同名时，进最近一条记录最晚的；都没有记录则进最近添加的。 */
export function pickSameTitle(works: readonly WorkSummary[]): WorkSummary | null {
  if (works.length === 0) return null;
  return (
    [...works].sort((a, b) => {
      if (a.latestRecordedAt != null || b.latestRecordedAt != null) {
        if (a.latestRecordedAt == null) return 1;
        if (b.latestRecordedAt == null) return -1;
        if (a.latestRecordedAt !== b.latestRecordedAt) return b.latestRecordedAt - a.latestRecordedAt;
      }
      if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
      return byIdDesc(a, b);
    })[0] ?? null
  );
}
