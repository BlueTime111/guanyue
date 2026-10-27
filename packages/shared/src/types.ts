import type { ImageSize } from './aspect.ts';

/**
 * 作品类型。不沿用 WatchLog 的 show / manga / book。
 * GAME 排在最后。vc15 及更早不认识它，含游戏的备份会被整份拒绝。
 */
export const WORK_TYPES = ['MANGA', 'MOVIE', 'SERIES', 'GAME'] as const;

export type WorkType = (typeof WORK_TYPES)[number];

export const WORK_TYPE_LABEL: Record<WorkType, string> = {
  MANGA: '漫画',
  MOVIE: '电影',
  SERIES: '剧集',
  GAME: '游戏',
};

export function isWorkType(value: unknown): value is WorkType {
  return value === 'MANGA' || value === 'MOVIE' || value === 'SERIES' || value === 'GAME';
}

export interface Work {
  id: string;
  title: string;
  /** 分类 id。内置是 MANGA / MOVIE / SERIES / GAME，自定义是 uuid。 */
  type: string;
  createdAt: number;
  updatedAt: number;
}

export interface Entry {
  id: string;
  workId: string;
  /** 无文字时为空字符串，不使用 null。 */
  note: string;
  recordedAt: number;
  updatedAt: number;
  /** 0–3 个私有目录相对路径，按展示顺序。无图为 []。 */
  images: string[];
  /** 与 images 等长。旧备份可以没有；缺了就从文件头补，再不行按 16:9。 */
  imageSizes?: ImageSize[];
}

/** 作品详情里，改过正文才显示「已编辑」。 */
export function isEntryEdited(entry: { recordedAt: number; updatedAt: number }): boolean {
  return entry.updatedAt > entry.recordedAt;
}
