import '../global.css';

import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Component, Suspense, useEffect, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomNav } from '@/components/BottomNav';
import { initDatabase } from '@/db/migrate';
import { usePhoneTimeZone } from '@/hooks/usePhoneTimeZone';
import { ThemeProvider, useTheme } from '@/theme/Theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    GySerif: require('../../assets/fonts/NotoSerifSC-Regular.otf'),
  });
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DbErrorBoundary>
          <Suspense fallback={<Boot label="正在打开观阅…" />}>
            <SQLiteProvider databaseName="guanyue.db" onInit={initDatabase} useSuspense>
              <Ready>
                <Chrome />
              </Ready>
            </SQLiteProvider>
          </Suspense>
        </DbErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Chrome() {
  usePhoneTimeZone();
  const { scheme, palette } = useTheme();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
        }}
      />
      <BottomNav />
    </>
  );
}

function Ready({ children }: { children: ReactNode }) {
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  return children;
}

function Boot({ label }: { label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F4EE', paddingHorizontal: 24 }}>
      <Text style={{ fontSize: 14, color: '#5E5A50' }}>{label}</Text>
    </View>
  );
}

class DbErrorBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }

  render() {
    if (this.state.message) {
      const migration = this.state.message.includes('数据升级失败');
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F4EE', paddingHorizontal: 24 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: '#232E28' }}>
            {migration ? '数据升级失败' : '本地数据库打不开'}
          </Text>
          <Text style={{ marginTop: 8, textAlign: 'center', fontSize: 14, lineHeight: 20, color: '#5E5A50' }}>
            {migration ? '请勿卸载 App，并联系开发者' : this.state.message}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}
