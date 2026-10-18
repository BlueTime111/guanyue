import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';

import { IMAGE_JPEG_QUALITY, IMAGE_MASTER_MAX_EDGE, preferImagePickFailure, type DraftImage } from '@/image';
import { stripJpegExif } from '@/images/exif';
import { removeImages, tempImageRelative, writeImageBytes } from '@/images/files';
import { singleSideResize } from '@/images/orient';
import { storedPixelSize } from '@/images/pixels';
import { pngHasTransparentPixel, routeStill } from '@/images/still';
import { createId } from '@/lib/id';

export class ImagePickError extends Error {
  constructor(readonly kind: 'read' | 'write') {
    super(kind);
  }
}

/**
 * `manipulate(uri)` 只有源地址，没有 maxWidth。上限在第一次 renderAsync 之前用 resize 传进去，
 * 这样不会先按全尺寸渲染再缩第二次。最长边不超过 1920，只传长边，避免拉变形。
 */
/** 探测图最长边。只扫这一张的 alpha，不扫 1920 的整图。 */
export const ALPHA_PROBE_EDGE = 128;

export function manipulateBounds(width: number, height: number): {
  maxWidth: number;
  maxHeight: number;
  resize: { width: number } | { height: number } | null;
} {
  const action = singleSideResize(width, height, IMAGE_MASTER_MAX_EDGE);
  return {
    maxWidth: IMAGE_MASTER_MAX_EDGE,
    maxHeight: IMAGE_MASTER_MAX_EDGE,
    resize: action ? action.resize : null,
  };
}

function writeTemp(bytes: Uint8Array): { uri: string; cleanup: () => void } {
  const temp = new File(Paths.cache, `guanyue-still-${createId()}.img`);
  if (temp.exists) temp.delete();
  temp.create();
  temp.write(bytes);
  return {
    uri: temp.uri,
    cleanup: () => {
      try {
        if (temp.exists) temp.delete();
      } catch {
        // 临时帧留给冷启动也无引用，不挡住选图。
      }
    },
  };
}

function openManipulator(uri: string) {
  return ImageManipulator.manipulate(uri);
}

function applyBounds(context: { resize: (size: { width: number } | { height: number }) => void }, bounds: ReturnType<typeof manipulateBounds>) {
  if (bounds.resize) context.resize(bounds.resize);
}

function draw(context: { renderAsync: () => Promise<{ width: number; height: number; release: () => void; saveAsync: (options: { compress: number; format: SaveFormat }) => Promise<{ uri: string; width: number; height: number }> }> }) {
  return context.renderAsync();
}

async function saveRendered(
  rendered: { saveAsync: (options: { compress: number; format: SaveFormat }) => Promise<{ uri: string; width: number; height: number }> },
  format: SaveFormat,
) {
  return format === SaveFormat.JPEG
    ? await rendered.saveAsync({ compress: IMAGE_JPEG_QUALITY, format: SaveFormat.JPEG })
    : await rendered.saveAsync({ compress: IMAGE_JPEG_QUALITY, format: SaveFormat.PNG });
}

async function renderBounded(uri: string, width: number, height: number, format: SaveFormat): Promise<{ uri: string; width: number; height: number; bytes: Uint8Array }> {
  const bounds = manipulateBounds(width, height);
  const context = openManipulator(uri);
  try {
    applyBounds(context, bounds);
    const rendered = await draw(context);
    try {
      const saved = await saveRendered(rendered, format);
      return { uri: saved.uri, width: saved.width, height: saved.height, bytes: await new File(saved.uri).bytes() };
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}

async function persistRendered(
  rendered: { width: number; height: number; saveAsync: (options: { compress: number; format: SaveFormat }) => Promise<{ uri: string; width: number; height: number }> },
  format: SaveFormat,
): Promise<DraftImage> {
  const saved = await saveRendered(rendered, format);
  const bytes = await new File(saved.uri).bytes();
  const payload = format === SaveFormat.JPEG ? stripJpegExif(bytes) : bytes;
  const measured = format === SaveFormat.JPEG ? storedPixelSize(saved, payload) : { width: saved.width, height: saved.height };
  const relative = tempImageRelative(format === SaveFormat.PNG ? 'png' : 'jpg');
  try {
    await writeImageBytes(relative, payload);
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

/**
 * 可能透明的大图先缩到最长边 1920，再在同一张已解码的图上缩一张最长边 128 的探测图。
 * 探测图全不透明就把 1920 那张转成 JPEG。有透明像素就存 PNG，展示时铺在白底上，不在 JS 里铺白。
 */
async function storeProbed(uri: string, width: number, height: number): Promise<DraftImage> {
  const bounds = manipulateBounds(width, height);
  const context = openManipulator(uri);
  try {
    applyBounds(context, bounds);
    const master = await draw(context);
    try {
      const probe = singleSideResize(master.width, master.height, ALPHA_PROBE_EDGE);
      if (probe) context.resize(probe.resize);
      const sample = await draw(context);
      let transparent = false;
      try {
        const saved = await saveRendered(sample, SaveFormat.PNG);
        transparent = pngHasTransparentPixel(await new File(saved.uri).bytes());
      } finally {
        sample.release();
      }
      return await persistRendered(master, transparent ? SaveFormat.PNG : SaveFormat.JPEG);
    } finally {
      master.release();
    }
  } finally {
    context.release();
  }
}

async function storeJpeg(uri: string, width: number, height: number): Promise<DraftImage> {
  const saved = await renderBounded(uri, width, height, SaveFormat.JPEG);
  const stripped = stripJpegExif(saved.bytes);
  const measured = storedPixelSize(saved, stripped);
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

async function storeCropped(uri: string, width: number, height: number): Promise<DraftImage> {
  let cleanup = () => {};
  try {
    const raw = await new File(uri).bytes();
    const route = routeStill(raw);
    if (route.kind === 'alpha-probe') return await storeProbed(uri, route.width, route.height);
    if (route.bytes !== raw) {
      const prepared = writeTemp(route.bytes);
      cleanup = prepared.cleanup;
      return await storeJpeg(prepared.uri, width, height);
    }
    return await storeJpeg(uri, width, height);
  } catch (error) {
    if (error instanceof ImagePickError) throw error;
    throw new ImagePickError('read');
  } finally {
    cleanup();
  }
}

/** 和相册选图同一条写入：解码、去方向、去掉 EXIF，落到 `images/tmp`。 */
export function storePickedStill(uri: string, width: number, height: number): Promise<DraftImage> {
  return storeCropped(uri, width, height);
}

export type PickedStill = { uri: string; width: number; height: number };

/** 只打开系统相册。占位格要在返回后立刻出现，写入放到调用方。 */
export async function launchRecordImagePicker(remaining: number): Promise<{ assets: PickedStill[]; canceled: boolean }> {
  if (remaining <= 0) return { assets: [], canceled: true };
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: remaining > 1,
    selectionLimit: remaining,
    quality: 1,
    exif: false,
    legacy: false,
  });
  if (result.canceled || result.assets.length === 0) return { assets: [], canceled: true };
  const assets: PickedStill[] = [];
  for (const asset of result.assets) {
    if (!asset.uri) continue;
    assets.push({ uri: asset.uri, width: asset.width ?? 0, height: asset.height ?? 0 });
  }
  return { assets, canceled: assets.length === 0 };
}

/** 相册选图，最多 remaining 张。取消时 images 为空。不打开相机。读失败或写盘失败时带上已处理好的图。 */
export async function pickRecordImages(remaining: number): Promise<{ images: DraftImage[]; overflow: boolean; failure: 'read' | 'write' | null }> {
  if (remaining <= 0) return { images: [], overflow: false, failure: null };
  const picked = await launchRecordImagePicker(remaining);
  if (picked.canceled) return { images: [], overflow: false, failure: null };
  const chosen = picked.assets;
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
