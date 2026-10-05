import { Platform } from 'react-native';

import type { ColorScheme } from '@/theme/palette';

export interface BootQuery {
  scheme?: ColorScheme;
  fontScale?: number;
  seed: boolean;
  error?: 'migration' | 'open';
}

/** 网页截图用的查询参数。原生 window 没有 location，不能读 search。 */
export function readBootQuery(): BootQuery {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location) {
    return { seed: false };
  }
  const params = new URLSearchParams(window.location.search);
  const schemeParam = params.get('scheme');
  const scheme = schemeParam === 'dark' || schemeParam === 'light' ? schemeParam : undefined;
  const rawScale = params.get('fontScale');
  const fontScale = rawScale ? Number(rawScale) : undefined;
  const errorParam = params.get('error');
  const error = errorParam === 'migration' || errorParam === 'open' ? errorParam : undefined;
  return {
    scheme,
    fontScale: fontScale != null && Number.isFinite(fontScale) ? fontScale : undefined,
    seed: params.get('seed') === '1',
    error,
  };
}
