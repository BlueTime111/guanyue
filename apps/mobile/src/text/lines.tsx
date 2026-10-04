import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Platform, Text, type StyleProp, type TextStyle } from 'react-native';

export interface LaidOutLine {
  width: number;
}

/** 网页没有 onTextLayout，按文字实际排出来的行盒测量。 */
export function domLineWidths(node: unknown): number[] | null {
  if (Platform.OS !== 'web' || node == null || typeof node !== 'object') return null;
  const el = node as HTMLElement;
  if (typeof document === 'undefined' || typeof el.getClientRects !== 'function') return null;
  const range = document.createRange();
  const widths: number[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let current: { top: number; left: number; right: number } | null = null;
  const flush = () => {
    if (!current) return;
    widths.push(Math.max(0, current.right - current.left));
    current = null;
  };
  let textNode = walker.nextNode();
  while (textNode) {
    const value = textNode.textContent ?? '';
    for (let index = 0; index < value.length; ) {
      const step = (value.codePointAt(index) ?? 0) > 0xffff ? 2 : 1;
      const end = Math.min(value.length, index + step);
      range.setStart(textNode, index);
      range.setEnd(textNode, end);
      const rect = range.getBoundingClientRect();
      index = end;
      if (rect.width === 0 && rect.height === 0) continue;
      if (!current || Math.abs(rect.top - current.top) > 0.5) {
        flush();
        current = { top: rect.top, left: rect.left, right: rect.right };
      } else {
        current.left = Math.min(current.left, rect.left);
        current.right = Math.max(current.right, rect.right);
      }
    }
    textNode = walker.nextNode();
  }
  flush();
  return widths;
}

/** 与可见正文同宽同字号的隐藏文本，用来数实际行数和末行宽度。 */
export function MeasureText({
  text,
  width,
  style,
  onLines,
}: {
  text: string;
  width?: number;
  style?: StyleProp<TextStyle>;
  onLines: (lines: LaidOutLine[]) => void;
}): ReactNode {
  const ref = useRef<Text>(null);
  const onLinesRef = useRef(onLines);
  onLinesRef.current = onLines;

  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancel = false;
    const measure = () => {
      if (cancel) return;
      const node = ref.current as unknown as HTMLElement | null;
      if (width == null && node?.style) node.style.whiteSpace = 'pre';
      const lines = domLineWidths(node);
      if (lines) onLinesRef.current(lines.map((lineWidth) => ({ width: Math.round(lineWidth * 100) / 100 })));
    };
    measure();
    const ready = document.fonts?.ready;
    void ready?.then(() => measure());
    return () => {
      cancel = true;
    };
  });

  return (
    <Text
      ref={ref}
      accessible={false}
      importantForAccessibility="no"
      onTextLayout={(event) => {
        if (Platform.OS === 'web') return;
        onLinesRef.current(event.nativeEvent.lines.map((line) => ({ width: line.width })));
      }}
      style={[style, { position: 'absolute', opacity: 0, left: 0, top: 0, width }]}>
      {text}
    </Text>
  );
}
