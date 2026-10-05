import {
  allocateAutoBackupFileName,
  autoBackupInstant,
  compareAutoBackupNames,
  isAutoBackupFileName,
  parseBackup,
  planAutoBackupRetention,
  type BackupFile,
} from '@guanyue/shared';

import type { BackupDirectory } from './directory';
import { packBackupZip, readBackupZip } from './zip';

export interface AutoBackupRow {
  name: string;
  at: number;
  works: number | null;
  entries: number | null;
  readable: boolean;
}

export async function writeAutoBackup(
  dir: BackupDirectory,
  backup: BackupFile,
  when: Date,
  files: Readonly<Record<string, Uint8Array>> = {},
): Promise<string> {
  const existing = await dir.listNames();
  const name = allocateAutoBackupFileName(when, existing);
  await dir.writeBytes(name, packBackupZip(JSON.stringify(backup), files));
  const plan = planAutoBackupRetention(await dir.listNames(), name);
  for (const remove of plan.remove) {
    if (!isAutoBackupFileName(remove)) continue;
    await dir.remove(remove);
  }
  return name;
}

export async function listAutoBackups(dir: BackupDirectory): Promise<AutoBackupRow[]> {
  const names = (await dir.listNames()).filter(isAutoBackupFileName).sort(compareAutoBackupNames);
  const newest = names.slice(-3).reverse();
  const rows: AutoBackupRow[] = [];
  for (const name of newest) {
    const at = autoBackupInstant(name);
    if (at == null) continue;
    const parsed = name.endsWith('.zip')
      ? await (async () => {
          const bytes = await dir.readBytes(name);
          return bytes ? readBackupZip(bytes) : null;
        })()
      : await (async () => {
          const raw = await dir.read(name);
          return raw == null ? null : parseBackup(raw);
        })();
    rows.push({
      name,
      at,
      works: parsed?.ok ? parsed.backup.works.length : null,
      entries: parsed?.ok ? parsed.backup.entries.length : null,
      readable: Boolean(parsed?.ok),
    });
  }
  return rows;
}
