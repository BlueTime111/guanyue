import Constants from 'expo-constants';
import { Text, View } from 'react-native';

import { PlaceholderPage } from '@/components/PlaceholderPage';
import { OPEN_SOURCE_NOTICES } from '@/legal/notices';
import { useTheme } from '@/theme/Theme';

export default function SettingsScreen() {
  const { palette } = useTheme();
  const version = Constants.expoConfig?.version ?? '0.1.0';
  return (
    <PlaceholderPage title="数据与备份" subtitle="你的记录，由你保管。" back>
      <View
        accessibilityRole="text"
        style={{ marginTop: 28, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 14, color: palette.text }}>关于 · 观阅</Text>
        <Text style={{ fontSize: 14, color: palette.text2 }}>版本 {version}</Text>
      </View>
      <Text style={{ marginTop: 28, fontSize: 13, fontWeight: '700', letterSpacing: 1, color: palette.accent }}>开源声明</Text>
      {OPEN_SOURCE_NOTICES.map((notice) => (
        <View key={notice.name} style={{ marginTop: 12 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: palette.text }}>
            {notice.name} · {notice.license}
          </Text>
          <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 18, color: palette.text2 }}>{notice.summary}</Text>
          <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, color: palette.text3 }}>{notice.path}</Text>
        </View>
      ))}
    </PlaceholderPage>
  );
}
