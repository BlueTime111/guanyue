import { shareClipboardText, sharePreviewAccessibilityLabel } from './text';

describe('复制文字', () => {
  it('第一行第三段是记录的显示时间，后面是全文，没有页脚', () => {
    const body = Array.from({ length: 9 }, (_, index) => `第${index + 1}行`).join('\n');
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      displayTime: '10月15日 21:08',
      note: body,
    })).toBe(`葬送的芙莉莲 · 漫画 · 10月15日 21:08

第1行
第2行
第3行
第4行
第5行
第6行
第7行
第8行
第9行`);
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      displayTime: '10月15日 21:08',
      note: body,
    })).not.toContain('—— 来自观阅');
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      displayTime: '10月15日 21:08',
      note: body,
    })).not.toContain('来自观阅');
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      displayTime: '10月15日 21:08',
      note: body,
    })).not.toContain('全文见 App');
  });

  it('没有第三项时不留多余的间隔号', () => {
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      displayTime: '   ',
      note: '有些故事。',
    })).toBe(`葬送的芙莉莲 · 漫画

有些故事。`);
  });

  it('没有正文时只复制第一行', () => {
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      displayTime: '10月15日 21:08',
      note: '  \n',
    })).toBe('葬送的芙莉莲 · 漫画 · 10月15日 21:08');
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      displayTime: '2025年10月15日 21:08',
      note: '',
    })).toBe('葬送的芙莉莲 · 漫画 · 2025年10月15日 21:08');
  });
});

describe('分享预览读屏', () => {
  const base = { title: '葬送的芙莉莲', typeLabel: '漫画', displayTime: '10月15日 21:08' };

  it('读长图里画出的正文，截断时末尾是全文见 App', () => {
    expect(sharePreviewAccessibilityLabel({
      ...base,
      lines: ['有些故事，要走很远以后才读得懂。'],
      fullInApp: false,
      imageCount: 0,
      emptyBody: null,
    })).toBe('分享图预览：葬送的芙莉莲，漫画，10月15日 21:08，有些故事，要走很远以后才读得懂。');
    expect(sharePreviewAccessibilityLabel({
      ...base,
      lines: ['第一行', '第八行…'],
      fullInApp: true,
      imageCount: 2,
      emptyBody: null,
    })).toBe('分享图预览：葬送的芙莉莲，漫画，10月15日 21:08，第一行第八行…全文见 App，2 张图片');
  });

  it('短票根读记录了一次，只有图时读张数', () => {
    expect(sharePreviewAccessibilityLabel({
      ...base,
      lines: [],
      fullInApp: false,
      imageCount: 0,
      emptyBody: '记录了一次',
    })).toBe('分享图预览：葬送的芙莉莲，漫画，10月15日 21:08，记录了一次');
    expect(sharePreviewAccessibilityLabel({
      ...base,
      lines: [],
      fullInApp: false,
      imageCount: 3,
      emptyBody: null,
    })).toBe('分享图预览：葬送的芙莉莲，漫画，10月15日 21:08，3 张图片');
  });
});
