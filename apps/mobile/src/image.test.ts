import {
  IMAGE_MASTER_MAX_EDGE,
  addImageButtonState,
  draftImageActions,
  imagePickFailureMessage,
  preferImagePickFailure,
  moveDraftImage,
  planCenterCrop,
  removeDraftImage,
  removedImagePaths,
  sameImageList,
  shareEmptyBodyLabel,
  takeIncomingImages,
} from './image';

describe('16:9 居中裁切', () => {
  it('3000×2000 裁掉上下多余，最长边收到 1920 且不放大', () => {
    const plan = planCenterCrop(3000, 2000);
    expect(plan.width).toBe(3000);
    expect(plan.height).toBe(Math.round(3000 * 9 / 16));
    expect(plan.originX).toBe(0);
    expect(plan.originY).toBe(Math.floor((2000 - plan.height) / 2));
    expect(plan.outputWidth).toBe(1920);
    expect(plan.outputHeight).toBe(1080);
    expect(Math.max(plan.outputWidth, plan.outputHeight)).toBeLessThanOrEqual(IMAGE_MASTER_MAX_EDGE);
  });

  it('800×1200 保持 16:9，最长边 800，不放大', () => {
    const plan = planCenterCrop(800, 1200);
    expect(plan.width).toBe(800);
    expect(plan.height).toBe(450);
    expect(plan.originX).toBe(0);
    expect(plan.originY).toBe(375);
    expect(plan.outputWidth).toBe(800);
    expect(plan.outputHeight).toBe(450);
  });

  it('已经是 1920×1080 时原样落盘', () => {
    expect(planCenterCrop(1920, 1080)).toEqual({
      originX: 0,
      originY: 0,
      width: 1920,
      height: 1080,
      outputWidth: 1920,
      outputHeight: 1080,
    });
  });

  it('过宽的图裁左右', () => {
    const plan = planCenterCrop(3200, 1000);
    expect(plan.height).toBe(1000);
    expect(plan.width).toBe(Math.round(1000 * 16 / 9));
    expect(plan.originY).toBe(0);
    expect(plan.originX).toBe(Math.floor((3200 - plan.width) / 2));
    expect(plan.outputWidth).toBe(plan.width);
    expect(plan.outputHeight).toBe(plan.height);
    expect(Math.max(plan.outputWidth, plan.outputHeight)).toBeLessThanOrEqual(IMAGE_MASTER_MAX_EDGE);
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
  it('上移和下移交换顺序，顶和底再移没有效果', () => {
    expect(moveDraftImage(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveDraftImage(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveDraftImage(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveDraftImage(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('删除立刻拿掉这一张，不改其他顺序', () => {
    expect(removeDraftImage(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
    expect(removeDraftImage(['a'], 0)).toEqual([]);
  });

  it('只有一张时不给出上移下移，第一张没有上移，最后一张没有下移', () => {
    expect(draftImageActions(0, 1)).toEqual({ up: false, down: false });
    expect(draftImageActions(0, 3)).toEqual({ up: false, down: true });
    expect(draftImageActions(1, 3)).toEqual({ up: true, down: true });
    expect(draftImageActions(2, 3)).toEqual({ up: true, down: false });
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
