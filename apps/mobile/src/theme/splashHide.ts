/** 启动图收起：各条路径共用一次 hide，hide 后清掉超时。 */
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
    /** 只清计时器，不 hide。effect 再次执行时可以重新 arm。 */
    disarm() {
      if (timer != null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    hide,
    onLoad: hide,
    onError: hide,
    onContent: hide,
    onFailure: hide,
  };
}
