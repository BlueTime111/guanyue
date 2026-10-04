import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/Theme';

export function Screen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      {children}
    </View>
  );
}

export function TopBar({
  title,
  onBack,
}: {
  title: string;
  onBack?: () => void;
}) {
  const { palette } = useTheme();
  return (
    <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
      <View style={{ width: 64 }}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="返回"
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="chevron-back" size={22} color={palette.accent} />
          </Pressable>
        ) : null}
      </View>
      <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, lineHeight: 24, fontWeight: '700', color: palette.text }} numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: 64 }} />
    </View>
  );
}
