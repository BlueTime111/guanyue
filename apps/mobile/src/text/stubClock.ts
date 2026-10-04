/** 存根上的时刻单行放下，放不下就缩，最小 0.85，不出现省略号。 */
export const STUB_CLOCK_TEXT = {
  numberOfLines: 1 as const,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.85,
  ellipsizeMode: 'clip' as const,
};
