import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Icon } from '@/components/Icon';
import { ADD_TILE_FONT, ADD_TILE_FONT_CAP, ADD_TILE_GAP, ADD_TILE_ICON, ADD_TILE_LABEL, ADD_TILE_LINE, addTileShowsLabel } from '@/screens/addTile';
import { EDIT_IMAGE_GAP, IMAGE_DISPLAY_RADIUS_DP, IMAGE_MAX_PER_RECORD, draftImageActions, editMoveAxis, editMoveButtonStyle, editThumbFrame } from '@/image';
import { imageDisplayUri } from '@/images/files';
import { ImageFrame } from '@/images/frame';
import { withImageRevision } from '@/images/uriRevision';
import { REMOVE_BADGE_BACKGROUND, REMOVE_BADGE_DIAMETER, REMOVE_BADGE_HIT, REMOVE_BADGE_INSET, REMOVE_MARK_COLOR } from '@/theme/palette';
import { useFontScale } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';

const BADGE_SHIFT = REMOVE_BADGE_INSET - (REMOVE_BADGE_HIT - REMOVE_BADGE_DIAMETER) / 2;

/** 白色 ×。两条线，线宽固定，不跟系统字号变大。 */
function RemoveMark() {
  return (
    <Svg width={REMOVE_BADGE_DIAMETER} height={REMOVE_BADGE_DIAMETER} viewBox="0 0 22 22">
      <Line x1={6.5} y1={6.5} x2={15.5} y2={15.5} stroke={REMOVE_MARK_COLOR} strokeWidth={1.75} strokeLinecap="round" />
      <Line x1={15.5} y1={6.5} x2={6.5} y2={15.5} stroke={REMOVE_MARK_COLOR} strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}

/** 编辑页一行三格。正方形 cover，圆角 12，间距 8。字号大于 1.3，或按钮行窄于 96，前移/后移上下排。 */
export function DraftThumbs({
  images,
  width,
  ink,
  revision,
  addDisabled,
  onMove,
  onRemove,
  onAdd,
}: {
  images: readonly { path?: string; pending?: boolean; id?: string }[];
  width: number;
  ink: string;
  /** 只改显示地址。删除和排序仍用 images 里的原路径。 */
  revision?: number | string | null;
  /** 还有图在处理时，添加格留着但不能点。 */
  addDisabled?: boolean;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}) {
  const { palette } = useTheme();
  const cell = width > 0 ? Math.floor((width - EDIT_IMAGE_GAP * 2) / 3) : 0;
  const frame = editThumbFrame(cell);
  const fontScale = useFontScale();
  const axis = editMoveAxis(fontScale, cell);
  const moveStyle = editMoveButtonStyle(axis);
  const showAddLabel = addTileShowsLabel(fontScale, cell);
  const thumbs = images.map((image, index) => {
        const path = image.path ?? '';
        const pending = Boolean(image.pending);
        const actions = draftImageActions(index, images.length);
        const order = index + 1;
        const side = cell > 0 ? cell : undefined;
        const shellStyle = { width: frame.width, marginHorizontal: frame.marginHorizontal };
        const picture = (
            <View style={{ marginHorizontal: EDIT_IMAGE_GAP / 2 }}>
              {pending ? (
                <View
                  accessible
                  accessibilityLabel="正在添加图片"
                  accessibilityState={{ busy: true }}
                  style={{
                    width: side ?? '100%',
                    height: side,
                    aspectRatio: side ? undefined : 1,
                    borderRadius: IMAGE_DISPLAY_RADIUS_DP,
                    backgroundColor: palette.imgMat,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <ActivityIndicator color={palette.text2} size={20} />
                </View>
              ) : cell > 0 ? (
                <ImageFrame uri={withImageRevision(imageDisplayUri(path), revision)} width={cell} height={cell} radius={IMAGE_DISPLAY_RADIUS_DP} />
              ) : (
                <View style={{ width: '100%', aspectRatio: 1, borderRadius: IMAGE_DISPLAY_RADIUS_DP }} />
              )}
              {pending ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`删除第 ${order} 张图片`}
                onPress={() => onRemove(index)}
                style={{ position: 'absolute', top: BADGE_SHIFT, right: BADGE_SHIFT, width: REMOVE_BADGE_HIT, height: REMOVE_BADGE_HIT, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: REMOVE_BADGE_DIAMETER, height: REMOVE_BADGE_DIAMETER, borderRadius: REMOVE_BADGE_DIAMETER / 2, backgroundColor: REMOVE_BADGE_BACKGROUND, alignItems: 'center', justifyContent: 'center' }}>
                  <RemoveMark />
                </View>
              </Pressable>
              )}
            </View>
        );
        const moves = pending || !(actions.earlier || actions.later) ? null : (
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
        );
        // 已经写好的图仍只用路径当 key。处理中的格子还没有路径，用槽位 id。
        return pending ? <View key={image.id ?? 'pending'} style={shellStyle}>{picture}{moves}</View> : <View key={path} style={shellStyle}>{picture}{moves}</View>;
      });
  const add =
    images.length < IMAGE_MAX_PER_RECORD ? (
      <View key="add-image" style={{ width: frame.width, marginHorizontal: frame.marginHorizontal }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="添加图片"
            accessibilityState={{ disabled: Boolean(addDisabled) }}
            disabled={Boolean(addDisabled)}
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
              gap: ADD_TILE_GAP,
              overflow: 'hidden',
            })}>
            <Icon name="image" size={ADD_TILE_ICON} color={palette.text} />
            {showAddLabel ? (
              <Text numberOfLines={1} maxFontSizeMultiplier={ADD_TILE_FONT_CAP} style={{ color: palette.text, fontSize: ADD_TILE_FONT, lineHeight: ADD_TILE_LINE }}>
                {ADD_TILE_LABEL}
              </Text>
            ) : null}
          </Pressable>
        </View>
    ) : null;
  return (
    <View style={{ flexDirection: 'row', gap: EDIT_IMAGE_GAP }}>
      {add ? [...thumbs, add] : thumbs}
    </View>
  );
}
