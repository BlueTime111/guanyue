import { POSTMARK_LINE_TEXT } from './postmarkLine';

describe('邮戳文字', () => {
  it('每一行都单行缩小，缩到 0.8 仍放不下就裁切', () => {
    expect(POSTMARK_LINE_TEXT).toEqual({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
      minimumFontScale: 0.8,
      maxFontSizeMultiplier: 1.15,
      ellipsizeMode: 'clip',
    });
  });
});
