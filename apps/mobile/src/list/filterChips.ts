/**
 * 筛选放不下时横向滚动。选中项整段留在可视区，右边尽量切在下一项的一半。
 * padding 是内容两侧的留白，chip 坐标从 padding 起算。
 */
export function filterChipScrollX(
  widths: readonly number[],
  gap: number,
  viewport: number,
  selected: number,
  padding = 0,
): number {
  if (widths.length === 0 || viewport <= 0) return 0;
  const starts: number[] = [];
  let cursor = padding;
  widths.forEach((width, index) => {
    starts.push(cursor);
    cursor += width;
    if (index !== widths.length - 1) cursor += gap;
  });
  const content = cursor + padding;
  const maxScroll = Math.max(0, content - viewport);
  if (maxScroll === 0) return 0;
  const index = Math.min(Math.max(selected, 0), widths.length - 1);
  const selStart = starts[index]!;
  const selEnd = selStart + widths[index]!;
  const low = Math.max(0, selEnd - viewport);
  const high = Math.min(maxScroll, selStart);
  const next = index + 1;
  const preferred = next < widths.length
    ? starts[next]! + widths[next]! / 2 - viewport
    : maxScroll;
  if (low <= high) return Math.min(Math.max(preferred, low), high);
  return Math.min(Math.max(selStart, 0), maxScroll);
}

export function filterChipsOverflow(
  widths: readonly number[],
  gap: number,
  viewport: number,
  padding = 0,
): boolean {
  if (widths.length === 0 || viewport <= 0) return false;
  const content = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1) + padding * 2;
  return content > viewport;
}
