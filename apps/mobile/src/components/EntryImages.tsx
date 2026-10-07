import { clampAspect, IMAGE_DISPLAY_RADIUS_DP, type ImageSize } from '@/image';
import { ImageFrame } from '@/images/frame';
import { imageDisplayUri } from '@/images/files';
import { View } from 'react-native';

/** 正文区全宽。高 = 宽 / clampAspect，圆角 12，cover 居中，不跟字号放大。 */
export function EntryImages({ paths, sizes }: { paths: readonly string[]; sizes?: readonly ImageSize[] }) {
  if (paths.length === 0) return null;
  return (
    <View style={{ marginTop: 8, gap: 8, width: '100%' }}>
      {paths.map((path, index) => {
        const size = sizes?.[index];
        const ratio = clampAspect(size?.width ?? 16, size?.height ?? 9);
        return <ImageFrame key={path} uri={imageDisplayUri(path)} aspectRatio={ratio} radius={IMAGE_DISPLAY_RADIUS_DP} />;
      })}
    </View>
  );
}
