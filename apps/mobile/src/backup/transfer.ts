import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import * as Legacy from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export type TransferResult = { ok: true } | { ok: false; cancelled: true } | { ok: false; cancelled: false; message: string };

function fail(message: string): TransferResult {
  return { ok: false, cancelled: false, message };
}

async function shareFile(filename: string, json: string): Promise<TransferResult> {
  const base = Legacy.cacheDirectory;
  if (!base) return fail('无法写入这个位置');
  const uri = `${base}${filename}`;
  await Legacy.writeAsStringAsync(uri, json);
  const available = await Sharing.isAvailableAsync();
  if (!available) return fail('无法写入这个位置');
  await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: filename, UTI: 'public.json' });
  return { ok: true };
}

/** 系统文件选择器保存。安卓走 SAF；其他平台用分享面板。取消不报错。 */
export async function saveBackupFile(filename: string, json: string): Promise<TransferResult> {
  try {
    if (Platform.OS === 'web') {
      const blob = new Blob([json], { type: 'application/json' });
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
      const stem = filename.replace(/\.json$/i, '');
      const uri = await Legacy.StorageAccessFramework.createFileAsync(permission.directoryUri, stem, 'application/json');
      await Legacy.writeAsStringAsync(uri, json);
      return { ok: true };
    }
    return await shareFile(filename, json);
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '无法写入这个位置';
    return fail(message);
  }
}

export async function pickBackupText(): Promise<{ ok: true; text: string } | { ok: false; cancelled: true } | { ok: false; cancelled: false; message: string }> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
      base64: false,
      multiple: false,
    });
    if (result.canceled) return { ok: false, cancelled: true };
    const asset = result.assets[0];
    if (!asset) return { ok: false, cancelled: false, message: '无法读取这个文件，请重新选择' };
    if (asset.file && typeof asset.file.text === 'function') {
      return { ok: true, text: await asset.file.text() };
    }
    if (asset.base64) {
      const binary = atob(asset.base64);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      return { ok: true, text: new TextDecoder().decode(bytes) };
    }
    try {
      const text = await new ExpoFile(asset.uri).text();
      return { ok: true, text };
    } catch {
      const text = await Legacy.readAsStringAsync(asset.uri);
      return { ok: true, text };
    }
  } catch {
    return { ok: false, cancelled: false, message: '无法读取这个文件，请重新选择' };
  }
}
