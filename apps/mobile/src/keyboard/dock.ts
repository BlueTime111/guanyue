import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardEvent } from 'react-native';

/** 页面主按钮的最小高度。滚动预留和下拉天花板都按这个算。 */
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
 * 下拉不能越过的那条横线（y 越小越靠屏幕顶部）。
 * 键盘上沿和按钮上沿取更高的一条：按钮停在键盘上方时，更高的是按钮上沿。
 */
export function menuCeilingY(windowHeight: number, keyboardHeight: number, insetBottom: number, buttonHeight = DOCK_BUTTON_HEIGHT): number {
  const keyboardTop = windowHeight - Math.max(0, keyboardHeight);
  const buttonTop = windowHeight - dockedButtonOffset(keyboardHeight, insetBottom) - buttonHeight;
  return Math.min(keyboardTop, buttonTop);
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

/** 记录页和作品页共用：键盘弹起时给出高度，收起时回到 0。 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event: KeyboardEvent) => {
      setHeight(event.endCoordinates?.height ?? 0);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}
