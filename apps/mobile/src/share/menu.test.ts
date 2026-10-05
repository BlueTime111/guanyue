import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { entryMenuLabels } from './menu';

describe('记录菜单顺序', () => {
  it('分享在编辑之前，删除在最后', () => {
    expect(entryMenuLabels()).toEqual(['分享', '编辑', '删除']);
  });

  it('详情和时间线都按这个顺序引用', () => {
    const root = join(process.cwd(), 'src');
    for (const file of ['app/work/[id]/index.tsx', 'app/timeline.tsx']) {
      const source = readFileSync(join(root, file), 'utf8');
      const share = source.indexOf("label: '分享'");
      const edit = source.indexOf("label: '编辑'", share);
      const remove = source.indexOf("label: '删除'", edit);
      expect(share).toBeGreaterThan(-1);
      expect(share).toBeLessThan(edit);
      expect(edit).toBeLessThan(remove);
    }
  });
});
