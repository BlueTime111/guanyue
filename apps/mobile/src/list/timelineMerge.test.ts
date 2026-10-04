import { mergeIfCurrent } from './timelineMerge';

describe('时间线翻页', () => {
  const page = [{ id: 'a' }, { id: 'b' }];

  it('筛选已经换过时，旧的一页不能拼进来', () => {
    expect(mergeIfCurrent(1, 2, page, [{ id: 'old' }])).toBeNull();
  });

  it('还是同一次请求时，接在后面并且不重复', () => {
    expect(mergeIfCurrent(2, 2, page, [{ id: 'b' }, { id: 'c' }])).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  });
});
