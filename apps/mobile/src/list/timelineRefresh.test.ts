import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beginTimelineRefresh, timelineShowsSpinner } from './timelineRefresh';

describe('时间线刷新', () => {
  it('IMG-F01 已有记录时不转圈、不卸列表；只有首屏才转圈', () => {
    expect(beginTimelineRefresh(0)).toEqual({ showSpinner: true });
    expect(beginTimelineRefresh(12)).toEqual({ showSpinner: false });
    expect(timelineShowsSpinner(true, 0)).toBe(true);
    expect(timelineShowsSpinner(true, 4)).toBe(false);
    expect(timelineShowsSpinner(false, 0)).toBe(false);

    const source = readFileSync(join(process.cwd(), 'src/app/timeline.tsx'), 'utf8');
    expect(source).toContain('if (beginTimelineRefresh(itemsRef.current.length).showSpinner) setLoading(true)');
    expect(source).toContain('timelineShowsSpinner(loading, items.length)');
    expect(source).toContain('if (request.current !== token) return');
    expect(source).not.toContain('setItems([])');
  });
});
