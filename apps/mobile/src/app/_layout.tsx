import '../global.css';

import { Stack } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Image, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomNav } from '@/components/BottomNav';
import { ToastProvider } from '@/components/ui';
import { initDatabase } from '@/db/migrate';
import { seedShowcase } from '@/dev/seed';
import { FONT_LOAD_TIMEOUT_MS, fontGateReady, resolveSerifFamily } from '@/theme/fontGate';
import { FontProvider } from '@/theme/font';
import { FontScaleProvider, useFontScale } from '@/theme/scale';
import { bootCaptionMetrics, splashMarkOffset } from '@/theme/splashMark';
import { ThemeProvider, useTheme } from '@/theme/Theme';
import type { ColorScheme } from '@/theme/palette';
import { TimezoneProvider } from '@/time/Timezone';

void SplashScreen.preventAutoHideAsync();

interface BootQuery {
  scheme?: ColorScheme;
  fontScale?: number;
  seed: boolean;
  error?: 'migration' | 'open';
}

function readBootQuery(): BootQuery {
  if (typeof window === 'undefined') return { seed: false };
  const params = new URLSearchParams(window.location.search);
  const schemeParam = params.get('scheme');
  const scheme = schemeParam === 'dark' || schemeParam === 'light' ? schemeParam : undefined;
  const rawScale = params.get('fontScale');
  const fontScale = rawScale ? Number(rawScale) : undefined;
  const errorParam = params.get('error');
  const error = errorParam === 'migration' || errorParam === 'open' ? errorParam : undefined;
  return {
    scheme,
    fontScale: fontScale != null && Number.isFinite(fontScale) ? fontScale : undefined,
    seed: params.get('seed') === '1',
    error,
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
                {boot.error ? <InjectedFault kind={boot.error} /> : null}
                <Suspense fallback={<Boot label="正在打开…" />}>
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
  const { scheme, palette } = useTheme();
  const caption = bootCaptionMetrics(useFontScale());
  const window = useWindowDimensions();
  const [box, setBox] = useState({ width: window.width, height: window.height });
  const mark = splashMarkOffset(box.width, box.height, 0, 0);
  const source =
    scheme === 'dark'
      ? require('../../assets/images/splash-icon-dark.png')
      : require('../../assets/images/splash-icon.png');
  return (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setBox((current) => (current.width === width && current.height === height ? current : { width, height }));
      }}
      style={{ flex: 1, backgroundColor: palette.bg }}
    >
      {/* 启动标志是字号规则的例外：固定 132dp，不随系统字号放大。相对整块窗口居中（含状态栏覆盖区），不用安全区域。 */}
      <Image
        accessibilityLabel="观阅"
        source={source}
        resizeMode="stretch"
        style={{ position: 'absolute', width: mark.width, height: mark.height, left: mark.left, top: mark.top }}
      />
      <Text
        maxFontSizeMultiplier={1}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: mark.top + mark.height + caption.gap,
          textAlign: 'center',
          fontSize: caption.fontSize,
          color: palette.text3,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function InjectedFault({ kind }: { kind: 'migration' | 'open' }): never {
  throw new Error(kind === 'migration' ? '数据升级失败' : '本地数据库打不开');
}

function DbErrorScreen({ message }: { message: string }) {
  // 数据库或设置读失败时 ThemeProvider 可能不在，useTheme 会退回系统深浅色。
  const { palette } = useTheme();
  const migration = message.includes('数据升级失败');
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.bg, paddingHorizontal: 24 }}>
      <Text style={{ fontSize: 16, fontWeight: '700', color: palette.text }}>
        {migration ? '数据升级失败' : '本地数据库打不开'}
      </Text>
      <Text style={{ marginTop: 8, textAlign: 'center', fontSize: 14, lineHeight: 20, color: palette.text2 }}>
        {migration ? '请勿卸载 App，并联系开发者' : message}
      </Text>
    </View>
  );
}

class DbErrorBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }

  render() {
    if (this.state.message) return <DbErrorScreen message={this.state.message} />;
    return this.props.children;
  }
}
