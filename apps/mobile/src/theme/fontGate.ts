export const FONT_LOAD_TIMEOUT_MS = 4000;
export const SERIF_FAMILY = 'GySerif';

/** 加载成功用思源宋体。出错或超时后改用系统字体，避免一直空白。 */
export function fontGateReady(loaded: boolean, error: unknown, timedOut: boolean): boolean {
  if (error) return true;
  if (loaded) return true;
  return timedOut;
}

export function resolveSerifFamily(loaded: boolean, error: unknown): string | undefined {
  if (loaded && !error) return SERIF_FAMILY;
  return undefined;
}
