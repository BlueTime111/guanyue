import { useState } from 'react';
import { Image, Text, View } from 'react-native';

import { IMAGE_MISSING_LABEL } from '@/image';
import { containPixels, roundDevicePx } from '@/images/timelineFrame';
import { useTheme } from '@/theme/Theme';

/** 透明 PNG 的洞要落在白底上。JPEG 不带 alpha，沿用原来的底色。 */
export function backedOnWhite(uri: string): boolean {
  const path = uri.split(/[?#]/)[0] ?? '';
  return path.endsWith('.png');
}

/** 按给定宽高或比例显示。文件读不到时换成同尺寸灰底，点图片本身没有动作。 */
export function ImageFrame({
  uri,
  width,
  height,
  radius,
  aspectRatio,
  resizeMode = 'cover',
  mat,
  imageWidth,
  imageHeight,
  onSettle,
  onLoaded,
  onFail,
  fadeDuration = 0,
}: {
  uri: string;
  width?: number;
  height?: number;
  radius: number;
  /** 有它时槽宽 100%，高由比例决定，不再量首帧高度。 */
  aspectRatio?: number;
  /** 铺满用 cover。超长竖图 contain，圆角只在图框上。 */
  resizeMode?: 'cover' | 'contain';
  /** 留边底色。不传时用 surface2。 */
  mat?: string;
  /** 原图像素。contain 时用来算白底矩形，cover 铺满整格不必传。 */
  imageWidth?: number | null;
  imageHeight?: number | null;
  onSettle?: () => void;
  /** 只有 onLoad 成功才调用。失败走 onFail，不能当成这张图已经好了。 */
  onLoaded?: () => void;
  onFail?: () => void;
  /** 默认 0。不传时安卓会把 file:// 淡入 300ms，截图会截到发灰的一帧。 */
  fadeDuration?: number;
}) {
  const { palette } = useTheme();
  const [settled, setSettled] = useState<{ uri: string; ok: boolean } | null>(null);
  const [loaded, setLoaded] = useState<{ uri: string; width: number; height: number } | null>(null);
  const explicit = width != null && height != null && width > 0 && height > 0 ? { width, height } : null;
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const frame = explicit ?? measured;
  const slot = mat ?? palette.surface2;
  const white = backedOnWhite(uri);
  const failed = settled?.uri === uri && !settled.ok;
  const painted = Boolean(white && settled?.uri === uri && settled.ok);
  const knownFromLoad = loaded?.uri === uri ? loaded : null;
  const knownWidth = imageWidth != null && imageWidth > 0 ? imageWidth : knownFromLoad?.width;
  const knownHeight = imageHeight != null && imageHeight > 0 ? imageHeight : knownFromLoad?.height;
  const imageAspect = knownWidth != null && knownHeight != null && knownWidth > 0 && knownHeight > 0 ? knownWidth / knownHeight : null;
  const pixels = white && resizeMode === 'contain' && imageAspect != null && frame != null ? containPixels(imageAspect, frame.width, frame.height) : null;
  const fillsFrame = pixels != null && pixels.left === 0 && pixels.top === 0 && pixels.width === frame?.width && pixels.height === frame?.height;
  const backgroundColor = painted && (resizeMode !== 'contain' || fillsFrame) ? palette.alphaMat : white ? palette.imgMat : slot;
  const inset = painted && pixels != null && !fillsFrame ? pixels : null;
  const box =
    aspectRatio != null
      ? { width: '100%' as const, aspectRatio, borderRadius: radius, overflow: 'hidden' as const, backgroundColor }
      : { width, height, borderRadius: radius, overflow: 'hidden' as const, backgroundColor };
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
    <View
      style={box}
      onLayout={
        explicit
          ? undefined
          : (event) => {
              const nextWidth = roundDevicePx(event.nativeEvent.layout.width);
              const nextHeight = roundDevicePx(event.nativeEvent.layout.height);
              if (!(nextWidth > 0) || !(nextHeight > 0)) return;
              setMeasured((current) => (current?.width === nextWidth && current.height === nextHeight ? current : { width: nextWidth, height: nextHeight }));
            }
      }>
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
        resizeMode={resizeMode}
        onError={() => {
          setSettled({ uri, ok: false });
          onFail?.();
          onSettle?.();
        }}
        onLoad={(event) => {
          const source = event?.nativeEvent?.source;
          if (source && source.width > 0 && source.height > 0) setLoaded({ uri, width: source.width, height: source.height });
          setSettled({ uri, ok: true });
          onLoaded?.();
          onSettle?.();
        }}
        fadeDuration={fadeDuration}
        style={imageStyle}
      />
    </View>
  );
}
