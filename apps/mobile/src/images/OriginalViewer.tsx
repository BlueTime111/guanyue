import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';

import { backedOnWhite } from '@/images/frame';
import { ORIGINAL_CLOSE_BACKGROUND, REMOVE_MARK_COLOR } from '@/theme/palette';
import { useTheme } from '@/theme/Theme';

/** 看原图的关闭钮。44dp 圆，半透明黑底，白叉不跟字号变。位置让在挖孔和安全区下面。 */
export const ORIGINAL_CLOSE_SIZE = 44;
/** 视觉仍是 44dp。四周各扩 2dp，点击区变成 48dp。 */
export const ORIGINAL_CLOSE_HIT_SLOP = 2;

function touchDistance(touches: readonly { pageX: number; pageY: number }[]): number {
  const first = touches[0];
  const second = touches[1];
  if (!first || !second) return 0;
  return Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
}

/** 整张原图。双指缩放，下滑或返回关闭。 */
export function OriginalViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const [scale, setScale] = useState(1);
  const [offsetY, setOffsetY] = useState(0);
  const scaleRef = useRef(1);
  const origin = useRef({ dist: 0, scale: 1 });
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    scaleRef.current = 1;
    setScale(1);
    setOffsetY(0);
  }, [uri]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => gesture.numberActiveTouches >= 2 || Math.abs(gesture.dy) > 12,
        onPanResponderGrant: (event: GestureResponderEvent) => {
          origin.current = { dist: touchDistance(event.nativeEvent.touches), scale: scaleRef.current };
        },
        onPanResponderMove: (event, gesture) => {
          const touches = event.nativeEvent.touches;
          if (touches.length >= 2) {
            const dist = touchDistance(touches);
            if (origin.current.dist > 8) {
              const next = Math.min(4, Math.max(1, origin.current.scale * (dist / origin.current.dist)));
              scaleRef.current = next;
              setScale(next);
            }
            return;
          }
          if (scaleRef.current <= 1.02) setOffsetY(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (scaleRef.current <= 1.02 && gesture.dy > 72) {
            onCloseRef.current();
            return;
          }
          setOffsetY(0);
        },
      }),
    [],
  );

  return (
    <Modal visible={uri != null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: palette.viewerScrim }} {...responder.panHandlers}>
        {uri ? (
          <Image
            accessible={false}
            source={{ uri }}
            resizeMode="contain"
            fadeDuration={0}
            style={{ width, height, backgroundColor: backedOnWhite(uri) ? palette.alphaMat : undefined, transform: [{ translateY: offsetY }, { scale }] }}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="关闭"
          hitSlop={ORIGINAL_CLOSE_HIT_SLOP}
          onPress={onClose}
          style={{
            position: 'absolute',
            top: insets.top + 8,
            right: insets.right + 16,
            width: ORIGINAL_CLOSE_SIZE,
            height: ORIGINAL_CLOSE_SIZE,
            borderRadius: ORIGINAL_CLOSE_SIZE / 2,
            backgroundColor: ORIGINAL_CLOSE_BACKGROUND,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Svg width={ORIGINAL_CLOSE_SIZE} height={ORIGINAL_CLOSE_SIZE} viewBox="0 0 44 44">
            <Line x1={15} y1={15} x2={29} y2={29} stroke={REMOVE_MARK_COLOR} strokeWidth={2} strokeLinecap="round" />
            <Line x1={29} y1={15} x2={15} y2={29} stroke={REMOVE_MARK_COLOR} strokeWidth={2} strokeLinecap="round" />
          </Svg>
        </Pressable>
      </View>
    </Modal>
  );
}
