import { foldingDisplay } from './foldYield';

describe('正文第一行让开更多', () => {
  it('安卓硬换行的行尾已有换行，不再插入，三行不会变成四行', () => {
    const text = '第一行\n第二行\n第三行';
    const lines = [
      { text: '第一行\n', chars: 4 },
      { text: '第二行\n', chars: 4 },
      { text: '第三行', chars: 3 },
    ];
    expect(foldingDisplay(text, lines)).toBe(text);
    expect(foldingDisplay(text, lines).split('\n')).toHaveLength(3);
  });

  it('软折行没有行尾换行，才在断点插入', () => {
    const text = '一二三四五六';
    const lines = [
      { text: '一二三', chars: 3 },
      { text: '四五六', chars: 3 },
    ];
    expect(foldingDisplay(text, lines)).toBe('一二三\n四五六');
  });
});
