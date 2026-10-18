/** 超过这个体积先问一句。等于阈值直接导出。 */
export const LARGE_BACKUP_BYTES = 30 * 1024 * 1024;

export const LARGE_BACKUP_TITLE = '备份比较大';

export const LARGE_BACKUP_MESSAGE = '部分手机可能导出失败，要继续吗？';

export type LargeBackupButtonStyle = 'default' | 'cancel' | 'destructive';

export interface LargeBackupAlertButton {
  text: string;
  style: LargeBackupButtonStyle;
  onPress: () => void;
}

/** 系统 Alert 的按钮顺序：左取消，右继续导出。继续用 default，不用 destructive。 */
export function largeBackupAlertButtons(decide: (accepted: boolean) => void): [LargeBackupAlertButton, LargeBackupAlertButton] {
  return [
    { text: '取消', style: 'cancel', onPress: () => decide(false) },
    { text: '继续导出', style: 'default', onPress: () => decide(true) },
  ];
}

/** 图片字节加上 backup.json 的 UTF-8 长度。不打开 zip。 */
export function estimateBackupBytes(json: string, files: Readonly<Record<string, Uint8Array>>): number {
  let total = new TextEncoder().encode(json).byteLength;
  for (const file of Object.values(files)) total += file.byteLength;
  return total;
}

export function backupNeedsConfirm(bytes: number): boolean {
  return bytes > LARGE_BACKUP_BYTES;
}

/** 未超阈值直接通过。超过时等确认；取消返回 false，调用方不能写文件。 */
export async function confirmLargeBackup(bytes: number, confirm: () => Promise<boolean>): Promise<boolean> {
  if (!backupNeedsConfirm(bytes)) return true;
  return confirm();
}
