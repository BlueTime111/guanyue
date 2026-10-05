import { manipulateAsync, SaveFormat, type Action } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { Image } from 'react-native';

import { IMAGE_JPEG_QUALITY, planCenterCrop, preferImagePickFailure } from '@/image';
import { stripJpegExif } from '@/images/exif';
import { removeImages, tempImageRelative, writeImageBytes } from '@/images/files';
import { prepareStillBytes } from '@/images/still';
import { createId } from '@/lib/id';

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

async function stillUri(uri: string, width: number, height: number): Promise<{ uri: string; width: number; height: number; cleanup: () => void }> {
  const raw = await new File(uri).bytes();
  const still = prepareStillBytes(raw);
  if (still === raw) return { uri, width, height, cleanup: () => {} };
  const temp = new File(Paths.cache, `guanyue-still-${createId()}.img`);
  if (temp.exists) temp.delete();
  temp.create();
  temp.write(still);
  return {
    uri: temp.uri,
    width: 0,
    height: 0,
    cleanup: () => {
      try {
        if (temp.exists) temp.delete();
      } catch {
        // 临时帧留给冷启动也无引用，不挡住选图。
      }
    },
  };
}

async function storeCropped(uri: string, width: number, height: number): Promise<string> {
  let stripped: Uint8Array;
  let cleanup = () => {};
  try {
    const prepared = await stillUri(uri, width, height);
    cleanup = prepared.cleanup;
    const size = await sizeOf(prepared.uri, prepared.width, prepared.height);
    const plan = planCenterCrop(size.width, size.height);
    const actions: Action[] = [{ crop: { originX: plan.originX, originY: plan.originY, width: plan.width, height: plan.height } }];
    if (plan.outputWidth !== plan.width || plan.outputHeight !== plan.height) {
      actions.push({ resize: { width: plan.outputWidth, height: plan.outputHeight } });
    }
    const saved = await manipulateAsync(prepared.uri, actions, { compress: IMAGE_JPEG_QUALITY, format: SaveFormat.JPEG });
    stripped = stripJpegExif(await new File(saved.uri).bytes());
  } catch (error) {
    cleanup();
    if (error instanceof ImagePickError) throw error;
    throw new ImagePickError('read');
  }
  cleanup();
  const relative = tempImageRelative();
  try {
    await writeImageBytes(relative, stripped);
  } catch {
    try {
      await removeImages([relative]);
    } catch {
      // 半个文件清不掉，也不改成读失败。
    }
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
  let failure: 'read' | 'write' | null = null;
  for (const asset of chosen.slice(0, remaining)) {
    if (!asset.uri) continue;
    try {
      paths.push(await storeCropped(asset.uri, asset.width, asset.height));
    } catch (error) {
      failure = preferImagePickFailure(failure, error instanceof ImagePickError ? error.kind : 'read');
    }
  }
  return { paths, overflow, failure };
}
