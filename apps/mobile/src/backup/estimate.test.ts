import { readFileSync } from 'fs';
import { join } from 'path';

import { LARGE_BACKUP_BYTES, LARGE_BACKUP_MESSAGE, LARGE_BACKUP_TITLE, backupNeedsConfirm, confirmLargeBackup, estimateBackupBytes, largeBackupAlertButtons } from './estimate';

describe('备份体积确认', () => {
  it('体积是图片字节加上 json 的 UTF-8 长度', () => {
    const json = '{"works":[]}';
    const files = { 'images/a.png': new Uint8Array(100), 'images/b.jpg': new Uint8Array(25) };
    expect(estimateBackupBytes(json, files)).toBe(new TextEncoder().encode(json).byteLength + 125);
  });

  it('没超过 30MB 直接导出，超过才要确认，取消时什么都不写', async () => {
    expect(LARGE_BACKUP_BYTES).toBe(30 * 1024 * 1024);
    expect(backupNeedsConfirm(LARGE_BACKUP_BYTES)).toBe(false);
    expect(backupNeedsConfirm(LARGE_BACKUP_BYTES + 1)).toBe(true);
    const write = jest.fn();
    const skipped = jest.fn(async () => false);
    await expect(confirmLargeBackup(LARGE_BACKUP_BYTES, skipped)).resolves.toBe(true);
    expect(skipped).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    const declined = jest.fn(async () => false);
    await expect(confirmLargeBackup(LARGE_BACKUP_BYTES + 1, declined)).resolves.toBe(false);
    expect(declined).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    const accepted = jest.fn(async () => true);
    await expect(confirmLargeBackup(LARGE_BACKUP_BYTES + 8, accepted)).resolves.toBe(true);
    expect(write).not.toHaveBeenCalled();
  });

  it('系统对话框的标题、正文和按钮顺序，取消什么都不写', () => {
    expect(LARGE_BACKUP_TITLE).toBe('备份比较大');
    expect(LARGE_BACKUP_MESSAGE).toBe('部分手机可能导出失败，要继续吗？');
    const choices: boolean[] = [];
    const buttons = largeBackupAlertButtons((accepted) => choices.push(accepted));
    expect(buttons.map((button) => [button.text, button.style])).toEqual([
      ['取消', 'cancel'],
      ['继续导出', 'default'],
    ]);
    expect(buttons.some((button) => button.style === 'destructive')).toBe(false);
    buttons[0].onPress();
    buttons[1].onPress();
    expect(choices).toEqual([false, true]);

    const settings = readFileSync(join(__dirname, '../app/settings.tsx'), 'utf8');
    const start = settings.indexOf('async function exportCurrent()');
    const body = settings.slice(start, settings.indexOf('async function exportOne(', start));
    const gate = body.indexOf('confirmLargeBackup(');
    const write = body.indexOf('saveBackupBytes(');
    const ask = settings.indexOf('function askLargeExport()');
    const alertCall = settings.indexOf('Alert.alert(LARGE_BACKUP_TITLE, LARGE_BACKUP_MESSAGE, largeBackupAlertButtons(decide)', ask);
    expect(gate).toBeGreaterThan(0);
    expect(body.indexOf('if (!accepted) return;')).toBeGreaterThan(gate);
    expect(write).toBeGreaterThan(body.indexOf('if (!accepted) return;'));
    expect(alertCall).toBeGreaterThan(ask);
    expect(settings).toContain('cancelable: true, onDismiss: () => decide(false)');
    expect(settings).toContain('decide?.(false)');
    expect(settings).not.toContain('title={LARGE_BACKUP_MESSAGE}');
    expect(settings).not.toContain('confirmLabel="继续"');
  });
});
