import { clearAllMemoryDrafts, clearMemoryDraft, readMemoryDraft, rememberDraft, writeMemoryDraft } from './memory';

describe('未保存的文字只在内存', () => {
  it('清掉之后下次新建读不到', () => {
    writeMemoryDraft('draft:work:new', '{"title":"放弃的名字"}');
    expect(readMemoryDraft('draft:work:new')).toContain('放弃的名字');
    clearMemoryDraft('draft:work:new');
    expect(readMemoryDraft('draft:work:new')).toBeNull();
  });

  it('只有和原文不同才记草稿，没改动会清掉', () => {
    rememberDraft('draft:entry:e1', '{"note":"原文"}', false);
    expect(readMemoryDraft('draft:entry:e1')).toBeNull();
    rememberDraft('draft:entry:e1', '{"note":"改过"}', true);
    expect(readMemoryDraft('draft:entry:e1')).toContain('改过');
    rememberDraft('draft:entry:e1', '{"note":"原文"}', false);
    expect(readMemoryDraft('draft:entry:e1')).toBeNull();
  });

  it('恢复备份清掉全部草稿', () => {
    writeMemoryDraft('draft:entry:e1', '{"note":"旧正文"}');
    writeMemoryDraft('draft:work:w1', '{"title":"旧名字"}');
    clearAllMemoryDrafts();
    expect(readMemoryDraft('draft:entry:e1')).toBeNull();
    expect(readMemoryDraft('draft:work:w1')).toBeNull();
  });
});
