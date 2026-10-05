import { shareClipboardText } from './text';

describe('复制文字', () => {
  it('带作品名、类型、时间和正文，末尾是来自观阅，不含图片', () => {
    expect(shareClipboardText({
      title: '葬送的芙莉莲',
      typeLabel: '漫画',
      when: '10月15日 21:08',
      note: '有些故事，要走很远以后才读得懂。',
    })).toBe(`葬送的芙莉莲 · 漫画
10月15日 21:08

有些故事，要走很远以后才读得懂。

—— 来自观阅`);
  });
});
