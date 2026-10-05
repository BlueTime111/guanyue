import { IMAGE_MASTER_MAX_EDGE, planCenterCrop, removedImagePaths, sameImageList } from './image';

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
