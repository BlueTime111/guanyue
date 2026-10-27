import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function source(path: string): string {
  return readFileSync(join(process.cwd(), path), 'utf8');
}

describe('分类操作失败的提示', () => {
  it('挪动、删除、显示开关用 2.5 秒 toast，并回到原来的页面', () => {
    const form = source('src/screens/CategoryForm.tsx');
    const move = form.slice(form.indexOf('async function confirmMove'), form.indexOf('const targets'));
    expect(move).toContain("message: '没挪成，什么都没改，请再试一次'");
    expect(move).toContain('durationMs: 2500');
    expect(move).not.toContain("setPhase('move')");
    expect(move).toContain('setPhase(null)');
    expect(form).toContain("message: '没删成，什么都没改，请再试一次'");
    const manager = source('src/screens/CategoryManager.tsx');
    expect(manager).toContain("message: '没改成，请再试一次'");
    expect(manager).toContain('durationMs: 2500');
    expect(manager).toContain('pendingHidden');
    const ui = source('src/components/ui.tsx');
    expect(ui).toContain('toast.durationMs ?? 4000');
  });
});
