import { STUB_CLOCK_TEXT } from './stubClock';

describe('存根时间', () => {
  it('单行缩小，最小 0.85，不出现省略号', () => {
    expect(STUB_CLOCK_TEXT).toEqual({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
      minimumFontScale: 0.85,
      ellipsizeMode: 'clip',
    });
  });
});
