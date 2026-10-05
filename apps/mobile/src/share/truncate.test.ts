import { layoutShareBody } from './truncate';

describe('分享正文 8 行', () => {
  it('不到 8 行不截', () => {
    const lines = ['一', '二', '三'];
    expect(layoutShareBody(lines)).toEqual({ lines, fullInApp: false });
  });

  it('正好 8 行保留，不写全文见 App', () => {
    const lines = ['1', '2', '3', '4', '5', '6', '7', '8'];
    expect(layoutShareBody(lines)).toEqual({ lines, fullInApp: false });
  });

  it('第 9 行起截掉，第 8 行末加省略号', () => {
    const lines = ['1', '2', '3', '4', '5', '6', '7', '第八行', '九'];
    expect(layoutShareBody(lines)).toEqual({
      lines: ['1', '2', '3', '4', '5', '6', '7', '第八行…'],
      fullInApp: true,
    });
  });

  it('第 8 行放不下省略号时，换成这一行最后一个字', () => {
    const lines = ['1', '2', '3', '4', '5', '6', '7', '第八行', '九'];
    expect(layoutShareBody(lines, false)).toEqual({
      lines: ['1', '2', '3', '4', '5', '6', '7', '第八…'],
      fullInApp: true,
    });
    expect(layoutShareBody(['1', '2', '3', '4', '5', '6', '7', '行👍', '九'], false).lines[7]).toBe('行…');
  });

  it('第 8 行是空的就只显示省略号，不把前面的字拉下来', () => {
    const laid = layoutShareBody(['1', '2', '3', '4', '5', '6', '第七行', '   ', '九']);
    expect(laid.lines[6]).toBe('第七行');
    expect(laid.lines[7]).toBe('…');
    expect(laid.lines).toHaveLength(8);
  });
});
