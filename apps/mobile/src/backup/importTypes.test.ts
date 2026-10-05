import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('恢复文件类型', () => {
  it('可以选择 zip 和 json', () => {
    const source = readFileSync(join(process.cwd(), 'src/backup/transfer.ts'), 'utf8');
    expect(source).toContain("export const BACKUP_IMPORT_TYPES = ['application/zip', 'application/json', 'text/plain', '*/*']");
  });
});
