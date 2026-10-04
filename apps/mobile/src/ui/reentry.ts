export type ToastShape = { tone: 'ok' | 'err'; message: string; detail?: string };

/** 同步占住入口。同一轮连点里第二次返回 false，调用方应直接返回、不再提示。 */
export function tryEnter(gate: { current: boolean }): boolean {
  if (gate.current) return false;
  gate.current = true;
  return true;
}

export function leave(gate: { current: boolean }): void {
  gate.current = false;
}

/** 同一条错误提示还在时，不再弹第二条。成功提示不合并。 */
export function isDuplicateErrorToast(visible: ToastShape | null, next: ToastShape): boolean {
  if (next.tone !== 'err' || !visible || visible.tone !== 'err') return false;
  return visible.message === next.message && (visible.detail ?? '') === (next.detail ?? '');
}
