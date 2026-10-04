import { readWorksSession, resetWorksSession, updateWorksSession } from './session';

describe('作品列表本次会话', () => {
  afterEach(() => resetWorksSession());

  it('切走再回来，搜索词和类型筛选还在', () => {
    updateWorksSession({ query: '海', type: 'MANGA' });
    expect(readWorksSession()).toEqual({ query: '海', type: 'MANGA' });
  });
});
