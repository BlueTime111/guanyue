import { STUB_CLOCK_TEXT, STUB_DATE_TEXT } from './stubClock';

describe('存根时间', () => {
  it('单行缩小，最小 0.6，不出现省略号', () => {
    expect(STUB_CLOCK_TEXT).toEqual({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
      minimumFontScale: 0.6,
      ellipsizeMode: 'clip',
    });
  });
  it('月日可以缩到 0.55，时间和已编辑仍是 0.6', () => {
    expect(STUB_DATE_TEXT).toEqual({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
      minimumFontScale: 0.55,
      ellipsizeMode: 'clip',
    });
    expect(STUB_CLOCK_TEXT.minimumFontScale).toBe(0.6);
  });
});
