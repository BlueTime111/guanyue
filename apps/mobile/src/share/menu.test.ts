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
      expect(source.slice(share, remove)).not.toContain('note');
    }
  });

  it('短票根也有更多，能进同一套分享', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/rows.tsx'), 'utf8');
    const marker = 'if (!note && images.length === 0)';
    let from = 0;
    let found = 0;
    while (from < source.length) {
      const start = source.indexOf(marker, from);
      if (start < 0) break;
      const slice = source.slice(start, start + 1400);
      expect(slice).toContain('MoreButton');
      expect(slice).toContain('onMore');
      found += 1;
      from = start + marker.length;
    }
    expect(found).toBe(2);
  });
});
