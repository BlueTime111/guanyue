import { deleteWorkBody, entryDeletePreview, entryMenuCaption } from './dialogs';

describe('对话框和面板文案', () => {
  it('删除作品在逗号后换行，没有记录时不提记录数', () => {
    expect(deleteWorkBody(3)).toBe('将同时删除这部作品的 3 条记录，\n删除后无法恢复。');
    expect(deleteWorkBody(0)).toBe('删除后无法恢复。');
  });

  it('记录面板说明行不带已编辑，空正文说明块写记录了一次', () => {
    expect(entryMenuCaption('10月2日', '19:30')).toBe('10月2日 19:30 的记录');
    expect(entryDeletePreview('')).toBe('记录了一次');
    expect(entryDeletePreview('第一行\n第二行\n第三行')).toBe('第一行\n第二行');
  });
});
