import { manipulateAsync, SaveFormat, type Action } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Image } from 'react-native';

import { IMAGE_JPEG_QUALITY, planCenterCrop } from '@/image';
import { stripJpegExif } from '@/images/exif';
import { tempImageRelative, writeImageBytes } from '@/images/files';

export class ImagePickError extends Error {
  constructor(readonly kind: 'read' | 'write') {
    super(kind);
  }
}

function sizeOf(uri: string, width: number, height: number): Promise<{ width: number; height: number }> {
  if (width > 0 && height > 0) return Promise.resolve({ width, height });
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (nextWidth, nextHeight) => resolve({ width: nextWidth, height: nextHeight }), reject);
  });
}

async function storeCropped(uri: string, width: number, height: number): Promise<string> {
  let stripped: Uint8Array;
  try {
    const size = await sizeOf(uri, width, height);
    const plan = planCenterCrop(size.width, size.height);
    const actions: Action[] = [{ crop: { originX: plan.originX, originY: plan.originY, width: plan.width, height: plan.height } }];
    if (plan.outputWidth !== plan.width || plan.outputHeight !== plan.height) {
      actions.push({ resize: { width: plan.outputWidth, height: plan.outputHeight } });
    }
    const saved = await manipulateAsync(uri, actions, { compress: IMAGE_JPEG_QUALITY, format: SaveFormat.JPEG });
    stripped = stripJpegExif(await new File(saved.uri).bytes());
  } catch (error) {
    if (error instanceof ImagePickError) throw error;
    throw new ImagePickError('read');
  }
  const relative = tempImageRelative();
  try {
    await writeImageBytes(relative, stripped);
  } catch {
    throw new ImagePickError('write');
  }
  return relative;
}

/** 相册选图，最多 remaining 张。取消时 paths 为空。不打开相机。读失败或写盘失败时带上已处理好的路径。 */
export async function pickRecordImages(remaining: number): Promise<{ paths: string[]; overflow: boolean; failure: 'read' | 'write' | null }> {
  if (remaining <= 0) return { paths: [], overflow: false, failure: null };
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: remaining > 1,
    selectionLimit: remaining,
    quality: 1,
    exif: false,
    legacy: false,
  });
  if (result.canceled || result.assets.length === 0) return { paths: [], overflow: false, failure: null };
  const chosen = result.assets.filter((asset) => asset.uri);
  const overflow = chosen.length > remaining;
  const paths: string[] = [];
  for (const asset of chosen.slice(0, remaining)) {
    if (!asset.uri) continue;
    try {
      paths.push(await storeCropped(asset.uri, asset.width, asset.height));
    } catch (error) {
      return { paths, overflow, failure: error instanceof ImagePickError ? error.kind : 'read' };
    }
  }
  return { paths, overflow, failure: null };
}
