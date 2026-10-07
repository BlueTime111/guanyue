import { useState } from 'react';
import { Image, Text, View } from 'react-native';

import { IMAGE_MISSING_LABEL } from '@/image';
import { useTheme } from '@/theme/Theme';

/** 按给定宽高或比例显示。文件读不到时换成同尺寸灰底，点图片本身没有动作。 */
export function ImageFrame({
  uri,
  width,
  height,
  radius,
  aspectRatio,
  onSettle,
  fadeDuration = 0,
}: {
  uri: string;
  width?: number;
  height?: number;
  radius: number;
  /** 有它时槽宽 100%，高由比例决定，不再量首帧高度。 */
  aspectRatio?: number;
  onSettle?: () => void;
  /** 默认 0。不传时安卓会把 file:// 淡入 300ms，截图会截到发灰的一帧。 */
  fadeDuration?: number;
}) {
  const { palette } = useTheme();
  const [failed, setFailed] = useState(false);
  const box =
    aspectRatio != null
      ? { width: '100%' as const, aspectRatio, borderRadius: radius, overflow: 'hidden' as const, backgroundColor: palette.surface2 }
      : { width, height, borderRadius: radius, overflow: 'hidden' as const, backgroundColor: palette.surface2 };
  const imageStyle = aspectRatio != null ? { width: '100%' as const, height: '100%' as const } : { width, height };
  if (failed) {
    return (
      <View accessibilityLabel={IMAGE_MISSING_LABEL} style={{ ...box, backgroundColor: palette.imageMissing, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
        <Text allowFontScaling={false} style={{ color: palette.text3, fontSize: 13, lineHeight: 18, textAlign: 'center' }}>
          {IMAGE_MISSING_LABEL}
        </Text>
      </View>
    );
  }
  return (
    <View style={box}>
      <Image
        accessible={false}
        importantForAccessibility="no"
        source={{ uri }}
        resizeMode="cover"
        onError={() => {
          setFailed(true);
          onSettle?.();
        }}
        onLoad={onSettle}
        fadeDuration={fadeDuration}
        style={imageStyle}
      />
    </View>
  );
}
