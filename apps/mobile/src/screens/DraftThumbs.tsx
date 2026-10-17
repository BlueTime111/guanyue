import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { EDIT_IMAGE_GAP, IMAGE_DISPLAY_RADIUS_DP, IMAGE_MAX_PER_RECORD, draftImageActions, editMoveAxis, editMoveButtonStyle, editThumbFrame } from '@/image';
import { imageDisplayUri } from '@/images/files';
import { ImageFrame } from '@/images/frame';
import { REMOVE_BADGE_BACKGROUND, REMOVE_BADGE_DIAMETER, REMOVE_BADGE_HIT, REMOVE_BADGE_INSET, REMOVE_MARK_COLOR } from '@/theme/palette';
import { useFontScale } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';

const BADGE_SHIFT = REMOVE_BADGE_INSET - (REMOVE_BADGE_HIT - REMOVE_BADGE_DIAMETER) / 2;

/** 编辑页一行三格。正方形 cover，圆角 12，间距 8。字号大于 1.3，或按钮行窄于 96，前移/后移上下排。 */
export function DraftThumbs({
  images,
  width,
  ink,
  onMove,
  onRemove,
  onAdd,
}: {
  images: readonly { path: string }[];
  width: number;
  ink: string;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}) {
  const { palette } = useTheme();
  const cell = width > 0 ? Math.floor((width - EDIT_IMAGE_GAP * 2) / 3) : 0;
  const frame = editThumbFrame(cell);
  const axis = editMoveAxis(useFontScale(), cell);
  const moveStyle = editMoveButtonStyle(axis);
  const thumbs = images.map((image, index) => {
        const path = image.path;
        const actions = draftImageActions(index, images.length);
        const order = index + 1;
        return (
          <View key={path} style={{ width: frame.width, marginHorizontal: frame.marginHorizontal }}>
            <View style={{ marginHorizontal: EDIT_IMAGE_GAP / 2 }}>
              {cell > 0 ? (
                <ImageFrame uri={imageDisplayUri(path)} width={cell} height={cell} radius={IMAGE_DISPLAY_RADIUS_DP} />
              ) : (
                <View style={{ width: '100%', aspectRatio: 1, borderRadius: IMAGE_DISPLAY_RADIUS_DP }} />
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`删除第 ${order} 张图片`}
                onPress={() => onRemove(index)}
                style={{ position: 'absolute', top: BADGE_SHIFT, right: BADGE_SHIFT, width: REMOVE_BADGE_HIT, height: REMOVE_BADGE_HIT, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: REMOVE_BADGE_DIAMETER, height: REMOVE_BADGE_DIAMETER, borderRadius: REMOVE_BADGE_DIAMETER / 2, backgroundColor: REMOVE_BADGE_BACKGROUND, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: REMOVE_MARK_COLOR, fontSize: 14, lineHeight: 16, fontWeight: '700' }}>×</Text>
                </View>
              </Pressable>
            </View>
            {actions.earlier || actions.later ? (
              <View style={{ flexDirection: axis }}>
                {actions.earlier ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`第 ${order} 张图片前移`}
                    onPress={() => onMove(index, -1)}
                    style={moveStyle}>
                    <Text numberOfLines={1} style={{ color: ink, fontWeight: '600' }}>前移</Text>
                  </Pressable>
                ) : null}
                {actions.later ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`第 ${order} 张图片后移`}
                    onPress={() => onMove(index, 1)}
                    style={moveStyle}>
                    <Text numberOfLines={1} style={{ color: ink, fontWeight: '600' }}>后移</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      });
  const add =
    images.length < IMAGE_MAX_PER_RECORD ? (
      <View key="add-image" style={{ width: frame.width, marginHorizontal: frame.marginHorizontal }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="添加图片"
            onPress={onAdd}
            style={({ pressed }) => ({
              marginHorizontal: EDIT_IMAGE_GAP / 2,
              width: cell > 0 ? cell : '100%',
              aspectRatio: 1,
              borderRadius: IMAGE_DISPLAY_RADIUS_DP,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: palette.perf,
              backgroundColor: pressed ? palette.surfacePressed : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
            })}>
            <Icon name="image" size={22} color={palette.text} />
            <Text style={{ color: palette.text, fontSize: 13, lineHeight: 18 }}>添加图片</Text>
          </Pressable>
        </View>
    ) : null;
  return (
    <View style={{ flexDirection: 'row', gap: EDIT_IMAGE_GAP }}>
      {add ? [...thumbs, add] : thumbs}
    </View>
  );
}
