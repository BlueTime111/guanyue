import type { WorkType } from '@guanyue/shared';

import type { IconName } from '@/components/Icon';

export function deleteWorkBody(entryCount: number): string {
  if (entryCount === 0) return '删除后无法恢复。';
  return `将同时删除这部作品的 ${entryCount} 条记录，\n删除后无法恢复。`;
}

export function entryMenuCaption(date: string, clock: string): string {
  return `${date} ${clock} 的记录`;
}

/** 说明块只取正文前两行。空正文写「记录了一次」，不出现「已编辑」。 */
export function entryDeletePreview(note: string): string {
  if (!note.trim()) return '记录了一次';
  return note.split(/\r\n|\n|\r/).slice(0, 2).join('\n');
}

/** 游戏只用文字和颜色，不配图标。 */
export function workTypeIcon(type: WorkType): IconName | undefined {
  if (type === 'MOVIE') return 'film';
  if (type === 'SERIES') return 'tv';
  if (type === 'GAME') return undefined;
  return 'manga';
}
