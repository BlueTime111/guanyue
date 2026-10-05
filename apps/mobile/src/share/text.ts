/**
 * 复制文字。第一行是作品名、类型，以及这条记录的显示时间（PRD §6）。
 * 没有显示时间就不写第三段，也不留「 · 」。正文用全文，不按 8 行截断，也不加页脚。
 */
export function shareClipboardText(input: { title: string; typeLabel: string; displayTime?: string; note: string }): string {
  const third = (input.displayTime ?? '').trim();
  const head = third ? `${input.title} · ${input.typeLabel} · ${third}` : `${input.title} · ${input.typeLabel}`;
  const note = input.note.replace(/\r\n/g, '\n').trim();
  if (!note) return head;
  return `${head}\n\n${note}`;
}
