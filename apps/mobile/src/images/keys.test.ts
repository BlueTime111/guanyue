import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function source(path: string): string {
  return readFileSync(join(process.cwd(), path), 'utf8');
}

describe('插图列表的 key', () => {
  it('IMG-F04 只按路径当 key，不再把序号拼进去', () => {
    for (const file of ['src/components/EntryImages.tsx', 'src/components/TimelineImages.tsx', 'src/screens/DraftThumbs.tsx', 'src/share/ShareTicket.tsx']) {
      const text = source(file);
      expect(text).toContain('key={path}');
      expect(text).not.toContain('key={`${path}-${index}`}');
    }
  });
});
