import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { PlaceholderPage } from '@/components/PlaceholderPage';
import { useTheme } from '@/theme/Theme';

export default function WorksScreen() {
  const { palette } = useTheme();
  return (
    <PlaceholderPage title="我的作品" subtitle="每一个故事，都留一点痕迹。">
      <Pressable
        onPress={() => router.push('/work/new')}
        accessibilityRole="button"
        accessibilityLabel="添加作品"
        style={{ marginTop: 24, minHeight: 52, borderRadius: 14, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: palette.accentInk, fontSize: 16, fontWeight: '700' }}>添加作品</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/dev/tickets')} accessibilityRole="button" style={{ marginTop: 16, minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color: palette.accent, fontSize: 14 }}>票根示意</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color: palette.accent, fontSize: 14 }}>数据与备份</Text>
      </Pressable>
    </PlaceholderPage>
  );
}
