import {
  editImageBlockHeight,
  IMAGE_MASTER_MAX_EDGE,
  addImageButtonState,
  clampAspect,
  draftImageActions,
  entryImageAspect,
  frameCornerRadius,
  imageLetterboxed,
  shareImageDrawWidth,
  imagePickFailureMessage,
  planLongEdge,
  preferImagePickFailure,
  moveDraftImage,
  removeDraftImage,
  recordFormContentHeight,
  removedImagePaths,
  sameImageList,
  shareEmptyBodyLabel,
  shareSlotHeight,
  takeIncomingImages,
} from './image';

describe('显示比例', () => {
  it('IMG-A01 横图不设下限，超长竖图图框收到 0.4，存盘仍是原比例', () => {
    expect(clampAspect(3000, 1000)).toBe(3);
    expect(clampAspect(1000, 3000)).toBe(0.4);
    expect(clampAspect(1000, 1000)).toBe(1);
    expect(clampAspect(1080, 2400)).toBeCloseTo(0.45);
    const wide = planLongEdge(3000, 1000);
    const tall = planLongEdge(1000, 3000);
    expect(wide).toEqual({ width: 1920, height: 640 });
    expect(tall).toEqual({ width: 640, height: 1920 });
    expect(wide.width / wide.height).toBeCloseTo(3, 5);
    expect(tall.height / tall.width).toBeCloseTo(3, 5);
    expect(Math.max(wide.width, wide.height)).toBeLessThanOrEqual(IMAGE_MASTER_MAX_EDGE);
    expect(planLongEdge(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('IMG-A11 IMG-A12 IMG-A13 分享槽：9:20 为 2080，1:3 限高 2340，边界和 20:1 不溢出', () => {
    expect(shareSlotHeight(1080, 2400)).toBe(2080);
    expect(imageLetterboxed(1080, 2400)).toBe(false);
    expect(shareImageDrawWidth(1080, 2400)).toBe(936);
    expect(shareSlotHeight(640, 1920)).toBe(2340);
    expect(shareImageDrawWidth(640, 1920)).toBe(780);
    expect(imageLetterboxed(640, 1920)).toBe(true);
    expect(shareSlotHeight(800, 2000)).toBe(2340);
    expect(imageLetterboxed(800, 2000)).toBe(false);
    expect(shareImageDrawWidth(800, 2000)).toBe(936);
    expect(imageLetterboxed(799, 2000)).toBe(true);
    expect(shareSlotHeight(799, 2000)).toBe(2340);
    expect(shareImageDrawWidth(799, 2000)).toBeLessThan(936);
    expect(shareSlotHeight(1920, 96)).toBe(47);
    expect(frameCornerRadius(32, 47)).toBeCloseTo(23.5);
    expect(shareSlotHeight(16, 9)).toBe(527);
    expect(imageLetterboxed(undefined, undefined)).toBe(false);
  });

  it('宽高缺一边或有一边不是正数时，整张按 16:9，不拿有值的那边去配 16 或 9', () => {
    expect(entryImageAspect(1920, null)).toBeCloseTo(16 / 9);
    expect(entryImageAspect(null, 1080)).toBeCloseTo(16 / 9);
    expect(entryImageAspect(0, 1080)).toBeCloseTo(16 / 9);
    expect(entryImageAspect(1920, 1080)).toBeCloseTo(1920 / 1080);
    expect(shareSlotHeight(1920, null)).toBe(527);
    expect(shareSlotHeight(null, 1080)).toBe(527);
    expect(shareSlotHeight(0, 1080)).toBe(527);
    expect(shareSlotHeight(1920, 1080)).toBe(527);
  });

  it('宽高是 NaN 或 Infinity 时，整张按 16:9', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(clampAspect(value, 1080)).toBeCloseTo(16 / 9);
      expect(clampAspect(1920, value)).toBeCloseTo(16 / 9);
      expect(clampAspect(value, value)).toBeCloseTo(16 / 9);
      expect(entryImageAspect(value, 1080)).toBeCloseTo(16 / 9);
      expect(entryImageAspect(1920, value)).toBeCloseTo(16 / 9);
      expect(entryImageAspect(value, value)).toBeCloseTo(16 / 9);
    }
  });
});

describe('编辑页高度', () => {
  it('IMG-A08 字号 1.0 时三张图的表单不超过一屏半', () => {
    for (const screen of [
      { width: 360, height: 640 },
      { width: 360, height: 800 },
      { width: 412, height: 915 },
    ]) {
      const height = recordFormContentHeight(screen.width, 3);
      expect(height).toBeLessThanOrEqual(screen.height * 1.5);
      const imageWidth = screen.width - 16 * 2 - 18 * 2 - 2;
      const cell = Math.floor((imageWidth - 16) / 3);
      expect(editImageBlockHeight(imageWidth, 3)).toBe(cell + 48);
      expect(editImageBlockHeight(imageWidth, 3)).toBeLessThan(imageWidth);
      expect(recordFormContentHeight(screen.width, 3) - recordFormContentHeight(screen.width, 0)).toBe(editImageBlockHeight(imageWidth, 3));
    }
    expect(360 - 16 * 2 - 18 * 2 - 2).toBe(290);
    expect(Math.floor((290 - 16) / 3)).toBe(91);
    expect(editImageBlockHeight(290, 3)).toBe(91 + 48);
  });
});

describe('插图列表', () => {
  it('顺序不同算改过', () => {
    expect(sameImageList(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(sameImageList(['a'], ['a'])).toBe(true);
  });

  it('只删掉保存后不再引用的文件', () => {
    expect(removedImagePaths(['images/e/0.jpg', 'images/tmp/x.jpg'], ['images/e/0.jpg'])).toEqual(['images/tmp/x.jpg']);
  });
});

describe('添加图片按钮', () => {
  it('未满 3 张时可以点，读屏只说添加图片', () => {
    const state = addImageButtonState(0);
    expect(state.pressable).toBe(true);
    expect(state.greyed).toBe(false);
    expect(state.accessibilityLabel).toBe('添加图片');
    expect(state).not.toHaveProperty('disabled');
    expect(state).not.toHaveProperty('accessibilityState');
    expect(state).not.toHaveProperty('accessibilityHint');
  });

  it('满 3 张时仍可点，只变灰，读屏说暂不可用和上限', () => {
    const state = addImageButtonState(3);
    expect(state.pressable).toBe(true);
    expect(state.greyed).toBe(true);
    expect(state.accessibilityLabel).toBe('添加图片，暂不可用，每条记录最多 3 张');
    expect(state).not.toHaveProperty('disabled');
    expect(state).not.toHaveProperty('accessibilityState');
  });
});

describe('草稿里的图片', () => {
  it('IMG-17 前移和后移交换顺序，顶和底再移没有效果', () => {
    expect(moveDraftImage(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveDraftImage(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveDraftImage(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveDraftImage(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('删除立刻拿掉这一张，不改其他顺序', () => {
    expect(removeDraftImage(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
    expect(removeDraftImage(['a'], 0)).toEqual([]);
  });

  it('Q-23 / Q-26 只有一张时不给出前移后移，第一张没有前移，最后一张没有后移', () => {
    expect(draftImageActions(0, 1)).toEqual({ earlier: false, later: false });
    expect(draftImageActions(0, 3)).toEqual({ earlier: false, later: true });
    expect(draftImageActions(1, 3)).toEqual({ earlier: true, later: true });
    expect(draftImageActions(2, 3)).toEqual({ earlier: true, later: false });
  });

  it('读不到和写不进去用不同提示', () => {
    expect(imagePickFailureMessage('read')).toBe('无法读取这个文件，请重新选择');
    expect(imagePickFailureMessage('write')).toBe('图片没能保存，请再试一次');
    expect(preferImagePickFailure(null, 'read')).toBe('read');
    expect(preferImagePickFailure('read', 'read')).toBe('read');
    expect(preferImagePickFailure('read', 'write')).toBe('write');
    expect(preferImagePickFailure('write', 'read')).toBe('write');
  });
});

describe('分享短票根', () => {
  it('无文字无图才写记录了一次', () => {
    expect(shareEmptyBodyLabel('', 0)).toBe('记录了一次');
    expect(shareEmptyBodyLabel('   ', 0)).toBe('记录了一次');
    expect(shareEmptyBodyLabel('', 1)).toBeNull();
    expect(shareEmptyBodyLabel('有正文', 0)).toBeNull();
  });
});

describe('多选时只留还能放的张数', () => {
  it('按选择顺序保留前 N 张，多出来的记为超出', () => {
    expect(takeIncomingImages(1, ['a', 'b', 'c', 'd'])).toEqual({ kept: ['a', 'b'], overflow: true });
    expect(takeIncomingImages(0, ['a'])).toEqual({ kept: ['a'], overflow: false });
    expect(takeIncomingImages(3, ['a'])).toEqual({ kept: [], overflow: true });
  });
});
