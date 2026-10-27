import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Modal, Pressable, ScrollView, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { isDuplicateErrorToast } from '@/ui/reentry';
import { useSerif } from '@/theme/font';
import { useFirstLineIconOffset, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import type { Palette } from '@/theme/palette';

type ToastInput = { message: string; detail?: string; tone: 'ok' | 'err'; durationMs?: number };

const ToastContext = createContext<(toast: ToastInput) => void>(() => {});

export function useToast(): (toast: ToastInput) => void {
  return useContext(ToastContext);
}

export function ToastProvider({ children, bottom }: { children: ReactNode; bottom?: number }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastInput | null>(null);
  const visible = useRef<ToastInput | null>(null);
  const messageType = useType(15, 20);
  const detailType = useType(12, 16);
  const show = useCallback((next: ToastInput) => {
    if (isDuplicateErrorToast(visible.current, next)) return;
    visible.current = next;
    setToast(next);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      visible.current = null;
      setToast(null);
    }, toast.durationMs ?? 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            bottom: bottom ?? Math.max(insets.bottom, 12) + 24,
            minHeight: 56,
            borderRadius: 14,
            backgroundColor: palette.surface3,
            paddingVertical: 10,
            paddingHorizontal: 14,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            elevation: 12,
          }}>
          <Icon name={toast.tone === 'ok' ? 'check' : 'alert'} size={20} color={toast.tone === 'ok' ? palette.toastOk : palette.toastErr} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.toastFg, fontSize: messageType.fontSize, lineHeight: messageType.lineHeight, fontWeight: '600' }}>
              {toast.message}
            </Text>
            {toast.detail ? (
              <Text numberOfLines={1} style={{ color: palette.toastFg2, fontSize: detailType.fontSize, lineHeight: detailType.lineHeight }}>
                {toast.detail}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function PrimaryButton({
  label,
  icon,
  onPress,
  busy,
  busyLabel,
  a11yBusyLabel,
  danger,
  disabled,
  compact,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  busy?: boolean;
  /** 加载中显示这段文字，读屏也念它。目前只有「正在保存…」和「正在恢复…」。 */
  busyLabel?: string;
  /** 加载中不显示文字，只给读屏。删除确认用「正在删除」。 */
  a11yBusyLabel?: string;
  danger?: boolean;
  disabled?: boolean;
  /** 确认框按钮高 44。页面主按钮保持 52。 */
  compact?: boolean;
}) {
  const { palette } = useTheme();
  const largeType = useType(16, 22);
  const mediumType = useType(15, 20);
  const type = compact ? mediumType : largeType;
  const locked = Boolean(busy || disabled);
  const minHeight = compact ? 44 : 52;
  const ink = disabled ? palette.text4 : danger ? palette.dangerInk : palette.accentInk;
  const showBusyText = Boolean(busy && busyLabel);
  const spoken = busy ? busyLabel ?? a11yBusyLabel ?? label : label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: Boolean(busy), disabled: locked }}
      accessibilityLabel={spoken}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight,
        borderRadius: 14,
        paddingHorizontal: compact ? 18 : 16,
        backgroundColor: disabled ? palette.surfaceDisabled : danger ? (pressed ? palette.dangerPress : palette.danger) : pressed ? palette.accentPress : palette.accent,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 6,
        transform: [{ scale: pressed && !locked ? 0.96 : 1 }],
      })}>
      {busy && !showBusyText ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={ink} size={20} />
        </View>
      ) : null}
      {showBusyText ? <ActivityIndicator color={ink} size={20} /> : null}
      {icon && !showBusyText ? <Icon name={icon} size={20} color={ink} style={busy ? { opacity: 0 } : undefined} /> : null}
      <Text
        style={{
          flexShrink: 1,
          opacity: busy && !showBusyText ? 0 : 1,
          color: ink,
          fontSize: type.fontSize,
          lineHeight: showBusyText ? undefined : type.lineHeight,
          fontWeight: '700',
          textAlign: 'center',
          textAlignVertical: 'center',
          includeFontPadding: false,
        }}>
        {showBusyText ? busyLabel : label}
      </Text>
    </Pressable>
  );
}

export function QuietButton({
  label,
  onPress,
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const { palette } = useTheme();
  const type = useType(15, 20);
  const locked = Boolean(disabled || busy);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: Boolean(busy), disabled: locked }}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        borderRadius: 14,
        paddingHorizontal: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? palette.surfacePressed : palette.surface2,
      })}>
      <Text style={{ flexShrink: 1, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false, color: disabled ? palette.text4 : palette.text, fontSize: type.fontSize, lineHeight: type.lineHeight, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Dialog({
  visible,
  title,
  body,
  icon,
  iconColor,
  children,
  cancelLabel,
  confirmLabel,
  danger,
  busy,
  busyLabel,
  a11yBusyLabel,
  onCancel,
  onConfirm,
  onBackdrop,
  backdropCloses = true,
  iconTone,
  inset = 36,
}: {
  visible: boolean;
  title: string;
  body?: string;
  icon?: IconName;
  /** 图标本身的颜色。游戏类型传 palette.game。 */
  iconColor?: string;
  /** 图标块配色。不传时跟着确认按钮：危险确认用 danger，否则中性。 */
  iconTone?: 'neutral' | 'danger';
  children?: ReactNode;
  cancelLabel?: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  /** 传给确认按钮：加载中显示这段文字。恢复备份用「正在恢复…」。 */
  busyLabel?: string;
  /** 传给确认按钮：加载中不显示，只给读屏。删除确认用「正在删除」。 */
  a11yBusyLabel?: string;
  onCancel?: () => void;
  onConfirm: () => void;
  onBackdrop?: () => void;
  backdropCloses?: boolean;
  /** 左右外边距。SPEC §2.10 一般是 36，恢复备份确认是 28。 */
  inset?: number;
}) {
  const { palette } = useTheme();
  const titleType = useType(17, 24);
  const bodyType = useType(13.5, 21);
  const tone = iconTone ?? (danger ? 'danger' : 'neutral');
  const iconBg = tone === 'danger' ? palette.dangerSoft : palette.surface2;
  const iconFg = iconColor ?? (tone === 'danger' ? palette.danger : palette.text2);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (backdropCloses) (onBackdrop ?? onCancel)?.();
      return true;
    });
    return () => sub.remove();
  }, [visible, busy, backdropCloses, onCancel, onBackdrop]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!busy && backdropCloses) (onBackdrop ?? onCancel)?.(); }}>
      <Pressable
        accessibilityViewIsModal
        onPress={() => { if (!busy && backdropCloses) (onBackdrop ?? onCancel)?.(); }}
        style={{ flex: 1, backgroundColor: palette.scrim, alignItems: 'center', justifyContent: 'center', paddingHorizontal: inset }}>
        <Pressable
          onPress={() => {}}
          style={{ width: '100%', maxWidth: 360, borderRadius: 20, backgroundColor: palette.surface, paddingHorizontal: 18, paddingTop: 22, paddingBottom: 18 }}>
          {icon ? (
            <View style={{ alignSelf: 'center', width: 44, height: 44, borderRadius: 12, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
              <Icon name={icon} size={22} color={iconFg} />
            </View>
          ) : null}
          <Text accessibilityRole="header" style={{ textAlign: 'center', color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700' }}>
            {title}
          </Text>
          {body ? <Text style={{ marginTop: 8, textAlign: 'center', color: palette.text2, fontSize: bodyType.fontSize, lineHeight: bodyType.lineHeight }}>{body}</Text> : null}
          {children}
          <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 18 }}>
            {cancelLabel && onCancel ? (
              <View style={{ flex: 1 }}>
                <QuietButton label={cancelLabel} onPress={onCancel} disabled={busy} busy={busy} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <PrimaryButton compact label={confirmLabel} danger={danger} busy={busy} busyLabel={busyLabel} a11yBusyLabel={a11yBusyLabel} onPress={onConfirm} />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function Sheet({
  visible,
  title,
  onClose,
  scroll = false,
  children,
}: {
  visible: boolean;
  title?: string;
  onClose: () => void;
  /** 选项多的时候面板最高占屏幕 70%，里面滚动。 */
  scroll?: boolean;
  children: ReactNode;
}) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const titleType = useType(17, 24);
  const screen = useWindowDimensions();
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: palette.scrim, justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: palette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 24), maxHeight: scroll ? Math.round(screen.height * 0.7) : undefined }}>
          <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: palette.track, marginBottom: 14 }} />
          {title ? <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700', marginBottom: 8 }}>{title}</Text> : null}
          {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView> : children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** 排序、筛选的单选行：16/24，圈 20 对齐第一行文字。 */
export function RadioRow({
  label,
  hint,
  selected,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const type = useType(16, 24);
  const hintType = useType(12, 16);
  const { offset: markOffset, onTextLayout, generation } = useFirstLineIconOffset(24, 20);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ minHeight: 52, paddingVertical: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, marginTop: markOffset, borderWidth: selected ? 6 : 2, borderColor: selected ? palette.accent : palette.track }} />
      <View style={{ flex: 1 }}>
        <Text key={generation} onTextLayout={onTextLayout} style={{ color: selected ? palette.accent : palette.text, fontSize: type.fontSize, lineHeight: type.lineHeight, fontWeight: selected ? '600' : '400' }}>{label}</Text>
        {hint ? <Text style={{ color: palette.text3, fontSize: hintType.fontSize, lineHeight: hintType.lineHeight }}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

function ActionSheetRow({
  item,
  index,
  rowType,
  px,
  onClose,
}: {
  item: MenuItem;
  index: number;
  rowType: { fontSize: number; lineHeight?: number };
  px: (size: number) => number;
  onClose: () => void;
}) {
  const { palette } = useTheme();
  const { offset, onTextLayout, generation } = useFirstLineIconOffset(24, 18);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        onClose();
        item.onPress();
      }}
      style={({ pressed }) => ({
        minHeight: 52,
        paddingVertical: 14,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
        borderTopWidth: index === 0 ? 0 : 1,
        borderTopColor: palette.lineRow,
        backgroundColor: pressed ? palette.surfacePressed : 'transparent',
      })}>
      {item.icon ? <Icon name={item.icon} size={18} color={item.iconColor ?? (item.danger ? palette.danger : palette.text)} style={{ marginTop: offset }} /> : <View style={{ width: px(18) }} />}
      <Text key={generation} onTextLayout={onTextLayout} style={{ flex: 1, color: item.danger ? palette.danger : palette.text, fontSize: rowType.fontSize, lineHeight: rowType.lineHeight, fontWeight: '600' }}>
        {item.label}
      </Text>
    </Pressable>
  );
}

export function ActionSheet({
  visible,
  caption,
  captionSerif,
  onClose,
  items,
}: {
  visible: boolean;
  caption: string;
  captionSerif?: boolean;
  onClose: () => void;
  items: MenuItem[];
}) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const serif = useSerif();
  const captionType = useType(13, 18);
  const rowType = useType(15, 24);
  const px = usePx();
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: palette.scrim, justifyContent: 'flex-end' }}>
        <Pressable
          onPress={() => {}}
          style={{
            backgroundColor: palette.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: 8,
            paddingHorizontal: 8,
            paddingBottom: Math.max(insets.bottom, 16),
            elevation: 16,
          }}>
          <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: palette.track, marginBottom: 14 }} />
          <Text
            style={{
              textAlign: 'center',
              color: palette.text3,
              fontFamily: captionSerif ? serif : undefined,
              fontSize: captionType.fontSize,
              lineHeight: captionType.lineHeight,
              marginBottom: 6,
              paddingHorizontal: 16,
            }}>
            {caption}
          </Text>
          {items.map((item, index) => (
            <ActionSheetRow key={item.label} item={item} index={index} rowType={rowType} px={px} onClose={onClose} />
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export interface MenuItem {
  label: string;
  icon?: IconName;
  /** 不传时危险用 danger，选中用 accent，其余用正文色。 */
  iconColor?: string;
  danger?: boolean;
  selected?: boolean;
  onPress: () => void;
}

type MenuAnchor = { x: number; y: number; width: number; height: number };

/** 下拉：放在触发框下沿再往下 4，下方放不下就翻到上沿再往上 4。更多：始终贴在按钮下沿再往下 4、靠右 16。量不到时用 insets.top + 52。 */
function placeAnchoredMenu(
  anchor: MenuAnchor | null,
  itemCount: number,
  contentHeight: number,
  windowHeight: number,
  insets: { top: number; bottom: number },
  pin: 'anchor' | 'end',
  limitY?: number,
): { top: number; maxHeight: number } {
  const margin = 16;
  const gap = 4;
  // 不传 limitY 时仍是屏幕底减安全区（首页「更多」）。作品页传入键盘上沿和按钮上沿里更高的那条。
  const bottomEdge = limitY ?? windowHeight - insets.bottom;
  const screenMax = Math.max(48, bottomEdge - insets.top - margin * 2);
  const measured = anchor != null && anchor.width > 0 && anchor.height > 0;
  const needed = Math.max(48, contentHeight > 0 ? contentHeight : itemCount * 48 + 12);
  const belowTop = measured ? anchor.y + anchor.height + gap : insets.top + 52;
  if (!measured) return { top: belowTop, maxHeight: screenMax };
  const spaceBelow = bottomEdge - margin - belowTop;
  const downward = { top: belowTop, maxHeight: Math.max(48, Math.min(screenMax, spaceBelow)) };
  if (pin === 'end') return downward;
  const spaceAbove = anchor.y - gap - (insets.top + margin);
  const want = Math.min(needed, screenMax);
  if (spaceBelow < want && spaceAbove > spaceBelow && spaceAbove > 0) {
    const maxHeight = Math.max(0, Math.min(want, spaceAbove, screenMax));
    return { top: anchor.y - gap - maxHeight, maxHeight };
  }
  return downward;
}

function AnchoredMenuRow({
  item,
  type,
  onClose,
}: {
  item: MenuItem;
  type: { fontSize: number; lineHeight?: number };
  onClose: () => void;
}) {
  const { palette } = useTheme();
  // 文字上边距固定 2。图标再从第一行文字顶部偏移；Android 首帧用倍数公式，onTextLayout 之后改用实测行高。
  const labelTop = 2;
  const { offset, onTextLayout, generation } = useFirstLineIconOffset(20, 18);
  const iconOffset = labelTop + offset;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        onClose();
        item.onPress();
      }}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingVertical: 12,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        backgroundColor: pressed ? palette.surfacePressed : 'transparent',
      })}>
      {item.icon ? <Icon name={item.icon} size={18} color={item.iconColor ?? (item.danger ? palette.danger : item.selected ? palette.accent : palette.text)} style={{ marginTop: iconOffset }} /> : null}
      <Text key={generation} onTextLayout={onTextLayout} style={{ flex: 1, marginTop: labelTop, color: item.danger ? palette.danger : item.selected ? palette.accent : palette.text, fontSize: type.fontSize, lineHeight: type.lineHeight, fontWeight: item.selected ? '600' : '400' }}>
        {item.label}
      </Text>
      {item.selected ? <Icon name="check" size={18} color={palette.accent} style={{ marginTop: iconOffset }} /> : null}
    </Pressable>
  );
}

export function AnchoredMenu({
  visible,
  anchor,
  onClose,
  items,
  pin = 'anchor',
  limitY,
}: {
  visible: boolean;
  anchor: MenuAnchor | null;
  onClose: () => void;
  items: MenuItem[];
  /** anchor：跟触发框左对齐、同宽，放不下可上翻。end：「更多」贴在按钮下沿再往下 4、靠右 16。 */
  pin?: 'anchor' | 'end';
  /** 菜单底边不能超过这条线。作品页传键盘上沿和按钮上沿里更高的那条。 */
  limitY?: number;
}) {
  const { palette, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const type = useType(15, 20);
  const [contentHeight, setContentHeight] = useState(0);
  useEffect(() => {
    setContentHeight(0);
  }, [visible, items.length, anchor?.x, anchor?.y, anchor?.width, anchor?.height]);
  const placed = placeAnchoredMenu(anchor, items.length, contentHeight, window.height, insets, pin, limitY);
  const frame =
    pin === 'end'
      ? { position: 'absolute' as const, top: placed.top, right: 16, minWidth: 176, maxHeight: placed.maxHeight }
      : { position: 'absolute' as const, top: placed.top, left: anchor?.x ?? 16, width: anchor?.width, maxHeight: placed.maxHeight };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1 }}>
        <View
          style={{
            ...frame,
            borderRadius: 14,
            backgroundColor: scheme === 'dark' ? palette.surface2 : palette.surface,
            paddingVertical: 6,
            elevation: 8,
            borderWidth: 1,
            borderColor: palette.cardLine,
          }}>
          <ScrollView style={{ maxHeight: Math.max(0, placed.maxHeight - 12) }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            <View
              onLayout={(event) => {
                const next = Math.ceil(event.nativeEvent.layout.height + 12);
                setContentHeight((prev) => (prev === next ? prev : next));
              }}>
              {items.map((item) => (
                <AnchoredMenuRow key={item.label} item={item} type={type} onClose={onClose} />
              ))}
            </View>
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}

export function useAnchor() {
  const ref = useRef<View>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const [open, setOpen] = useState(false);
  const measure = () => {
    const node = ref.current;
    if (!node?.measureInWindow) {
      setAnchor(null);
      setOpen(true);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) setAnchor({ x, y, width, height });
      else setAnchor(null);
      setOpen(true);
    });
  };
  return { ref, anchor, open, setOpen, setAnchor, measure };
}

export function Chip({
  label,
  selected,
  onPress,
  numberOfLines,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** 筛选栏传 1。别的 Chip 不传，大字号可以换行，不出现省略号。 */
  numberOfLines?: number;
}) {
  const { palette } = useTheme();
  const type = useType(14, 20);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={{ top: 7, bottom: 7 }}
      style={{
        height: 34,
        paddingHorizontal: 14,
        borderRadius: 17,
        borderWidth: 1,
        borderStyle: selected ? 'solid' : 'dashed',
        borderColor: selected ? palette.accent : palette.track,
        backgroundColor: selected ? palette.accent : palette.surface,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text numberOfLines={numberOfLines} style={{ color: selected ? palette.accentInk : palette.text2, fontSize: type.fontSize, fontWeight: selected ? '600' : '500' }}>{label}</Text>
    </Pressable>
  );
}

export function FieldError({ message }: { message: string }) {
  const { palette } = useTheme();
  const type = useType(12, 17);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
      <Icon name="alert" size={13} color={palette.danger} />
      <Text style={{ color: palette.danger, fontSize: type.fontSize, lineHeight: type.lineHeight, fontWeight: '500' }}>{message}</Text>
    </View>
  );
}

export function cardShadow(palette: Palette, scheme: 'light' | 'dark'): StyleProp<ViewStyle> {
  return {
    borderWidth: 1,
    borderColor: palette.cardLine,
    backgroundColor: palette.card,
    elevation: scheme === 'dark' ? 2 : 1,
  };
}
