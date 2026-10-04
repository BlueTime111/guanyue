// v1.9 裁定后合并前必须修的项（N1 见 qa3-fold.test.ts；这里是 N2、N3、作品名两边去空白）。
// 在 b0ce3ef 上预计失败；修好后应全部通过。静态检查是启发式，最终以组件 / 真机用例为准。
import { readFileSync } from 'fs';
import { join } from 'path';
import { isWorkUnchanged } from '@guanyue/shared';
import { initDatabase } from '@/db/migrate';
import { openMemoryDatabase } from '@/db/memory-sqlite';
import { getWork, insertWork, updateWork } from '@/db/repository';
import * as memory from '@/draft/memory';

const ROOT = join(__dirname, '..');
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const W = { id: 'w1', title: '  海贼王 ', type: 'MANGA' as const, createdAt: 10, updatedAt: 10 };

describe('作品名两边去首尾空白（A06、AW-12、AW-13、AW-18，PRD §4.2、§15 第 57 条）', () => {
  it('AW-18 恢复来的「  海贼王 」不改就保存（或输入「海贼王」）：不写库，原名逐字节保留', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, W);
    await updateWork(db, 'w1', '海贼王', 'MANGA', 99);
    const row = await getWork(db, 'w1');
    expect(row?.title).toBe('  海贼王 ');
    expect(row?.updatedAt).toBe(10);
    sqlite.close();
  });
  it('AW-18 只改大小写仍算修改', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, { ...W, title: ' one piece ' });
    await updateWork(db, 'w1', 'One Piece', 'MANGA', 99);
    expect(await getWork(db, 'w1')).toMatchObject({ title: 'One Piece', updatedAt: 99 });
    sqlite.close();
  });
  it('shared isWorkUnchanged 两边都整理', () => {
    expect(isWorkUnchanged('  海贼王 ', 'MANGA', '海贼王', 'MANGA')).toBe(true);
    expect(isWorkUnchanged(' one piece ', 'MANGA', 'One Piece', 'MANGA')).toBe(false);
  });
  it('WorkForm 没改判断也对库中原名去空白（用 isWorkUnchanged 或 normalizeTitle(initial.title)）', () => {
    const f = src('screens/WorkForm.tsx');
    expect(f).toMatch(/isWorkUnchanged\(|normalizeTitle\(initial\.title\)|initial\.title\.trim\(\)/);
  });
});

describe('草稿（A42、RA-31、RA-32、AW-19、AW-20、PS-10，PRD §4.4 规则 10）', () => {
  it('RA-31 / AW-19 只在内容和打开时不同才写草稿；改回原样要清掉', () => {
    for (const f of ['screens/RecordForm.tsx', 'screens/WorkForm.tsx']) {
      const s = src(f);
      const inline = s.indexOf('writeMemoryDraft(draftKey');
      if (inline !== -1) {
        const eff = s.slice(Math.max(0, inline - 200), inline + 200);
        expect([f, /dirty/.test(eff) && /clearMemoryDraft\(draftKey\)/.test(eff)]).toEqual([f, true]);
        continue;
      }
      const at = s.indexOf('rememberDraft(draftKey');
      const eff = s.slice(Math.max(0, at - 250), at + 250);
      expect([f, at >= 0 && /dirty|!==\s*initial/.test(eff) && /clearMemoryDraft\(draftKey\)/.test(s)]).toEqual([f, true]);
    }
  });
  it('draft/memory 提供清空全部草稿的函数，调用后读不到任何草稿', () => {
    const fn = Object.entries(memory).find(([k, v]) => typeof v === 'function' && /clear.*(All|Drafts)|reset/i.test(k) && k !== 'clearMemoryDraft');
    expect(fn).toBeDefined();
    memory.writeMemoryDraft('draft:work:new', '{"title":"x"}');
    memory.writeMemoryDraft('draft:entry:e1', '{"note":"y"}');
    (fn![1] as () => void)();
    expect(memory.readMemoryDraft('draft:work:new')).toBeNull();
    expect(memory.readMemoryDraft('draft:entry:e1')).toBeNull();
  });
  it('PS-10 / RA-32 / AW-20 恢复成功后清空全部草稿（在 replaceLibrary 之后、失败分支之外）', () => {
    const s = src('app/settings.tsx');
    const body = s.slice(s.indexOf('async function restore()'), s.indexOf('} catch {', s.indexOf('await replaceLibrary(')));
    const after = body.slice(body.indexOf('await replaceLibrary('));
    expect(after).toMatch(/clear\w*(All|Drafts)\w*\(\)|reset\w*Drafts?\w*\(\)/i);
  });
});

describe('删除记录说明块最多 2 行（RD-05、RD-06，SPEC §6.5）', () => {
  it('正文 Text 设 numberOfLines={2}，末尾省略号（不设 clip）', () => {
    const d = src('app/work/[id]/index.tsx');
    const i = d.indexOf('entryDeletePreview(confirmEntry.note)');
    const open = d.lastIndexOf('<Text', i);
    const tag = d.slice(open, i);
    expect(tag).toMatch(/numberOfLines=\{2\}/);
    expect(tag).not.toMatch(/ellipsizeMode="clip"/);
  });
});
