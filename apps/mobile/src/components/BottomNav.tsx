import { TAB_ROW_BASE, structuralSize } from '@guanyue/shared';
import { router, usePathname } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { useFontScale, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';

const TABS = [
  { href: '/' as const, label: '作品', icon: 'book' as const },
  { href: '/timeline' as const, label: '时间线', icon: 'history' as const },
];

export function BottomNav() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const fontScale = useFontScale();
  const labelType = useType(11, 16);
  if (pathname !== '/' && pathname !== '/timeline') return null;

  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: Math.max(insets.bottom, structuralSize(12, fontScale)),
        paddingTop: structuralSize(8, fontScale),
        minHeight: structuralSize(TAB_ROW_BASE, fontScale) + Math.max(insets.bottom, structuralSize(12, fontScale)),
        flexDirection: 'row',
        backgroundColor: palette.bg,
        borderTopWidth: 1,
        borderTopColor: palette.line,
      }}>
      {TABS.map((tab) => {
        const selected = pathname === tab.href;
        const color = selected ? palette.accent : palette.tabIdle;
        return (
          <Pressable
            key={tab.href}
            onPress={() => {
              if (!selected) router.replace(tab.href);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 48,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}>
            <View style={{ width: 56, height: 30, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={tab.icon} size={22} color={color} />
            </View>
            <Text style={{ marginTop: 2, fontSize: labelType.fontSize, lineHeight: labelType.lineHeight, fontWeight: selected ? '700' : '500', color }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
