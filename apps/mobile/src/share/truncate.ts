import { splitGraphemes } from '@guanyue/shared';

export interface ShareBodyLayout {
  lines: string[];
  fullInApp: boolean;
}

function eighthLine(line: string, fits: boolean): string {
  if (line.trim().length === 0) return '…';
  if (fits) return `${line}…`;
  const graphemes = splitGraphemes(line);
  if (graphemes.length === 0) return '…';
  return `${graphemes.slice(0, -1).join('')}…`;
}

/**
 * 按 onTextLayout 量到的行裁切。不超过 8 行原样保留。
 * 超出时在第 8 行末尾加「…」。这一行放不下，就换成这一行最后一个字素。
 * 第 8 行是空的，这一行只显示「…」，不把前面的字拉下来。
 * `fits` 默认 true，和「第 8 行末尾还能再放下省略号」一致。
 */
export function layoutShareBody(measuredLines: readonly string[], fits = true): ShareBodyLayout {
  const lines = measuredLines.map((line) => line.replace(/\n$/, ''));
  if (lines.length <= 8) return { lines, fullInApp: false };
  return { lines: [...lines.slice(0, 7), eighthLine(lines[7] ?? '', fits)], fullInApp: true };
}
