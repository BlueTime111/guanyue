/** 缺口朝卡片内侧的半圆弧。上边顺时针往下，下边逆时针往上。不包含直径上的直线。 */
export function innerNotchArc(cx: number, cy: number, radius: number, edge: 'top' | 'bottom'): string {
  const left = cx - radius;
  const right = cx + radius;
  const sweep = edge === 'top' ? 0 : 1;
  return `M ${left} ${cy} A ${radius} ${radius} 0 0 ${sweep} ${right} ${cy}`;
}

/** 用页面底色填满半圆，盖住卡片描边在缺口直径上的那一段。 */
export function innerNotchFill(cx: number, cy: number, radius: number, edge: 'top' | 'bottom'): string {
  return `${innerNotchArc(cx, cy, radius, edge)} Z`;
}

/** 分享长图左右缺口：实心 card-line 半圆，直径贴在画布边上，不另描一条线。 */
export function shareEdgeNotch(edge: 'left' | 'right', cy: number, radius: number, width: number): string {
  if (edge === 'left') return `M 0 ${cy - radius} A ${radius} ${radius} 0 0 1 0 ${cy + radius} Z`;
  return `M ${width} ${cy - radius} A ${radius} ${radius} 0 0 0 ${width} ${cy + radius} Z`;
}

/**
 * 描边路径有没有在 y 上横穿 (x0, x1)。弧不算。
 * 用来确认缺口直径没有被再描成一条直线。
 */
export function straightSegmentCrosses(d: string, y: number, x0: number, x1: number): boolean {
  const tokens = d.match(/[MLHVZA]|-?\d*\.?\d+/gi) ?? [];
  let index = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  const spans: { x1: number; x2: number }[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    if (y1 !== y2 || y1 !== y) return;
    spans.push({ x1: Math.min(x1, x2), x2: Math.max(x1, x2) });
  };
  while (index < tokens.length) {
    const command = tokens[index];
    if (!command || !/^[MLHVZA]$/i.test(command)) break;
    const op = command.toUpperCase();
    index += 1;
    if (op === 'Z') {
      line(cx, cy, sx, sy);
      cx = sx;
      cy = sy;
      continue;
    }
    if (op === 'M' || op === 'L') {
      const x = Number(tokens[index]);
      const nextY = Number(tokens[index + 1]);
      index += 2;
      if (op === 'L') line(cx, cy, x, nextY);
      else {
        sx = x;
        sy = nextY;
      }
      cx = x;
      cy = nextY;
      continue;
    }
    if (op === 'H') {
      const x = Number(tokens[index]);
      index += 1;
      line(cx, cy, x, cy);
      cx = x;
      continue;
    }
    if (op === 'V') {
      cy = Number(tokens[index]);
      index += 1;
      continue;
    }
    if (op === 'A') {
      const x = Number(tokens[index + 5]);
      const nextY = Number(tokens[index + 6]);
      index += 7;
      cx = x;
      cy = nextY;
    }
  }
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  return spans.some((span) => span.x1 < hi && span.x2 > lo && span.x2 - span.x1 > 0);
}
