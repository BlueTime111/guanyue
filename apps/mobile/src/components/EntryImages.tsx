import { clampAspect, ENTRY_IMAGE_GAP, IMAGE_DISPLAY_RADIUS_DP, type ImageSize } from '@/image';
import { ImageFrame } from '@/images/frame';
import { imageDisplayUri } from '@/images/files';
import { View } from 'react-native';

/** 正文区全宽。高 = 宽 / clampAspect，圆角 12，cover 居中，不跟字号放大。图与图之间从第 2 张起 marginTop 8。 */
export function EntryImages({ paths, sizes }: { paths: readonly string[]; sizes?: readonly ImageSize[] }) {
  if (paths.length === 0) return null;
  return (
    <View style={{ marginTop: ENTRY_IMAGE_GAP, width: '100%' }}>
      {paths.map((path, index) => {
        const size = sizes?.[index];
        const ratio = clampAspect(size?.width ?? 16, size?.height ?? 9);
        return (
          <View key={path} style={index === 0 ? undefined : { marginTop: ENTRY_IMAGE_GAP }}>
            <ImageFrame uri={imageDisplayUri(path)} aspectRatio={ratio} radius={IMAGE_DISPLAY_RADIUS_DP} />
          </View>
        );
      })}
    </View>
  );
}
