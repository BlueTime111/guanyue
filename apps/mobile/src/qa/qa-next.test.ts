// v1.8 裁定后，对下一个提交的预期（PRD §4.2、§4.4 规则 8/10、A06、A42；SPEC 邮戳 clip）。
// 现在（75f4088）预计失败；修好后应全部通过。部分是静态启发式检查，最终以组件 / 真机用例为准。
import { readFileSync } from 'fs';
import { join } from 'path';
const ROOT = join(__dirname, '..');
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const between = (s: string, a: string, b: string) => {
  const i = s.indexOf(a);
  const j = s.indexOf(b, i + a.length);
  return i < 0 || j < 0 ? '' : s.slice(i, j);
};

describe('下一提交预期（v1.8 裁定）', () => {
  it('F3 / A42 / RA-29：草稿只在内存，记录页和作品表单都不读写 SQLite', () => {
    for (const f of ['screens/RecordForm.tsx', 'screens/WorkForm.tsx']) {
      const s = src(f);
      expect(s).not.toMatch(/setMeta\(\s*db\s*,\s*draftKey/);
      expect(s).not.toMatch(/getMeta\(\s*db\s*,\s*draftKey/);
    }
  });
  it('F14 / RE-08、RE-09：正文和插图都没变时，保存不写记录', () => {
    const save = between(src('screens/RecordForm.tsx'), 'async function save()', 'commitEntryImages(');
    expect(save).toMatch(/checked\.note\s*!==\s*normalizeNote\(initialNote\)/);
    expect(save).toMatch(/sameImageList/);
    expect(src('screens/RecordForm.tsx')).not.toMatch(/updateEntryNote\(/);
  });
  it('AW-12、AW-13、DN-24：作品名逐字相同且类型未变时，不做同名判定、不调用 updateWork', () => {
    const persist = between(src('screens/WorkForm.tsx'), 'async function persist', 'summaryFor(');
    expect(persist).toMatch(/checked\.title\s*(===|!==)|(===|!==)\s*checked\.title/);
  });
  it('TK-13、TK-29、TK-30：每个邮戳 / 印章 Text 都有 ellipsizeMode="clip"', () => {
    const t = src('components/Ticket.tsx');
    const r = src('screens/RecordForm.tsx');
    expect(t.match(/ellipsizeMode="clip"/g)?.length ?? 0).toBe(t.match(/adjustsFontSizeToFit/g)?.length);
    expect(r.match(/ellipsizeMode="clip"/g)?.length ?? 0).toBe(r.match(/adjustsFontSizeToFit/g)?.length);
    expect(t + r).not.toMatch(/ellipsizeMode="tail"/);
  });
});
