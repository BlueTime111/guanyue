import { stickyHeaderIndices } from './sticky';

describe('分组标题吸顶下标', () => {
  it('有列表页头时，分组标题的下标要加一', () => {
    const kinds = ['header', 'work', 'work', 'header', 'work'];
    expect(stickyHeaderIndices(kinds, 'header', true)).toEqual([1, 4]);
  });

  it('没有页头时，下标就是数据下标', () => {
    expect(stickyHeaderIndices(['date', 'entry', 'date'], 'date', false)).toEqual([0, 2]);
  });
});
