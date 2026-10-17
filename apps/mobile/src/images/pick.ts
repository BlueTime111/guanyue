import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';

import { IMAGE_JPEG_QUALITY, preferImagePickFailure, type DraftImage } from '@/image';
import { stripJpegExif } from '@/images/exif';
import { removeImages, tempImageRelative, writeImageBytes } from '@/images/files';
import { singleSideResize } from '@/images/orient';
import { storedPixelSize } from '@/images/pixels';
import { prepareStillBytes } from '@/images/still';
import { createId } from '@/lib/id';

export class ImagePickError extends Error {
  constructor(readonly kind: 'read' | 'write') {
    super(kind);
  }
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

async function storeCropped(uri: string, width: number, height: number): Promise<DraftImage> {
  let stripped: Uint8Array;
  let measured = { width: 16, height: 9 };
  let cleanup = () => {};
  try {
    const prepared = await stillUri(uri, width, height);
    cleanup = prepared.cleanup;
    // 同一个 context：加载时解码一次。resize 只是往这条链上追加，第二次 renderAsync 不再读文件。
    const context = ImageManipulator.manipulate(prepared.uri);
    try {
      const probed = await context.renderAsync();
      const resize = singleSideResize(probed.width, probed.height);
      probed.release();
      if (resize) context.resize(resize.resize);
      const rendered = await context.renderAsync();
      try {
        const saved = await rendered.saveAsync({ compress: IMAGE_JPEG_QUALITY, format: SaveFormat.JPEG });
        stripped = stripJpegExif(await new File(saved.uri).bytes());
        measured = storedPixelSize(saved, stripped);
      } finally {
        rendered.release();
      }
    } finally {
      context.release();
    }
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
  return { path: relative, width: measured.width, height: measured.height };
}

/** 和相册选图同一条写入：解码、去方向、去掉 EXIF，落到 `images/tmp`。 */
export function storePickedStill(uri: string, width: number, height: number): Promise<DraftImage> {
  return storeCropped(uri, width, height);
}

/** 相册选图，最多 remaining 张。取消时 images 为空。不打开相机。读失败或写盘失败时带上已处理好的图。 */
export async function pickRecordImages(remaining: number): Promise<{ images: DraftImage[]; overflow: boolean; failure: 'read' | 'write' | null }> {
  if (remaining <= 0) return { images: [], overflow: false, failure: null };
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: remaining > 1,
    selectionLimit: remaining,
    quality: 1,
    exif: false,
    legacy: false,
  });
  if (result.canceled || result.assets.length === 0) return { images: [], overflow: false, failure: null };
  const chosen = result.assets.filter((asset) => asset.uri);
  const overflow = chosen.length > remaining;
  const images: DraftImage[] = [];
  let failure: 'read' | 'write' | null = null;
  for (const asset of chosen.slice(0, remaining)) {
    if (!asset.uri) continue;
    try {
      images.push(await storeCropped(asset.uri, asset.width, asset.height));
    } catch (error) {
      failure = preferImagePickFailure(failure, error instanceof ImagePickError ? error.kind : 'read');
    }
  }
  return { images, overflow, failure };
}
