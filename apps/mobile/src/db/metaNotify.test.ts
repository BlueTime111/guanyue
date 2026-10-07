import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function source(path: string): string {
  return readFileSync(join(process.cwd(), path), 'utf8');
}

describe('界面偏好不通知数据变更', () => {
  it('IMG-F02 时间线筛选和作品排序写入时不广播，导出时间仍通知', () => {
    expect(source('src/app/timeline.tsx')).toContain("setMeta(db, 'timelineType', next, Date.now(), false)");
    expect(source('src/app/index.tsx')).toContain("setMeta(db, 'worksSort', next, Date.now(), false)");
    const settings = source('src/app/settings.tsx');
    const at = settings.indexOf("setMeta(db, 'lastExportAt'");
    expect(at).toBeGreaterThan(-1);
    const call = settings.slice(at, settings.indexOf(')', at));
    expect(call).not.toContain('false');
  });
});
