import { DEFAULT_SHARE_SLOGAN, SHARE_SLOGAN_MAX_WIDTH, nextSloganDraft, saveSlogan, sloganInputIsComposing, sloganWidth } from '@guanyue/shared';
import { useEffect, useRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';

/**
 * 设置页「分享落款」。预览跟系统字号走，分享图本身不跟。
 *
 * RN 0.86 的 Android TextInput 没有 composition 事件，onChange 只有 text / eventCount / target。
 * 受控 value 一旦比原生缓冲短，搜狗和讯飞会丢掉正在输入的拼音。
 * onChangeText 因此只做两件事：没超宽就收下；逐字超出就退回上一份，绝不写回截断后的更短字符串。
 * 一次粘进超长文本才截到 8。新增的是 1 到 8 个 ASCII 字母、并且已经超宽或正在替换旧字时，
 * 当成拼音组合，value 跟原生缓冲保持一致，等失焦或提交再判定。
 * 若退回的字符串和当前 state 相同，React 不会重绘，原生文字可能停在被拒绝的那一拍，这时用 setNativeProps 拉回去。
 */
export function ShareSloganSettings({
  saved,
  open,
  draft,
  onOpen,
  onDraft,
  onCommit,
  onReset,
  commitRef,
}: {
  saved: string;
  open: boolean;
  draft: string;
  onOpen: () => void;
  onDraft: (value: string) => void;
  onCommit?: (value: string) => void;
  onReset: () => void;
  /** 设置页卸载时调用，和失焦、提交走同一个 finish。 */
  commitRef?: { current: (() => void) | null };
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
  const inputRef = useRef<TextInput>(null);
  const committedRef = useRef(draft);
  const echoRef = useRef(draft);
  const latestRef = useRef(draft);
  const composingRef = useRef(false);
  const pendingCompose = useRef<boolean | undefined>(undefined);
  latestRef.current = draft;

  useEffect(() => {
    if (draft === echoRef.current) return;
    committedRef.current = draft;
    echoRef.current = draft;
    latestRef.current = draft;
    composingRef.current = false;
  }, [draft]);

  function push(next: string, incoming: string) {
    echoRef.current = next;
    latestRef.current = next;
    onDraft(next);
    if (next !== incoming) inputRef.current?.setNativeProps?.({ text: next });
  }

  function applyIncoming(incoming: string, composingFlag = false) {
    const base = committedRef.current;
    const composing = composingFlag || sloganInputIsComposing(base, incoming);
    composingRef.current = composing;
    if (composing) {
      push(nextSloganDraft(base, incoming, { composing: true }), incoming);
      return;
    }
    const next = nextSloganDraft(base, incoming);
    committedRef.current = next;
    push(next, incoming);
  }

  function finish() {
    const wasComposing = composingRef.current;
    composingRef.current = false;
    const next = wasComposing ? committedRef.current : nextSloganDraft(committedRef.current, latestRef.current);
    committedRef.current = next;
    if (next !== latestRef.current) push(next, latestRef.current);
    onCommit?.(next);
  }

  if (commitRef) commitRef.current = finish;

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
                ref={inputRef}
                accessibilityLabel="分享落款"
                value={draft}
                onChange={(event) => {
                  const flag = (event.nativeEvent as { isComposing?: boolean }).isComposing;
                  if (typeof flag === 'boolean') pendingCompose.current = flag;
                }}
                onChangeText={(value) => {
                  const flag = pendingCompose.current === true;
                  pendingCompose.current = undefined;
                  applyIncoming(value, flag);
                }}
                onBlur={finish}
                onSubmitEditing={finish}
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
