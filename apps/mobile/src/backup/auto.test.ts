import type { BackupFile } from '@guanyue/shared';

import { listAutoBackups, writeAutoBackup } from './auto';
import type { BackupDirectory } from './directory';

function memoryDir(initial: Record<string, string> = {}): { files: Record<string, string>; dir: BackupDirectory } {
  const files = { ...initial };
  return {
    files,
    dir: {
      async listNames() {
        return Object.keys(files);
      },
      async read(name) {
        return files[name] ?? null;
      },
      async write(name, body) {
        files[name] = body;
      },
      async remove(name) {
        delete files[name];
      },
    },
  };
}

const backup: BackupFile = {
  app: 'guanyue',
  schemaVersion: 1,
  exportedAt: 1,
  works: [],
  entries: [],
};

describe('自动备份清理', () => {
  it('只删除合法文件名，notes.txt 留着', async () => {
    const { files, dir } = memoryDir({
      'notes.txt': 'keep me',
      'guanyue-bad.json': '{}',
      'guanyue-20261001-000000Z.json': '{}',
      'guanyue-20261002-000000Z.json': '{}',
      'guanyue-20261003-000000Z.json': '{}',
    });
    const written = await writeAutoBackup(dir, backup, new Date(Date.parse('2026-10-04T00:00:00Z')));
    expect(written).toBe('guanyue-20261004-000000Z.json');
    expect(files['notes.txt']).toBe('keep me');
    expect(files['guanyue-bad.json']).toBe('{}');
    expect(files['guanyue-20261001-000000Z.json']).toBeUndefined();
    expect(Object.keys(files).filter((name) => name.startsWith('guanyue-2026'))).toHaveLength(3);

    const rows = await listAutoBackups(dir);
    expect(rows.map((row) => row.name)).toEqual([
      'guanyue-20261004-000000Z.json',
      'guanyue-20261003-000000Z.json',
      'guanyue-20261002-000000Z.json',
    ]);
    expect(rows[0]?.readable).toBe(true);
    expect(rows[0]?.works).toBe(0);
  });
});
