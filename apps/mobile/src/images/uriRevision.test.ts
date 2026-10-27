import { readFileSync } from 'fs';
import { join } from 'path';

import { imageContentRevision, logDisplayedImage, withImageRevision } from './uriRevision';

describe('图片地址修订号', () => {
  it('同一路径覆盖后查询串必须变，不能只靠 cache reload', () => {
    const uri = 'file:///data/images/e1/a.jpg';
    const before = withImageRevision(uri, imageContentRevision(0, 20));
    const after = withImageRevision(uri, imageContentRevision(1, 20));
    expect(before).toBe('file:///data/images/e1/a.jpg?v=0-20');
    expect(after).toBe('file:///data/images/e1/a.jpg?v=1-20');
    expect(before).not.toBe(after);
    expect(before.startsWith(uri)).toBe(true);
    expect(after.startsWith(uri)).toBe(true);
  });

  it('没有修订号时保持原地址；已有查询串时用 & 接上', () => {
    expect(withImageRevision('file:///a.jpg', null)).toBe('file:///a.jpg');
    expect(withImageRevision('file:///a.jpg', '')).toBe('file:///a.jpg');
    expect(withImageRevision('file:///a.jpg?x=1', '2-3')).toBe('file:///a.jpg?x=1&v=2-3');
    expect(imageContentRevision(undefined, null)).toBe('0-0');
    expect(imageContentRevision(4, 90)).toBe('4-90');
  });

  it('开发版把显示地址打进日志，正式包不打', () => {
    const saved = (globalThis as { __DEV__?: boolean }).__DEV__;
    const lines: string[] = [];
    const original = console.log;
    console.log = (...args: unknown[]) => {
      lines.push(args.map(String).join(' '));
    };
    try {
      (globalThis as { __DEV__?: boolean }).__DEV__ = false;
      logDisplayedImage('file:///a.jpg?v=1-20');
      expect(lines).toEqual([]);
      (globalThis as { __DEV__?: boolean }).__DEV__ = true;
      logDisplayedImage('file:///a.jpg?v=1-20');
      expect(lines).toEqual(['GuanyueImage file:///a.jpg?v=1-20']);
    } finally {
      console.log = original;
      (globalThis as { __DEV__?: boolean }).__DEV__ = saved;
    }
    for (const file of ['src/components/WorkCover.tsx', 'src/components/TimelineImages.tsx', 'src/components/EntryImages.tsx']) {
      const text = readFileSync(join(process.cwd(), file), 'utf8');
      expect(text).toContain('logDisplayedImage');
      expect(text).toContain('withImageRevision(imageDisplayUri(');
    }
  });
});
