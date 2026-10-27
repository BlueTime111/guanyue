import { zonedDateTimeToUtc } from '@guanyue/shared';

import { filterWorks, pickSameTitle, sectionWorks, sortWorks, workInitial, type WorkSummary } from './works';

const zone = 'Asia/Shanghai';
const sunday = zonedDateTimeToUtc(2026, 10, 4, 21, 8, 0, zone);

function work(partial: Partial<WorkSummary> & Pick<WorkSummary, 'id' | 'title'>): WorkSummary {
  return {
    type: 'MANGA',
    createdAt: sunday,
    updatedAt: sunday,
    entryCount: 0,
    latestRecordedAt: null,
    latestNote: null,
    latestCoverPath: null,
    latestCoverRevision: null,
    imageCacheRevision: 0,
    ...partial,
  };
}

describe('作品列表排序和分组', () => {
  it('名称排序是 3D、Ab、阿达、Apple、bat，分组为 0–9、A、B', () => {
    const items = [
      work({ id: 'bat', title: 'bat', type: 'MOVIE' }),
      work({ id: 'apple', title: 'Apple', type: 'MOVIE' }),
      work({ id: 'ada', title: '阿达', type: 'MANGA' }),
      work({ id: '3d', title: '3D', type: 'MOVIE' }),
      work({ id: 'ab', title: 'Ab', type: 'SERIES' }),
      work({ id: 'book', title: '《三体》', type: 'MANGA' }),
    ];
    const names = sortWorks(items, 'name').map((item) => item.title);
    expect(names).toEqual(['3D', 'Ab', '阿达', 'Apple', 'bat', '《三体》']);
    const sections = sectionWorks(items, 'name', '', sunday, zone).map((section) => section.title);
    expect(sections).toEqual(['0–9', 'A', 'B', '#']);
  });

  it('有搜索词时不分组', () => {
    const items = [work({ id: 'a', title: '葬送的芙莉莲' }), work({ id: 'b', title: '进击的巨人', type: 'SERIES' })];
    const found = filterWorks(items, ' 进击 ', 'ALL');
    expect(found.map((item) => item.id)).toEqual(['b']);
    expect(sectionWorks(found, 'recent', '进击', sunday, zone)).toEqual([{ title: '', items: found }]);
  });

  it('周日的今天和本周分开，无记录按添加时间', () => {
    const monday = zonedDateTimeToUtc(2026, 9, 28, 12, 0, 0, zone);
    const items = [
      work({ id: 'today', title: '今天', latestRecordedAt: sunday, entryCount: 1 }),
      work({ id: 'week', title: '本周', latestRecordedAt: monday, entryCount: 1 }),
      work({ id: 'old', title: '更早', createdAt: zonedDateTimeToUtc(2026, 9, 1, 8, 0, 0, zone) }),
    ];
    const titles = sectionWorks(items, 'recent', '', sunday, zone).map((section) => [section.title, section.items.map((item) => item.id)]);
    expect(titles).toEqual([
      ['今天', ['today']],
      ['本周', ['week']],
      ['更早', ['old']],
    ]);
  });

  it('首字去掉书名号，英文大写', () => {
    expect(workInitial('《三体》')).toBe('三');
    expect(workInitial('apple')).toBe('A');
    expect(workInitial('「鬼灭之刃」')).toBe('鬼');
  });

  it('同名优先最近有记录的那部', () => {
    const items = [
      work({ id: 'new', title: '同名', createdAt: 30 }),
      work({ id: 'logged', title: '同名', createdAt: 10, latestRecordedAt: 20, entryCount: 1 }),
    ];
    expect(pickSameTitle(items)?.id).toBe('logged');
    expect(pickSameTitle([work({ id: 'a', title: '无', createdAt: 1 }), work({ id: 'b', title: '无', createdAt: 5 })])?.id).toBe('b');
  });
});
