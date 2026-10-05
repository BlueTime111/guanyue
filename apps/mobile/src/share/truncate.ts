export interface ShareBodyLayout {
  lines: string[];
  fullInApp: boolean;
}

/**
 * 按 onTextLayout 量到的行裁切。不超过 8 行原样保留。
 * 超出时第 8 行末加「…」，调用方再画一行「全文见 App」。
 */
export function layoutShareBody(measuredLines: readonly string[]): ShareBodyLayout {
  const lines = measuredLines.map((line) => line.replace(/\n$/, ''));
  if (lines.length <= 8) return { lines, fullInApp: false };
  const eighth = lines[7] ?? '';
  return { lines: [...lines.slice(0, 7), `${eighth}…`], fullInApp: true };
}
