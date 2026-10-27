/**
 * 预览图读屏。正文是长图里实际画出的字；被截断时末尾加「全文见 App」。
 * 无字无图读「记录了一次」。有图时再加「，N 张图片」。没有正文时图片数占正文那一格。
 */
export function sharePreviewAccessibilityLabel(input: {
  title: string;
  typeLabel: string;
  displayTime: string;
  lines: readonly string[];
  fullInApp: boolean;
  imageCount: number;
  emptyBody: string | null;
}): string {
  const shown = input.lines.join('');
  const body = shown.length > 0 ? `${shown}${input.fullInApp ? '全文见 App' : ''}` : (input.emptyBody ?? '');
  const pictures = input.imageCount > 0 ? `${input.imageCount} 张图片` : '';
  const detail = [body, pictures].filter((part) => part.length > 0).join('，');
  return `分享图预览：${input.title}，${input.typeLabel}，${input.displayTime}${detail ? `，${detail}` : ''}`;
}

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
