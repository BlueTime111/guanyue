import { Pressable, Text, View } from 'react-native';

import { EDIT_IMAGE_GAP, IMAGE_DISPLAY_RADIUS_DP, draftImageActions, editMoveAxis, editMoveButtonStyle, editMoveRowMetrics } from '@/image';
import { imageDisplayUri } from '@/images/files';
import { ImageFrame } from '@/images/frame';
import { useFontScale } from '@/theme/scale';

/** 编辑页一行三格。正方形 cover，圆角 12，间距 8。字号 ≤1.3 时前移/后移并排，更大则上下排。 */
export function DraftThumbs({
  images,
  width,
  ink,
  text,
  card,
  onMove,
  onRemove,
}: {
  images: readonly { path: string }[];
  width: number;
  ink: string;
  text: string;
  card: string;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
}) {
  const fontScale = useFontScale();
  const cell = width > 0 ? (width - EDIT_IMAGE_GAP * 2) / 3 : 0;
  const axis = editMoveAxis(fontScale);
  const rowBox = editMoveRowMetrics(cell);
  const moveStyle = editMoveButtonStyle(axis);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: EDIT_IMAGE_GAP }}>
      {images.map((image, index) => {
        const path = image.path;
        const actions = draftImageActions(index, images.length);
        const order = index + 1;
        return (
          <View key={path} style={{ width: cell }}>
            <View>
              {cell > 0 ? (
                <ImageFrame uri={imageDisplayUri(path)} width={cell} height={cell} radius={IMAGE_DISPLAY_RADIUS_DP} />
              ) : (
                <View style={{ width: '100%', aspectRatio: 1, borderRadius: IMAGE_DISPLAY_RADIUS_DP }} />
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`删除第 ${order} 张图片`}
                onPress={() => onRemove(index)}
                style={{ position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: text, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: card, fontSize: 16, lineHeight: 18, fontWeight: '700' }}>×</Text>
                </View>
              </Pressable>
            </View>
            {actions.earlier || actions.later ? (
              <View
                style={{
                  width: rowBox.width,
                  marginLeft: rowBox.marginLeft,
                  marginRight: rowBox.marginRight,
                  flexDirection: axis,
                }}>
                {actions.earlier ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`第 ${order} 张图片前移`}
                    onPress={() => onMove(index, -1)}
                    style={moveStyle}>
                    <Text style={{ color: ink, fontWeight: '600' }}>前移</Text>
                  </Pressable>
                ) : null}
                {actions.later ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`第 ${order} 张图片后移`}
                    onPress={() => onMove(index, 1)}
                    style={moveStyle}>
                    <Text style={{ color: ink, fontWeight: '600' }}>后移</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
