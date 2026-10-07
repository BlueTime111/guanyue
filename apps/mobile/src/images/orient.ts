import { FlipType, type Action } from 'expo-image-manipulator';

import { planLongEdge } from '@/image';
import { sizeAfterOrientation } from '@/images/exif';

/**
 * 把像素转到和眼睛看到的一样，然后再去掉 EXIF。
 * iOS 的 manipulator 加载时已经转正，再转一次会反过来。安卓不会。
 */
export function orientationActions(orientation: number, platform: 'ios' | 'android' = 'android'): Action[] {
  if (platform === 'ios') return [];
  switch (orientation) {
    case 2:
      return [{ flip: FlipType.Horizontal }];
    case 3:
      return [{ rotate: 180 }];
    case 4:
      return [{ flip: FlipType.Vertical }];
    case 5:
      return [{ rotate: 90 }, { flip: FlipType.Horizontal }];
    case 6:
      return [{ rotate: 90 }];
    case 7:
      return [{ rotate: 270 }, { flip: FlipType.Horizontal }];
    case 8:
      return [{ rotate: 270 }];
    default:
      return [];
  }
}

/** 先按方向转正，再只限制最长边。返回值是打算写入的尺寸，真正落库以输出 JPEG 为准。 */
export function masterActions(input: {
  width: number;
  height: number;
  orientation: number;
  platform?: 'ios' | 'android';
}): { actions: Action[]; output: { width: number; height: number } } {
  const upright = sizeAfterOrientation(input.width, input.height, input.orientation);
  const output = planLongEdge(upright.width, upright.height);
  const actions = orientationActions(input.orientation, input.platform ?? 'android');
  if (output.width !== upright.width || output.height !== upright.height) {
    actions.push({ resize: { width: output.width, height: output.height } });
  }
  return { actions, output };
}
