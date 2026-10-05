/**
 * 复制文字。第一行是票根上的作品名、类型，以及票根正在显示的第三项（目前是日期，没有进度）。
 * 没有第三项就不写「 · 」。正文用全文，不按 8 行截断，也不加页脚。
 */
export function shareClipboardText(input: { title: string; typeLabel: string; progressOrDate?: string; note: string }): string {
  const third = (input.progressOrDate ?? '').trim();
  const head = third ? `${input.title} · ${input.typeLabel} · ${third}` : `${input.title} · ${input.typeLabel}`;
  const note = input.note.replace(/\r\n/g, '\n').trim();
  if (!note) return head;
  return `${head}\n\n${note}`;
}
