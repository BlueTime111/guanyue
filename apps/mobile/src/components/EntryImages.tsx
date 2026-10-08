import { ENTRY_IMAGE_GAP, IMAGE_DISPLAY_RADIUS_DP, entryImageAspect, entryImageStackHeight, imageLetterboxed } from '@/image';
import { ImageFrame } from '@/images/frame';
import { imageDisplayUri } from '@/images/files';
import { useTheme } from '@/theme/Theme';
import { View } from 'react-native';

/** 正文区全宽。图框比例 = entryImageAspect，圆角在图框上。r < 0.4 时 contain 并留 img-mat。间距来自 entryImageStackHeight。 */
export function EntryImages({ paths, sizes }: { paths: readonly string[]; sizes?: readonly ({ width?: number | null; height?: number | null } | null)[] }) {
  const { palette } = useTheme();
  if (paths.length === 0) return null;
  const frames = paths.map((path, index) => {
    const size = sizes?.[index];
    const ratio = entryImageAspect(size?.width, size?.height);
    const letterbox = imageLetterboxed(size?.width, size?.height);
    return { path, ratio, letterbox, unitHeight: 1 / ratio };
  });
  const unitHeights = frames.map((frame) => frame.unitHeight);
  return (
    <View style={{ marginTop: ENTRY_IMAGE_GAP, width: '100%' }}>
      {frames.map((frame, index) => {
        const path = frame.path;
        const ratio = frame.ratio;
        const through = entryImageStackHeight(unitHeights.slice(0, index + 1));
        const before = entryImageStackHeight(unitHeights.slice(0, index));
        const marginTop = through - before - unitHeights[index]!;
        return (
          <View key={path} style={marginTop === 0 ? undefined : { marginTop }}>
            <ImageFrame
              uri={imageDisplayUri(path)}
              aspectRatio={ratio}
              radius={IMAGE_DISPLAY_RADIUS_DP}
              resizeMode={frame.letterbox ? 'contain' : 'cover'}
              mat={frame.letterbox ? palette.imgMat : undefined}
            />
          </View>
        );
      })}
    </View>
  );
}
