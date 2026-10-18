import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { backedOnWhite } from '@/images/frame';
import { imageDisplayUri } from '@/images/files';
import { logDisplayedImage, withImageRevision } from '@/images/uriRevision';
import { workInitial } from '@/list/works';
import { usePx } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';

export const COVER_SIZE = 40;
export const COVER_RADIUS = 9;
export { COVER_STROKE_DARK, COVER_STROKE_LIGHT } from '@/theme/palette';

/** 列表存根里的 40×40。有图就 cover 裁成正方形；没有或读失败则首字方块。加载时只留类型色底。 */
export function WorkCover({
  title,
  path,
  revision,
  background,
  foreground,
  stroke,
}: {
  title: string;
  path: string | null;
  revision: number | string | null;
  background: string;
  foreground: string;
  stroke: string;
}) {
  const px = usePx();
  const { palette } = useTheme();
  const [failed, setFailed] = useState(false);
  const [paintedUri, setPaintedUri] = useState<string | null>(null);
  const uri = path ? withImageRevision(imageDisplayUri(path), revision) : '';
  useEffect(() => {
    setFailed(false);
    setPaintedUri(null);
    if (path) logDisplayedImage(uri);
  }, [path, revision, uri]);
  const showImage = path != null && path.length > 0 && !failed;
  const coverMat = showImage && paintedUri === uri && backedOnWhite(path) ? palette.alphaMat : background;
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: COVER_SIZE,
        height: COVER_SIZE,
        borderRadius: COVER_RADIUS,
        backgroundColor: coverMat,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {showImage ? (
        <Image
          key={`${path}:${revision ?? 0}`}
          accessible={false}
          importantForAccessibility="no"
          source={{ uri: withImageRevision(imageDisplayUri(path), revision) }}
          resizeMode="cover"
          fadeDuration={0}
          onLoad={() => setPaintedUri(uri)}
          onError={() => setFailed(true)}
          style={{ width: COVER_SIZE, height: COVER_SIZE }}
        />
      ) : (
        <Text style={{ fontSize: px(18), fontWeight: '700', color: foreground }}>{workInitial(title)}</Text>
      )}
      {showImage ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            borderRadius: COVER_RADIUS,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: stroke,
          }}
        />
      ) : null}
    </View>
  );
}
