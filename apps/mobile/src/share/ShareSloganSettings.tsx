import { DEFAULT_SHARE_SLOGAN, SHARE_SLOGAN_MAX_WIDTH, clampSloganInput, saveSlogan, sloganWidth } from '@guanyue/shared';
import { Pressable, Text, TextInput, View } from 'react-native';

import { usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';

/** 设置页「分享落款」。预览跟系统字号走，分享图本身不跟。 */
export function ShareSloganSettings({
  saved,
  open,
  draft,
  onOpen,
  onDraft,
  onReset,
}: {
  saved: string;
  open: boolean;
  draft: string;
  onOpen: () => void;
  onDraft: (value: string) => void;
  onReset: () => void;
}) {
  const { palette } = useTheme();
  const px = usePx();
  const labelType = useType(15, 22);
  const valueType = useType(13, 18);
  const inputType = useType(16, 24);
  const previewType = useType(13, 18);
  const previewSlogan = saveSlogan(draft);
  const shownWidth = Math.ceil(sloganWidth(draft));
  const isDefault = saveSlogan(draft) === DEFAULT_SHARE_SLOGAN;
  return (
    <View style={{ marginBottom: 24 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? '分享落款' : (saved ? `分享落款，${saved}` : '分享落款，无')}
        onPress={onOpen}
        style={({ pressed }) => ({
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          backgroundColor: pressed ? palette.surfacePressed : 'transparent',
        })}>
        <Text style={{ color: palette.text, fontSize: labelType.fontSize, lineHeight: labelType.lineHeight }}>分享落款</Text>
        {open ? null : (
          <Text style={{ flexShrink: 1, color: palette.text2, fontSize: valueType.fontSize, lineHeight: valueType.lineHeight }}>{saved || '无'}</Text>
        )}
      </Pressable>
      {open ? (
        <View style={{ marginTop: 4 }}>
          <View testID="slogan-editor-row" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextInput
                accessibilityLabel="分享落款"
                value={draft}
                onChangeText={(value) => onDraft(clampSloganInput(value))}
                multiline={false}
                autoCorrect={false}
                style={{
                  minHeight: 52,
                  borderWidth: 1,
                  borderColor: palette.cardLine,
                  borderRadius: 10,
                  backgroundColor: palette.card,
                  color: palette.text,
                  fontSize: inputType.fontSize,
                  lineHeight: inputType.lineHeight,
                  paddingHorizontal: 12,
                  paddingTop: 8,
                  paddingBottom: 22,
                }}
              />
              <Text
                testID="slogan-count"
                style={{
                  position: 'absolute',
                  right: 10,
                  bottom: 6,
                  color: palette.text3,
                  fontSize: px(12),
                  lineHeight: px(16),
                }}>
                {`${shownWidth}/${SHARE_SLOGAN_MAX_WIDTH}`}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="恢复默认"
              accessibilityState={{ disabled: isDefault }}
              disabled={isDefault}
              onPress={onReset}
              style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={{ color: isDefault ? palette.text4 : palette.accent, fontSize: px(15), fontWeight: '600' }}>恢复默认</Text>
            </Pressable>
          </View>
          <Text testID="slogan-preview" style={{ marginTop: 8, color: palette.text2, fontSize: previewType.fontSize, lineHeight: previewType.lineHeight }}>
            {`分享图上显示：回首${previewSlogan ? ` · ${previewSlogan}` : ''}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
