import type { ImageSize } from '@guanyue/shared';

import { jpegPixelSize } from '@/images/pixels';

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
