const drafts = new Map<string, string>();

/** 未保存文字只活在这次进程里。进程被杀就没了，不进数据库。 */
export function readMemoryDraft(key: string): string | null {
  return drafts.get(key) ?? null;
}

export function writeMemoryDraft(key: string, value: string): void {
  drafts.set(key, value);
}

export function clearMemoryDraft(key: string): void {
  drafts.delete(key);
}

export function clearAllMemoryDrafts(): void {
  drafts.clear();
}

/** 只有和打开时不同才留下草稿。没改动就清掉，避免盖住后来恢复的内容。 */
export function rememberDraft(key: string, value: string, dirty: boolean): void {
  if (dirty) writeMemoryDraft(key, value);
  else clearMemoryDraft(key);
}
