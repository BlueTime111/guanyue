/** 复制文字：作品名 · 类型、时间、正文。不含图片。 */
export function shareClipboardText(input: { title: string; typeLabel: string; when: string; note: string }): string {
  const lines = [`${input.title} · ${input.typeLabel}`, input.when, ''];
  const note = input.note.replace(/\r\n/g, '\n').trim();
  if (note) lines.push(note, '');
  lines.push('—— 来自观阅');
  return lines.join('\n');
}
