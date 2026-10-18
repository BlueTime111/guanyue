import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { ENTRY_IMAGE_GAP, IMAGE_DISPLAY_RADIUS_DP, entryImageAspect, frameCornerRadius, imageLetterboxed } from '@/image';
import { ImageFrame } from '@/images/frame';
import { imageDisplayUri } from '@/images/files';
import { logDisplayedImage, withImageRevision } from '@/images/uriRevision';
import { useTheme } from '@/theme/Theme';

/** 详情页正文区全宽。图框比例 = entryImageAspect，圆角按框高收。r < 0.4 时 contain 并留 img-mat。时间线不用这个组件。 */
export function EntryImages({
  paths,
  sizes,
  revision,
}: {
  paths: readonly string[];
  sizes?: readonly ({ width?: number | null; height?: number | null } | null)[];
  revision?: number | string | null;
}) {
  const { palette } = useTheme();
  const [frameHeights, setFrameHeights] = useState<readonly number[]>([]);
  const frames = paths.map((path, index) => {
    const size = sizes?.[index];
    const ratio = entryImageAspect(size?.width, size?.height);
    const letterbox = imageLetterboxed(size?.width, size?.height);
    return { path, ratio, letterbox, width: size?.width, height: size?.height, uri: withImageRevision(imageDisplayUri(path), revision) };
  });
  const shown = frames.map((frame) => frame.uri).join('\n');
  useEffect(() => {
    if (!shown) return;
    for (const uri of shown.split('\n')) logDisplayedImage(uri);
  }, [shown]);
  if (paths.length === 0) return null;
  return (
    <View style={{ marginTop: ENTRY_IMAGE_GAP, width: '100%' }}>
      {frames.map((frame, index) => {
        const path = frame.path;
        const ratio = frame.ratio;
        const frameHeight = frameHeights[index] ?? 0;
        const radius = frameHeight > 0 ? frameCornerRadius(IMAGE_DISPLAY_RADIUS_DP, frameHeight) : IMAGE_DISPLAY_RADIUS_DP;
        return (
          <View
            key={path}
            onLayout={(event: LayoutChangeEvent) => {
              const next = event.nativeEvent.layout.height;
              setFrameHeights((current) => {
                const stored = current[index] ?? 0;
                if (next > 0 && next < 24) {
                  if (stored === next) return current;
                  const copy = current.slice();
                  copy[index] = next;
                  return copy;
                }
                if (!(stored > 0 && stored < 24)) return current;
                const copy = current.slice();
                copy[index] = 0;
                return copy;
              });
            }}
            style={{ marginTop: index === 0 ? 0 : ENTRY_IMAGE_GAP }}>
            <ImageFrame
              uri={frame.uri}
              aspectRatio={ratio}
              radius={radius}
              resizeMode={frame.letterbox ? 'contain' : 'cover'}
              mat={frame.letterbox ? palette.imgMat : undefined}
              imageWidth={frame.width}
              imageHeight={frame.height}
            />
          </View>
        );
      })}
    </View>
  );
}
