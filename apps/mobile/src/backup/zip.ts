import { strFromU8, strToU8, unzipSync, zipSync, type UnzipFileInfo } from 'fflate';

import {
  BACKUP_ERROR_TEXT,
  backupZipSizeError,
  parseBackup,
  type BackupFailure,
  type BackupFile,
  type BackupZipEntrySize,
  type Entry,
  type ImageSize,
} from '@guanyue/shared';

import { imagePixelSize } from '@/images/pixels';
import { resolveImageSizes } from '@/backup/sizes';

export type RestoredEntry = Omit<Entry, 'imageSizes'> & {
  imageSizes?: (ImageSize | null)[];
};

export type RestoredBackup = Omit<BackupFile, 'entries'> & {
  entries: RestoredEntry[];
};

export interface BackupPackage {
  backup: RestoredBackup;
  files: Record<string, Uint8Array>;
}

export function packBackupZip(json: string, files: Readonly<Record<string, Uint8Array>>): Uint8Array {
  const entries: Record<string, Uint8Array> = { 'backup.json': strToU8(json) };
  for (const [path, bytes] of Object.entries(files)) entries[path] = bytes;
  return zipSync(entries, { level: 6 });
}

function unreadable(): BackupFailure {
  return { ok: false, code: 'unreadable', message: BACKUP_ERROR_TEXT.unreadable };
}

function badImages(): BackupFailure {
  return { ok: false, code: 'bad-images', message: BACKUP_ERROR_TEXT['bad-images'] };
}

/** 先看中央目录里的大小。超限的条目不解压。 */
function openZip(bytes: Uint8Array): { ok: true; files: Record<string, Uint8Array> } | BackupFailure {
  const seen: BackupZipEntrySize[] = [];
  let rejected: BackupFailure | null = null;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter(file: UnzipFileInfo) {
        if (rejected) return false;
        seen.push({ name: file.name, compressed: file.size, uncompressed: file.originalSize });
        rejected = backupZipSizeError(seen);
        return rejected == null;
      },
    });
  } catch {
    return unreadable();
  }
  if (rejected) return rejected;
  const actual: BackupZipEntrySize[] = Object.entries(files).map(([name, data]) => ({
    name,
    compressed: seen.find((entry) => entry.name === name)?.compressed ?? data.byteLength,
    uncompressed: data.byteLength,
  }));
  const again = backupZipSizeError(actual);
  if (again) return again;
  return { ok: true, files };
}

function filesFor(backup: { entries: readonly { images: readonly string[] }[] }, unpacked: Record<string, Uint8Array>): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  for (const entry of backup.entries) {
    for (const path of entry.images) {
      const bytes = unpacked[path];
      if (bytes) files[path] = bytes;
    }
  }
  return files;
}

function packageFromFiles(files: Record<string, Uint8Array>): ({ ok: true } & BackupPackage) | BackupFailure {
  const jsonBytes = files['backup.json'];
  if (!jsonBytes) return unreadable();
  let json: string;
  try {
    json = strFromU8(jsonBytes);
  } catch {
    return unreadable();
  }
  const names = new Set(Object.keys(files).filter((name) => name !== 'backup.json'));
  const parsed = parseBackup(json, names);
  if (!parsed.ok) return parsed;
  for (const entry of parsed.backup.entries) {
    for (const path of entry.images) {
      const data = files[path];
      if (!data || !imagePixelSize(data)) return badImages();
    }
  }
  const backup = {
    ...parsed.backup,
    entries: parsed.backup.entries.map((entry) => ({
      ...entry,
      imageSizes: resolveImageSizes(entry.images, entry.imageSizes, files),
    })),
  };
  return { ok: true, backup, files: filesFor(backup, files) };
}

export function readBackupZip(bytes: Uint8Array): { ok: true; backup: RestoredBackup } | BackupFailure {
  const opened = openZip(bytes);
  if (!opened.ok) return opened;
  const packed = packageFromFiles(opened.files);
  if (!packed.ok) return packed;
  return { ok: true, backup: packed.backup };
}

function looksLikeJson(bytes: Uint8Array): boolean {
  let index = 0;
  while (index < bytes.length) {
    const byte = bytes[index] ?? 0;
    if (byte !== 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) break;
    index += 1;
  }
  return bytes[index] === 0x7b;
}

/** 纯 JSON（含旧 v1）或 zip。包里没被记录引用的图片忽略。带图的松散 JSON 会失败。 */
export function interpretBackup(bytes: Uint8Array): ({ ok: true } & BackupPackage) | BackupFailure {
  if (looksLikeJson(bytes)) {
    const parsed = parseBackup(new TextDecoder().decode(bytes));
    if (!parsed.ok) return parsed;
    return {
      ok: true,
      backup: {
        ...parsed.backup,
        entries: parsed.backup.entries.map((entry) => ({
          ...entry,
          imageSizes: resolveImageSizes(entry.images, entry.imageSizes, {}),
        })),
      },
      files: {},
    };
  }
  const opened = openZip(bytes);
  if (!opened.ok) return opened;
  return packageFromFiles(opened.files);
}

export function backupZipFiles(bytes: Uint8Array): Record<string, Uint8Array> | null {
  const opened = openZip(bytes);
  if (!opened.ok) return null;
  const files: Record<string, Uint8Array> = {};
  for (const [name, data] of Object.entries(opened.files)) {
    if (name !== 'backup.json') files[name] = data;
  }
  return files;
}
