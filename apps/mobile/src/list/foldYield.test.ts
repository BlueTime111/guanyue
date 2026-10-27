import { acceptsMeasuredLine, firstLineCut, foldingDisplay, headFromVisible, leadingHead, MORE_FLOAT_HEIGHT, MORE_FLOAT_WIDTH, MORE_HIT_SIZE, MORE_LINE_RESERVE, moreFloatingHitSlop, reservedDisplay } from './foldYield';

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

describe('第一行给 ⋯ 留 36', () => {
  const text = '一二三四五六七八九十甲乙丙丁戊己';

  it('点击区是 44，视觉仍是 28×26，空档是 36', () => {
    const slop = moreFloatingHitSlop();
    expect(MORE_LINE_RESERVE).toBe(36);
    expect(MORE_HIT_SIZE).toBe(44);
    expect(MORE_FLOAT_WIDTH + slop.left + slop.right).toBe(44);
    expect(MORE_FLOAT_HEIGHT + slop.top + slop.bottom).toBe(44);
    // 按钮 right −8、宽 28，左缘在栏右往里 20。左侧 slop 再伸出 8，点击区左缘在 28，仍落在 36 的空档里；右侧 slop 伸出栏外。不把 44 收进 36。
    const hitFromRight = MORE_FLOAT_WIDTH - 8 + slop.left;
    expect(hitFromRight).toBe(28);
    expect(hitFromRight).toBeLessThan(MORE_LINE_RESERVE);
  });

  it('第一行超宽时只在断点插一个换行，后面的字原样接上', () => {
    const keep = firstLineCut(text, text, 280, 300 - MORE_LINE_RESERVE);
    expect(keep).toBe(15);
    const display = reservedDisplay(text, keep);
    expect(display).toBe(`${text.slice(0, 15)}\n${text.slice(15)}`);
    expect(display.split('\n')).toHaveLength(2);
  });

  it('短行放得下就不插换行，单行标题中间不出现空档', () => {
    expect(firstLineCut('1917', '1917', 48, 264)).toBeNull();
    expect(reservedDisplay('1917', null)).toBe('1917');
    expect(firstLineCut('葬送的芙莉莲', '葬送的芙莉莲', 120, 264)).toBeNull();
  });

  it('硬换行的短行不再插一个换行', () => {
    const body = '第一行\n第二行\n第三行';
    expect(firstLineCut(body, '第一行\n', 80, 264)).toBeNull();
    expect(headFromVisible(body, body, '第一行\n', 80, 264)).toBeNull();
  });

  it('硬换行但第一行仍然超宽时，在原换行之前断开，不多出空行', () => {
    const body = `${text}\n第二行`;
    const keep = firstLineCut(body, `${text}\n`, 280, 264);
    expect(keep).toBe(15);
    const display = reservedDisplay(body, keep);
    expect(display.startsWith(`${text.slice(0, 15)}\n${text.slice(15)}\n第二行`)).toBe(true);
    expect(display.includes('\n\n')).toBe(false);
  });

  it('行尾的箭头算进宽度，正文本身不再被截断时换到下一行', () => {
    const title = '一二三四五六七八九十';
    const withArrow = `${title}\u00A0>`;
    const keep = firstLineCut(title, withArrow, 270, 264);
    expect(keep).toBe(title.length);
    expect(reservedDisplay(title, keep)).toBe(`${title}\n`);
  });

  it('已经让开之后，晚到的满宽测量不能把断点再放宽', () => {
    const display = reservedDisplay(text, 15);
    expect(acceptsMeasuredLine(display, text)).toBe(false);
    expect(headFromVisible(text, display, text, 280, 264)).toBeNull();
    expect(headFromVisible(text, display, text.slice(0, 15), 270, 264)).toBe(14);
  });

  it('不把代理对从中间切开', () => {
    const mixed = `甲${String.fromCodePoint(0x20bb7)}乙丙丁戊己庚辛壬癸`;
    const pairAt = mixed.indexOf(String.fromCodePoint(0x20bb7));
    const width = mixed.length * 20;
    // 比例落在代理对中间（高位之后），应退到整个字的前面。
    const limit = 40;
    const keep = firstLineCut(mixed, mixed, width, limit);
    expect(keep).toBe(pairAt);
    expect(reservedDisplay(mixed, keep).includes('\uFFFD')).toBe(false);
  });

  it('窄盒子折出的第一行只取前缀，整行放得下就不拆', () => {
    expect(leadingHead(text, text.slice(0, 8))).toBe(8);
    expect(leadingHead('1917', '1917')).toBeNull();
    expect(leadingHead(text, `${text}\u00A0`)).toBeNull();
    const mixed = `甲${String.fromCodePoint(0x20bb7)}乙`;
    const split = `甲${String.fromCodePoint(0x20bb7)}`.slice(0, 2);
    expect(leadingHead(mixed, split)).toBe(1);
  });

  it('中英标点混排从词中间切开也不丢字、不重字', () => {
    const mixed = 'Re:Zero，从零开始——Starting Life in Another World';
    for (const line of ['Re:Zero，从零开始——', 'Re:Zero，从零开始——Start', mixed.slice(0, 1)]) {
      const head = leadingHead(mixed, line);
      expect(head).toBe(line.length);
      const joined = mixed.slice(0, head!) + mixed.slice(head!);
      expect(joined).toBe(mixed);
      expect(joined.length).toBe(mixed.length);
    }
    expect(leadingHead(mixed, mixed)).toBeNull();
  });
});
