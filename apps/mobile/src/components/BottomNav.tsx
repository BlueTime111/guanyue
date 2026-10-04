import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/Theme';

const TABS = [
  { href: '/' as const, label: '作品', icon: 'book-outline' as const },
  { href: '/timeline' as const, label: '时间线', icon: 'time-outline' as const },
];

export function BottomNav() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  if (pathname !== '/' && pathname !== '/timeline') return null;

  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: Math.max(insets.bottom, 12),
        paddingTop: 8,
        flexDirection: 'row',
        backgroundColor: palette.bg,
        borderTopWidth: 1,
        borderTopColor: palette.line,
      }}>
      {TABS.map((tab) => {
        const selected = pathname === tab.href;
        const color = selected ? palette.accent : palette.text2;
        return (
          <Pressable
            key={tab.href}
            onPress={() => {
              if (!selected) router.replace(tab.href);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={tab.icon} size={22} color={color} />
            <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 16, fontWeight: selected ? '700' : '500', color }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
