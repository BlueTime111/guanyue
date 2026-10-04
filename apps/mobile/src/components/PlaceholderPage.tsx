import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Screen, TopBar } from '@/components/Screen';
import { useTheme } from '@/theme/Theme';

export function PlaceholderPage({
  title,
  subtitle,
  back,
  children,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  children?: ReactNode;
}) {
  const { palette } = useTheme();
  return (
    <Screen>
      {back ? <TopBar title={title} onBack={() => router.back()} /> : null}
      <View style={{ paddingHorizontal: 24, paddingTop: back ? 12 : 28 }}>
        {back ? null : (
          <Text style={{ fontSize: 29, lineHeight: 38, fontWeight: '700', color: palette.text }}>{title}</Text>
        )}
        {subtitle ? (
          <Text style={{ marginTop: 6, fontSize: 14, lineHeight: 20, color: palette.text2 }}>{subtitle}</Text>
        ) : null}
        <Text style={{ marginTop: 20, fontSize: 14, lineHeight: 22, color: palette.text3 }}>页面骨架已接上。</Text>
        {children}
      </View>
    </Screen>
  );
}
