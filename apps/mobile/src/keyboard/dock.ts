import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardEvent } from 'react-native';

/** 设计稿上的主按钮最小高度。下拉天花板不用这个数，2× 时按钮更高，上沿以实测为准。 */
export const DOCK_BUTTON_HEIGHT = 52;
/** 键盘弹起时，写一句话和光标行都要落在顶栏下至少这么多。 */
export const HEADER_CLEARANCE = 8;
/** 键盘弹起时，按钮底边停在键盘上沿再往上这么多。 */
export const DOCK_ABOVE_KEYBOARD = 12;
/** 键盘收起时，按钮底边是安全区再往上这么多。 */
export const DOCK_REST_GAP = 16;

/**
 * 按钮自己的底内边距。根上的 KeyboardAvoidingView `behavior="padding"` 已经按键盘重叠把整页垫上去，
 * 这里键盘弹起时只再留 12，收起时回到安全区 + 16。不要把键盘高度再加进这个值，否则会抬两次。
 */
export function dockedButtonGap(keyboardHeight: number, insetBottom: number): number {
  return keyboardHeight > 0 ? DOCK_ABOVE_KEYBOARD : insetBottom + DOCK_REST_GAP;
}

/** 按钮底边到窗口底边的距离。等于键盘避让垫起的高度，再加上按钮自己的底内边距。 */
export function dockedButtonOffset(keyboardHeight: number, insetBottom: number): number {
  return keyboardHeight > 0 ? keyboardHeight + dockedButtonGap(keyboardHeight, insetBottom) : dockedButtonGap(keyboardHeight, insetBottom);
}

/** 表单在滚动区里，按钮在滚动区下面。键盘高度由避让视图承担，内容底部只留一点空隙。 */
export function formScrollPadding(): number {
  return 16;
}

/** 纸页里的光标，换成滚动内容里的 y。框内已经滚过的行要减掉。 */
export function caretTopInPage(paperTop: number, cursorLine: number, rows: number, linePitch: number, noteScrollLine: number): number {
  const pitch = linePitch > 0 && Number.isFinite(linePitch) ? linePitch : 0;
  const maxLine = Math.max(0, rows - 1);
  const scrolled = Number.isFinite(noteScrollLine) ? noteScrollLine : 0;
  const line = Math.min(maxLine, Math.max(0, cursorLine - scrolled));
  return paperTop + line * pitch;
}

type ScrollBand = readonly [number, number];

function finiteNumber(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** 两条都满足时取交集。空了就说明这条约束放不下，交给调用方按优先级丢掉。 */
function intersectBand(current: ScrollBand | null, extra: ScrollBand): ScrollBand | null {
  if (!current) return null;
  const lo = Math.max(current[0], extra[0]);
  const hi = Math.min(current[1], extra[1]);
  return lo <= hi ? [lo, hi] : null;
}

/** 已经落在区间里就不动。否则只滚到区间边上。滚动值不为负。 */
function nearestScroll(current: number, band: ScrollBand): number {
  const lo = Math.max(0, Math.min(band[0], band[1]));
  const hi = Math.max(lo, Math.max(band[0], band[1]));
  if (current <= lo) return lo;
  if (current >= hi) return hi;
  return current;
}

/**
 * 光标行离可视区顶边和底边都至少 8。行高过了可视区就做不到，返回 null。
 * 底边是滚动区自己的底边，不是键盘上沿，也不是保存栏里的某一条线。
 */
function caretBand(cursorTop: number, lineHeight: number, viewport: number): ScrollBand | null {
  const line = lineHeight > 0 && Number.isFinite(lineHeight) ? lineHeight : 0;
  const top = Number.isFinite(cursorTop) ? cursorTop : 0;
  const min = top + line - viewport + HEADER_CLEARANCE;
  const max = top - HEADER_CLEARANCE;
  return min <= max ? [min, max] : null;
}

/** 图片行整段都在可视区里，含前移/后移。比可视区还高就放不下。 */
function imageBand(imageTop: number, imageBottom: number, viewport: number): ScrollBand | null {
  if (!(imageBottom >= imageTop)) return null;
  const min = imageBottom - viewport;
  const max = imageTop;
  return min <= max ? [min, max] : null;
}

/** 「写一句话」上方 8dp 这个点要落在可视区里。做不到时由调用方丢掉，不当成硬上限。 */
function labelBand(labelTop: number, viewport: number): ScrollBand {
  const anchor = labelTop - HEADER_CLEARANCE;
  return [anchor - viewport, anchor];
}

/**
 * 滚动目标。优先级：光标行 > 图片行 > 写一句话离顶栏 8dp。
 * 放得下时三条一起满足；放不下就从后往前丢。已经满足就返回 current，只滚最小距离。
 */
export function revealContentScroll(input: {
  current?: number;
  cursorTop: number;
  lineHeight?: number;
  viewport: number;
  imageTop?: number;
  imageBottom?: number;
  labelTop?: number;
}): number {
  const current = finiteNumber(input.current) != null ? Math.max(0, input.current as number) : 0;
  const viewport = input.viewport;
  if (!(viewport > 0) || !Number.isFinite(viewport)) return current;
  const cursorTop = finiteNumber(input.cursorTop) ?? 0;
  const caret = caretBand(cursorTop, input.lineHeight ?? 0, viewport);
  if (!caret) return Math.max(0, cursorTop - HEADER_CLEARANCE);
  let chosen: ScrollBand | null = caret;
  const imageBottom = finiteNumber(input.imageBottom);
  if (imageBottom != null) {
    const imageTop = finiteNumber(input.imageTop) ?? imageBottom;
    const image = imageBand(imageTop, imageBottom, viewport);
    const withImage = image ? intersectBand(chosen, image) : null;
    if (withImage) chosen = withImage;
  }
  const labelTop = finiteNumber(input.labelTop);
  if (labelTop != null) {
    const withLabel = intersectBand(chosen, labelBand(labelTop, viewport));
    if (withLabel) chosen = withLabel;
  }
  return nearestScroll(current, chosen as ScrollBand);
}

/**
 * 光标移动时滚到能看见这一行的位置。
 * 放得下时连图片行和「写一句话」上方 8dp 一起保住；光标回到前两行时，这条会把标签拉回顶栏下。
 */
export function caretRevealScroll(input: {
  current: number;
  cursorTop: number;
  lineHeight: number;
  viewport: number;
  labelTop?: number;
  imageTop?: number;
  imageBottom?: number;
}): number {
  return revealContentScroll(input);
}

/** 键盘弹起或图片行变高时，用同一套优先级算滚动位置。current 缺省从页顶算。 */
export function keyboardRevealOffset(input: {
  cursorY: number;
  imageBottom: number;
  viewport: number;
  labelTop?: number;
  imageTop?: number;
  lineHeight?: number;
  current?: number;
}): number {
  return revealContentScroll({
    current: input.current,
    cursorTop: input.cursorY,
    lineHeight: input.lineHeight,
    viewport: input.viewport,
    imageTop: input.imageTop,
    imageBottom: input.imageBottom,
    labelTop: input.labelTop,
  });
}

/**
 * 下拉不能越过的那条横线（y 越小越靠屏幕顶部）。
 * keyboardScreenY 是 Keyboard 事件的 endCoordinates.screenY，buttonTop 是按钮 measureInWindow 的 y。
 * 两者和锚点用同一套窗口/屏幕坐标，取更靠上的一条。不要用窗口高度减键盘高度。
 */
export function menuCeilingY(keyboardScreenY: number | null, buttonTop: number | null): number | null {
  const tops: number[] = [];
  if (keyboardScreenY != null && keyboardScreenY > 0) tops.push(keyboardScreenY);
  if (buttonTop != null && buttonTop > 0) tops.push(buttonTop);
  if (tops.length === 0) return null;
  return Math.min(...tops);
}

/**
 * 还要再滚多少，字段底边才会落到预留区之上。已经露出来就返回 0。
 * `fieldY` 是字段在滚动内容里的顶边。
 */
export function scrollToClear(fieldY: number, fieldHeight: number, viewportHeight: number, reserve: number, currentScroll = 0): number {
  if (fieldHeight <= 0 || viewportHeight <= 0) return 0;
  const room = viewportHeight - reserve;
  if (room <= 0) return fieldY <= currentScroll ? 0 : fieldY - currentScroll;
  const fieldBottom = fieldY + fieldHeight;
  const visibleBottom = currentScroll + room;
  if (fieldY >= currentScroll && fieldBottom <= visibleBottom) return 0;
  if (fieldBottom > visibleBottom) return fieldBottom - room - currentScroll;
  return fieldY - currentScroll;
}

export type KeyboardFrame = { height: number; screenY: number | null };

/** 记录页和作品页共用。screenY 是键盘上沿，和 measureInWindow 同一套坐标。 */
export function useKeyboardFrame(): KeyboardFrame {
  const [frame, setFrame] = useState<KeyboardFrame>({ height: 0, screenY: null });
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event: KeyboardEvent) => {
      const height = event.endCoordinates?.height ?? 0;
      const screenY = event.endCoordinates?.screenY;
      setFrame({
        height,
        screenY: typeof screenY === 'number' && screenY > 0 ? screenY : null,
      });
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setFrame({ height: 0, screenY: null }));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return frame;
}

/** 记录页和作品页共用：键盘弹起时给出高度，收起时回到 0。 */
export function useKeyboardHeight(): number {
  return useKeyboardFrame().height;
}
