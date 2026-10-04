import { clearMemoryDraft, readMemoryDraft, writeMemoryDraft } from './memory';

describe('未保存的文字只在内存', () => {
  it('清掉之后下次新建读不到', () => {
    writeMemoryDraft('draft:work:new', '{"title":"放弃的名字"}');
    expect(readMemoryDraft('draft:work:new')).toContain('放弃的名字');
    clearMemoryDraft('draft:work:new');
    expect(readMemoryDraft('draft:work:new')).toBeNull();
  });
});
