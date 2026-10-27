import { useEffect, useState } from 'react';
import { Image, Pressable, View, type LayoutChangeEvent } from 'react-native';

import { ENTRY_IMAGE_GAP, IMAGE_DISPLAY_RADIUS_DP, frameCornerRadius } from '@/image';
import { backedOnWhite } from '@/images/frame';
import { imageDisplayUri } from '@/images/files';
import { logDisplayedImage, withImageRevision } from '@/images/uriRevision';
import { OriginalViewer } from '@/images/OriginalViewer';
import { TIMELINE_ASPECT_MIN, containPixels, roundDevicePx } from '@/images/timelineFrame';
import { useTheme } from '@/theme/Theme';

function knownRatio(width?: number | null, height?: number | null): number | null {
  if (width == null || height == null || !(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return null;
  return width / height;
}

/**
 * 只给时间线用。图框 aspectRatio = max(r, 0.8)，图片 contain 居中，不裁。
 * 详情页继续用 EntryImages 的 0.4。以后若改回裁切，换这一处即可。
 */
export function TimelineImages({
  paths,
  sizes,
  revision,
}: {
  paths: readonly string[];
  sizes?: readonly ({ width?: number | null; height?: number | null } | null)[];
  revision?: number | string | null;
}) {
  const { palette } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const uris = paths.map((path) => withImageRevision(imageDisplayUri(path), revision));
  const shown = uris.join('\n');
  useEffect(() => {
    if (!shown) return;
    for (const uri of shown.split('\n')) logDisplayedImage(uri);
  }, [shown]);
  const [frameHeights, setFrameHeights] = useState<readonly number[]>([]);
  const [measuredFrames, setMeasuredFrames] = useState<readonly ({ width: number; height: number } | null)[]>([]);
  const [painted, setPainted] = useState<ReadonlySet<string>>(new Set());
  function markPainted(slot: string, ok: boolean) {
    setPainted((current) => {
      if (ok === current.has(slot)) return current;
      const next = new Set(current);
      if (ok) next.add(slot);
      else next.delete(slot);
      return next;
    });
  }
  if (paths.length === 0) return null;
  return (
    <View style={{ marginTop: ENTRY_IMAGE_GAP, width: '100%' }}>
      {paths.map((path, index) => {
        const uri = uris[index] ?? withImageRevision(imageDisplayUri(path), revision);
        const size = sizes?.[index];
        const ratio = knownRatio(size?.width, size?.height);
        const aspect = ratio == null ? 16 / 9 : Math.max(ratio, TIMELINE_ASPECT_MIN);
        const white = backedOnWhite(path);
        const slot = `${index}\0${uri}`;
        const shownWhite = white && painted.has(slot);
        const measuredBox = measuredFrames[index];
        const pixels = white && ratio != null && measuredBox != null ? containPixels(ratio, measuredBox.width, measuredBox.height) : null;
        const fills = pixels != null && pixels.left === 0 && pixels.top === 0 && pixels.width === measuredBox?.width && pixels.height === measuredBox?.height;
        const inset = shownWhite && pixels != null && !fills ? pixels : null;
        const letterbox = white && ratio != null && Math.abs(ratio - aspect) > 1e-4;
        const measured = frameHeights[index] ?? 0;
        const radius = measured > 0 ? frameCornerRadius(IMAGE_DISPLAY_RADIUS_DP, measured) : IMAGE_DISPLAY_RADIUS_DP;
        return (
          <Pressable
            key={path}
            accessibilityRole="imagebutton"
            accessibilityLabel="图片，点按查看大图"
            onPress={() => setOpen(path)}
            onLayout={(event: LayoutChangeEvent) => {
              const nextWidth = roundDevicePx(event.nativeEvent.layout.width);
              const nextHeight = roundDevicePx(event.nativeEvent.layout.height);
              if (nextWidth > 0 && nextHeight > 0) {
                setMeasuredFrames((current) => {
                  const stored = current[index];
                  if (stored?.width === nextWidth && stored.height === nextHeight) return current;
                  const copy = current.slice();
                  copy[index] = { width: nextWidth, height: nextHeight };
                  return copy;
                });
              }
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
            style={{ marginTop: index === 0 ? 0 : ENTRY_IMAGE_GAP, width: '100%' }}>
            <View
              style={{
                width: '100%',
                aspectRatio: aspect,
                backgroundColor: inset || letterbox || !shownWhite ? palette.imgMat : palette.alphaMat,
                borderRadius: radius,
                overflow: 'hidden',
              }}>
              {inset ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: inset.left,
                    top: inset.top,
                    width: inset.width,
                    height: inset.height,
                    backgroundColor: palette.alphaMat,
                  }}
                />
              ) : null}
              <Image
                accessible={false}
                importantForAccessibility="no"
                source={{ uri }}
                resizeMode={ratio == null ? 'cover' : 'contain'}
                fadeDuration={0}
                onLoad={() => markPainted(slot, true)}
                onError={() => markPainted(slot, false)}
                style={{ width: '100%', height: '100%', backgroundColor: 'transparent' }}
              />
            </View>
          </Pressable>
        );
      })}
      <OriginalViewer
        uri={open ? (uris[paths.indexOf(open)] ?? withImageRevision(imageDisplayUri(open), revision)) : null}
        imageWidth={open ? sizes?.[paths.indexOf(open)]?.width : null}
        imageHeight={open ? sizes?.[paths.indexOf(open)]?.height : null}
        onClose={() => setOpen(null)}
      />
    </View>
  );
}
