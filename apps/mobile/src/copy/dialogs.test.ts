import { readFileSync } from 'fs';
import { join } from 'path';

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

  it('说明块最多两行，长段落不会把删除按钮挤出屏幕', () => {
    const paragraph = '字'.repeat(1000);
    expect(entryDeletePreview(paragraph)).toBe(paragraph);
    const screen = readFileSync(join(__dirname, '../app/work/[id]/index.tsx'), 'utf8');
    const at = screen.lastIndexOf('entryDeletePreview');
    const preview = screen.slice(at - 260, at);
    expect(preview).toMatch(/numberOfLines=\{2\}/);
    expect(preview).toMatch(/ellipsizeMode="tail"/);
    const ui = readFileSync(join(__dirname, '../components/ui.tsx'), 'utf8');
    const header = ui.slice(ui.indexOf('accessibilityRole="header"'), ui.indexOf('accessibilityRole="header"') + 320);
    expect(header).not.toMatch(/numberOfLines|ellipsizeMode/);
    expect(screen).toContain('title={`删除《${work.title}》？`}');
  });
});
