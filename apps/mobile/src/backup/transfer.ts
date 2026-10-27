import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import * as Legacy from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export type TransferResult = { ok: true } | { ok: false; cancelled: true } | { ok: false; cancelled: false; message: string };

function fail(message: string): TransferResult {
  return { ok: false, cancelled: false, message };
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

async function writeBytesAt(uri: string, bytes: Uint8Array): Promise<void> {
  await Legacy.writeAsStringAsync(uri, encodeBase64(bytes), { encoding: Legacy.EncodingType.Base64 });
}

async function shareBytes(filename: string, bytes: Uint8Array, mimeType: string): Promise<TransferResult> {
  const base = Legacy.cacheDirectory;
  if (!base) return fail('无法写入这个位置');
  const uri = `${base}${filename}`;
  await writeBytesAt(uri, bytes);
  const available = await Sharing.isAvailableAsync();
  if (!available) return fail('无法写入这个位置');
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: filename, UTI: mimeType === 'application/zip' ? 'public.zip-archive' : 'public.json' });
  return { ok: true };
}

/** 系统文件选择器保存。安卓走 SAF；其他平台用分享面板。取消不报错。 */
export async function saveBackupBytes(filename: string, bytes: Uint8Array, mimeType = 'application/zip'): Promise<TransferResult> {
  try {
    if (Platform.OS === 'web') {
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const blob = new Blob([buffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      return { ok: true };
    }
    if (Platform.OS === 'android') {
      const permission = await Legacy.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!permission.granted) return { ok: false, cancelled: true };
      const stem = filename.replace(/\.(json|zip)$/i, '');
      const uri = await Legacy.StorageAccessFramework.createFileAsync(permission.directoryUri, stem, mimeType);
      await writeBytesAt(uri, bytes);
      return { ok: true };
    }
    return await shareBytes(filename, bytes, mimeType);
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '无法写入这个位置';
    return fail(message);
  }
}

export async function saveBackupFile(filename: string, json: string): Promise<TransferResult> {
  return saveBackupBytes(filename, new TextEncoder().encode(json), filename.toLowerCase().endsWith('.zip') ? 'application/zip' : 'application/json');
}

export type PickedBytes =
  | { ok: true; name: string; bytes: Uint8Array }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

export const BACKUP_IMPORT_TYPES = ['application/zip', 'application/json', 'text/plain', '*/*'] as const;

export async function pickBackupBytes(): Promise<PickedBytes> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: [...BACKUP_IMPORT_TYPES],
      copyToCacheDirectory: true,
      base64: false,
      multiple: false,
    });
    if (result.canceled) return { ok: false, cancelled: true };
    const asset = result.assets[0];
    if (!asset) return { ok: false, cancelled: false, message: '无法读取这个文件，请重新选择' };
    if (asset.file && typeof asset.file.arrayBuffer === 'function') {
      const buffer = await asset.file.arrayBuffer();
      return { ok: true, name: asset.name, bytes: new Uint8Array(buffer) };
    }
    try {
      return { ok: true, name: asset.name, bytes: await new ExpoFile(asset.uri).bytes() };
    } catch {
      const base64 = await Legacy.readAsStringAsync(asset.uri, { encoding: Legacy.EncodingType.Base64 });
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      return { ok: true, name: asset.name, bytes };
    }
  } catch {
    return { ok: false, cancelled: false, message: '无法读取这个文件，请重新选择' };
  }
}

export async function pickBackupText(): Promise<{ ok: true; text: string } | { ok: false; cancelled: true } | { ok: false; cancelled: false; message: string }> {
  const picked = await pickBackupBytes();
  if (!picked.ok) return picked;
  return { ok: true, text: new TextDecoder().decode(picked.bytes) };
}
