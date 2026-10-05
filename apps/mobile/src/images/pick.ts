import { manipulateAsync, SaveFormat, type Action } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'react-native';

import { IMAGE_JPEG_QUALITY, planCenterCrop } from '@/image';
import { copyUriToRelative, tempImageRelative } from '@/images/files';

function sizeOf(uri: string, width: number, height: number): Promise<{ width: number; height: number }> {
  if (width > 0 && height > 0) return Promise.resolve({ width, height });
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (nextWidth, nextHeight) => resolve({ width: nextWidth, height: nextHeight }), reject);
  });
}

/** 相册单张选图。取消返回 null。不打开相机。 */
export async function pickRecordImage(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    quality: 1,
    exif: false,
    legacy: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset?.uri) return null;
  const size = await sizeOf(asset.uri, asset.width, asset.height);
  const plan = planCenterCrop(size.width, size.height);
  const actions: Action[] = [
    { crop: { originX: plan.originX, originY: plan.originY, width: plan.width, height: plan.height } },
  ];
  if (plan.outputWidth !== plan.width || plan.outputHeight !== plan.height) {
    actions.push({ resize: { width: plan.outputWidth, height: plan.outputHeight } });
  }
  const saved = await manipulateAsync(asset.uri, actions, { compress: IMAGE_JPEG_QUALITY, format: SaveFormat.JPEG });
  const relative = tempImageRelative();
  await copyUriToRelative(saved.uri, relative);
  return relative;
}
