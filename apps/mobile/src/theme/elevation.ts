import type { ColorScheme } from './palette';

/** 票根投影下移量（px）：浅色 1，深色 2。轮廓路径按这个数往下平移，不再设 View elevation。 */
export function ticketElevation(scheme: ColorScheme): number {
  return scheme === 'dark' ? 2 : 1;
}
