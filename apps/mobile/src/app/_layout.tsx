import '../global.css';

import { Stack } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomNav } from '@/components/BottomNav';
import { ToastProvider } from '@/components/ui';
import { initDatabase } from '@/db/migrate';
import { seedShowcase } from '@/dev/seed';
import { FONT_LOAD_TIMEOUT_MS, fontGateReady, resolveSerifFamily } from '@/theme/fontGate';
import { FontProvider } from '@/theme/font';
import { FontScaleProvider } from '@/theme/scale';
import { ThemeProvider, useTheme } from '@/theme/Theme';
import type { ColorScheme } from '@/theme/palette';
import { TimezoneProvider } from '@/time/Timezone';

void SplashScreen.preventAutoHideAsync();

interface BootQuery {
  scheme?: ColorScheme;
  fontScale?: number;
  seed: boolean;
}

function readBootQuery(): BootQuery {
  if (typeof window === 'undefined') return { seed: false };
  const params = new URLSearchParams(window.location.search);
  const schemeParam = params.get('scheme');
  const scheme = schemeParam === 'dark' || schemeParam === 'light' ? schemeParam : undefined;
  const rawScale = params.get('fontScale');
  const fontScale = rawScale ? Number(rawScale) : undefined;
  return {
    scheme,
    fontScale: fontScale != null && Number.isFinite(fontScale) ? fontScale : undefined,
    seed: params.get('seed') === '1',
  };
}

export default function RootLayout() {
  const boot = useState(readBootQuery)[0];
  const [fontsLoaded, fontError] = useFonts({
    GySerif: require('../../assets/fonts/NotoSerifSC-Regular.otf'),
  });
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), FONT_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);
  const ready = fontGateReady(fontsLoaded, fontError, timedOut);
  const serif = resolveSerifFamily(fontsLoaded, fontError);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <FontProvider serif={serif}>
        <FontScaleProvider forced={boot.fontScale}>
          <ThemeProvider forced={boot.scheme}>
            <TimezoneProvider>
              <DbErrorBoundary>
                <Suspense fallback={<Boot label="正在打开观阅…" />}>
                  <SQLiteProvider databaseName="guanyue.db" onInit={initDatabase} useSuspense>
                    <Ready>
                      <Seed enabled={boot.seed}>
                        <ToastProvider>
                          <Chrome />
                        </ToastProvider>
                      </Seed>
                    </Ready>
                  </SQLiteProvider>
                </Suspense>
              </DbErrorBoundary>
            </TimezoneProvider>
          </ThemeProvider>
        </FontScaleProvider>
      </FontProvider>
    </SafeAreaProvider>
  );
}

function Chrome() {
  const { scheme, palette } = useTheme();
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.bg);
  }, [palette.bg]);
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

function Seed({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const db = useSQLiteContext();
  const [done, setDone] = useState(!enabled);
  useEffect(() => {
    if (!enabled) return;
    let cancel = false;
    seedShowcase(db).then(() => {
      if (!cancel) setDone(true);
    });
    return () => {
      cancel = true;
    };
  }, [db, enabled]);
  if (!done) return <Boot label="正在准备示例…" />;
  return children;
}

function Ready({ children }: { children: ReactNode }) {
  return children;
}

function Boot({ label }: { label: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.bg, paddingHorizontal: 24 }}>
      <Text style={{ fontSize: 14, color: palette.accent }}>{label}</Text>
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
