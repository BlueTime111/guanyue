import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import { parseBackup, type BackupFile, type BackupResult } from '@guanyue/shared';

export interface BackupPackage {
  backup: BackupFile;
  files: Record<string, Uint8Array>;
}

export function packBackupZip(json: string, files: Readonly<Record<string, Uint8Array>>): Uint8Array {
  const entries: Record<string, Uint8Array> = { 'backup.json': strToU8(json) };
  for (const [path, bytes] of Object.entries(files)) entries[path] = bytes;
  return zipSync(entries, { level: 6 });
}

export function readBackupZip(bytes: Uint8Array): BackupResult {
  let unpacked: Record<string, Uint8Array>;
  try {
    unpacked = unzipSync(bytes);
  } catch {
    return { ok: false, code: 'unreadable', message: '这个文件无法读取，不是观阅的备份' };
  }
  const jsonBytes = unpacked['backup.json'];
  if (!jsonBytes) return { ok: false, code: 'unreadable', message: '这个文件无法读取，不是观阅的备份' };
  let json: string;
  try {
    json = strFromU8(jsonBytes);
  } catch {
    return { ok: false, code: 'unreadable', message: '这个文件无法读取，不是观阅的备份' };
  }
  const files = new Set(Object.keys(unpacked).filter((name) => name !== 'backup.json'));
  return parseBackup(json, files);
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

function filesFor(backup: BackupFile, unpacked: Record<string, Uint8Array>): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  for (const entry of backup.entries) {
    for (const path of entry.images) {
      const bytes = unpacked[path];
      if (bytes) files[path] = bytes;
    }
  }
  return files;
}

/** 纯 JSON（含旧 v1）或 zip。带图的松散 JSON 会因缺文件而失败。 */
export function interpretBackup(bytes: Uint8Array): ({ ok: true } & BackupPackage) | Exclude<BackupResult, { ok: true }> {
  if (looksLikeJson(bytes)) {
    const parsed = parseBackup(new TextDecoder().decode(bytes));
    if (!parsed.ok) return parsed;
    return { ok: true, backup: parsed.backup, files: {} };
  }
  const parsed = readBackupZip(bytes);
  if (!parsed.ok) return parsed;
  let unpacked: Record<string, Uint8Array>;
  try {
    unpacked = unzipSync(bytes);
  } catch {
    return { ok: false, code: 'unreadable', message: '这个文件无法读取，不是观阅的备份' };
  }
  return { ok: true, backup: parsed.backup, files: filesFor(parsed.backup, unpacked) };
}

export function backupZipFiles(bytes: Uint8Array): Record<string, Uint8Array> | null {
  try {
    const unpacked = unzipSync(bytes);
    const files: Record<string, Uint8Array> = {};
    for (const [name, data] of Object.entries(unpacked)) {
      if (name !== 'backup.json') files[name] = data;
    }
    return files;
  } catch {
    return null;
  }
}
