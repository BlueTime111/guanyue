/** 存根上的时间、日期、「已编辑」单行放下，放不下就缩，最小 0.6，不出现省略号。 */
export const STUB_CLOCK_TEXT = {
  numberOfLines: 1 as const,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.6,
  ellipsizeMode: 'clip' as const,
};

/** 62 宽的存根里，文字左右各留至少 4，不贴卡片边或打孔线。 */
export const STUB_TEXT_INSET = 4;
