import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardEvent } from 'react-native';

/** 设计稿上的主按钮最小高度。下拉天花板不用这个数，2× 时按钮更高，上沿以实测为准。 */
export const DOCK_BUTTON_HEIGHT = 52;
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

/**
 * 键盘弹起后，滚动区要把光标行和图片行都露出来。
 * 两行都放得下时，让图片行底对齐可视区底边；放不下就先保住光标行。
 */
export function keyboardRevealOffset(input: { cursorY: number; imageBottom: number; viewport: number }): number {
  const { cursorY, imageBottom, viewport } = input;
  if (!(viewport > 0) || !Number.isFinite(viewport)) return 0;
  if (imageBottom - cursorY <= viewport) return Math.max(0, imageBottom - viewport);
  return Math.max(0, cursorY - 8);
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
