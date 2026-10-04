import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardEvent } from 'react-native';

/** 页面主按钮的最小高度。滚动预留和下拉天花板都按这个算。 */
export const DOCK_BUTTON_HEIGHT = 52;
/** 键盘弹起时，按钮底边停在键盘上沿再往上这么多。 */
export const DOCK_ABOVE_KEYBOARD = 12;
/** 键盘收起时，按钮底边是安全区再往上这么多。 */
export const DOCK_REST_GAP = 16;

/**
 * 主按钮的 `bottom`。
 * 键盘高度只加这一次：不要再套 KeyboardAvoidingView 的 padding，否则 iOS 会抬两次。
 * 安卓 `softwareKeyboardLayoutMode: "resize"` 在全屏绘制时不会把这棵树缩短，所以这里用键盘高度把按钮抬上去。
 */
export function dockedButtonOffset(keyboardHeight: number, insetBottom: number): number {
  return keyboardHeight > 0 ? keyboardHeight + DOCK_ABOVE_KEYBOARD : insetBottom + DOCK_REST_GAP;
}

/** 表单滚动区底部要留出按钮本身，再加上按钮的底边距（里面已经含键盘）。 */
export function formScrollPadding(keyboardHeight: number, insetBottom: number, buttonHeight = DOCK_BUTTON_HEIGHT): number {
  return buttonHeight + dockedButtonOffset(keyboardHeight, insetBottom);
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
