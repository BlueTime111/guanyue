import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readWorksSession, resetWorksSession, updateWorksSession } from './session';

describe('作品列表本次会话', () => {
  afterEach(() => resetWorksSession());

  it('切走再回来，搜索词和类型筛选还在', () => {
    updateWorksSession({ query: '海', type: 'MANGA' });
    expect(readWorksSession()).toEqual({ query: '海', type: 'MANGA' });
  });

  it('列表页回到前台时重新读这次会话里的筛选', () => {
    const source = readFileSync(join(process.cwd(), 'src/app/index.tsx'), 'utf8');
    const at = source.indexOf('useFocusEffect(');
    expect(at).toBeGreaterThan(-1);
    expect(source.slice(at, at + 240)).toContain('readWorksSession()');
  });
});
