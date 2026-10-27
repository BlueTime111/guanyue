import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { Text, View } from 'react-native';

import { seedShowcase } from '@/dev/seed';
import { useTheme } from '@/theme/Theme';

/** 调试包里准备分类截图数据。正式包打开后直接回到首页，不写入。 */
export default function Vc18SeedScreen() {
  const db = useSQLiteContext();
  const { palette } = useTheme();
  useEffect(() => {
    if (!__DEV__) {
      router.replace('/');
      return;
    }
    let cancel = false;
    seedShowcase(db).then(() => {
      if (!cancel) router.replace('/');
    });
    return () => {
      cancel = true;
    };
  }, [db]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.bg }}>
      <Text style={{ color: palette.text }}>正在准备示例…</Text>
    </View>
  );
}
