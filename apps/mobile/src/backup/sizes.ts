import type { ImageSize } from '@guanyue/shared';

import { jpegPixelSize } from '@/images/pixels';

/** 导出时以 JPEG 文件头为准。读不到就不写 imageSizes，避免把未知尺寸记成 16×9。 */
export function imageSizesForExport(images: readonly string[], files: Readonly<Record<string, Uint8Array>>): ImageSize[] | undefined {
  if (images.length === 0) return undefined;
  const sizes: ImageSize[] = [];
  for (const path of images) {
    const measured = files[path] ? jpegPixelSize(files[path]) : null;
    if (!measured) return undefined;
    sizes.push(measured);
  }
  return sizes;
}

export function entriesForExport<T extends { images: readonly string[]; imageSizes?: ImageSize[] }>(
  entries: readonly T[],
  files: Readonly<Record<string, Uint8Array>>,
): T[] {
  return entries.map((entry) => {
    const imageSizes = imageSizesForExport(entry.images, files);
    if (!imageSizes) {
      const copy = { ...entry };
      delete copy.imageSizes;
      return copy;
    }
    return { ...entry, imageSizes };
  });
}

/** 备份里已经写了等长的 imageSizes 就用它。旧备份没有时，从 JPEG 文件头补；读不到按 16×9。 */
export function resolveImageSizes(
  images: readonly string[],
  declared: readonly ImageSize[] | undefined,
  files: Readonly<Record<string, Uint8Array>>,
): ImageSize[] {
  if (declared && declared.length === images.length && declared.every((size) => size.width > 0 && size.height > 0)) {
    return declared.map((size) => ({ width: size.width, height: size.height }));
  }
  return images.map((path) => {
    const bytes = files[path];
    const measured = bytes ? jpegPixelSize(bytes) : null;
    return measured ?? { width: 16, height: 9 };
  });
}
