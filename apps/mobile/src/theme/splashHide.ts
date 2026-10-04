/** 启动图收起：onLoad、onError、超时三条路都只 hide 一次，hide 后清掉超时。 */
export const SPLASH_HIDE_TIMEOUT_MS = 1500;

export function createSplashHideController(hideAsync: () => void) {
  let hidden = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const hide = () => {
    if (hidden) return;
    hidden = true;
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
    hideAsync();
  };

  return {
    armTimeout(ms = SPLASH_HIDE_TIMEOUT_MS) {
      if (hidden || timer != null) return;
      timer = setTimeout(hide, ms);
    },
    onLoad: hide,
    onError: hide,
  };
}
