import { clampSloganInput, saveSlogan } from '@guanyue/shared';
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
  const previewType = useType(15, 22);
  const previewSlogan = saveSlogan(draft);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `分享落款，${saved}` : '分享落款，无'}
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
        <Text style={{ flexShrink: 1, color: palette.text2, fontSize: valueType.fontSize, lineHeight: valueType.lineHeight }}>{saved || '无'}</Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: 4, marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              accessibilityLabel="分享落款"
              value={draft}
              onChangeText={(value) => onDraft(clampSloganInput(value))}
              multiline={false}
              autoCorrect={false}
              style={{
                flex: 1,
                minHeight: 44,
                borderWidth: 1,
                borderColor: palette.cardLine,
                borderRadius: 10,
                backgroundColor: palette.card,
                color: palette.text,
                fontSize: px(16),
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="恢复默认" onPress={onReset} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={{ color: palette.accent, fontSize: px(15), fontWeight: '600' }}>恢复默认</Text>
            </Pressable>
          </View>
          <Text testID="slogan-preview" style={{ marginTop: 8, color: palette.shareBrand, fontSize: previewType.fontSize, lineHeight: previewType.lineHeight }}>
            <Text style={{ fontWeight: '500' }}>回首</Text>
            {previewSlogan ? <Text style={{ fontWeight: '400' }}>{` · ${previewSlogan}`}</Text> : null}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
