import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sharePngFileName } from '@/share/name';

import { isShareTempFileName, startupImageDeletes, startupShareDeletes } from './sweepPlan';

describe('冷启动清扫', () => {
  it('删掉没有记录引用的正式图片和选图临时文件，留下正在归位的 incoming', () => {
    const referenced = new Set(['images/e1/0.jpg']);
    expect(startupImageDeletes(
      ['images/e1/0.jpg', 'images/e2/1.jpg', 'images/tmp/draft.jpg', 'images/.incoming/e9-0.jpg', 'notes.txt'],
      referenced,
    )).toEqual(['images/e2/1.jpg', 'images/tmp/draft.jpg']);
  });

  it('分享临时图按文件名清，别的缓存不动', () => {
    expect(isShareTempFileName('观阅-分享-2026-10-05-123456.png')).toBe(true);
    expect(isShareTempFileName('回首-分享-2026-10-05-123456.png')).toBe(true);
    expect(isShareTempFileName('guanyue-share.png')).toBe(true);
    expect(startupShareDeletes([
      '观阅-分享-2026-10-05-123456.png',
      '回首-分享-2026-10-05-123456.png',
      'guanyue-share.png',
      'other.png',
    ])).toEqual(['观阅-分享-2026-10-05-123456.png', '回首-分享-2026-10-05-123456.png', 'guanyue-share.png']);
  });

  it('迁移成功之后才清扫', () => {
    const source = readFileSync(join(process.cwd(), 'src/app/_layout.tsx'), 'utf8');
    const open = source.slice(source.indexOf('async function openDatabase'), source.indexOf('function WebOutlineReset'));
    expect(open.indexOf('await initDatabase')).toBeGreaterThan(-1);
    expect(open.indexOf('sweepStartupImages')).toBeGreaterThan(open.indexOf('await initDatabase'));
  });

  it('分享图文件名带手机时区的日期时间', () => {
    expect(sharePngFileName(Date.UTC(2026, 9, 5, 12, 34, 56), 'UTC')).toBe('回首-分享-2026-10-05-123456.png');
  });
});
