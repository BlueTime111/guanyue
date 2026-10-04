import type { ColorScheme } from './palette';

/** 票根投影：浅色 1，深色 2。 */
export function ticketElevation(scheme: ColorScheme): number {
  return scheme === 'dark' ? 2 : 1;
}
