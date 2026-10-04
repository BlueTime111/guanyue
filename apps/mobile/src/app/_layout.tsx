import '../global.css';

import { Stack } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomNav } from '@/components/BottomNav';
import { ToastProvider } from '@/components/ui';
import { initDatabase } from '@/db/migrate';
import { seedShowcase } from '@/dev/seed';
import { FONT_LOAD_TIMEOUT_MS, fontGateReady, resolveSerifFamily } from '@/theme/fontGate';
import { FontProvider } from '@/theme/font';
import { FontScaleProvider, useType } from '@/theme/scale';
import { createSplashHideController } from '@/theme/splashHide';
import { BOOT_CAPTION_GAP, splashMarkSize } from '@/theme/splashMark';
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
  const hideSplash = useRef(
    createSplashHideController(() => {
      void SplashScreen.hideAsync();
    }),
  ).current;

  useEffect(() => {
    if (!ready) return;
    hideSplash.armTimeout();
    // 卸载或严格模式重跑时只清计时器，不在这里 hide。
    // 这里 hide 会在主界面出现前就把启动图关掉。清掉之后 effect 会再 arm，所以不会永远不关。
    return () => hideSplash.disarm();
  }, [ready, hideSplash]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <FontProvider serif={serif}>
        <FontScaleProvider forced={boot.fontScale}>
          <ThemeProvider forced={boot.scheme}>
            <TimezoneProvider>
              <DbErrorBoundary onFailure={hideSplash.onFailure}>
                {boot.error ? <InjectedFault kind={boot.error} /> : null}
                <Suspense fallback={<Boot label="正在打开…" onImageLoad={hideSplash.onLoad} onImageError={hideSplash.onError} />}>
                  <SQLiteProvider databaseName="guanyue.db" onInit={initDatabase} useSuspense>
                    <Ready>
                      <Seed enabled={boot.seed} onImageLoad={hideSplash.onLoad} onImageError={hideSplash.onError}>
                        <ToastProvider>
                          <Chrome onContent={hideSplash.onContent} />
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

function Chrome({ onContent }: { onContent: () => void }) {
  const { scheme, palette } = useTheme();
  useEffect(() => {
    onContent();
  }, [onContent]);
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

function Seed({
  enabled,
  onImageLoad,
  onImageError,
  children,
}: {
  enabled: boolean;
  onImageLoad: () => void;
  onImageError: () => void;
  children: ReactNode;
}) {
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
  if (!done) return <Boot label="正在准备示例…" onImageLoad={onImageLoad} onImageError={onImageError} />;
  return children;
}

function Ready({ children }: { children: ReactNode }) {
  return children;
}

function Boot({ label, onImageLoad, onImageError }: { label: string; onImageLoad: () => void; onImageError: () => void }) {
  const { scheme, palette } = useTheme();
  const caption = useType(13);
  const mark = splashMarkSize();
  const source =
    scheme === 'dark'
      ? require('../../assets/images/splash-icon-dark.png')
      : require('../../assets/images/splash-icon.png');
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center' }]}>
        <View style={{ width: '100%', alignItems: 'center' }}>
          <View style={{ width: mark.width }}>
            {/* 启动标志是字号规则的例外：固定 132dp，不随系统字号放大。 */}
            <Image
              accessibilityLabel="观阅"
              fadeDuration={0}
              onLoad={onImageLoad}
              onError={onImageError}
              source={source}
              resizeMode="stretch"
              style={{ width: mark.width, height: mark.height }}
            />
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', top: '100%', marginTop: BOOT_CAPTION_GAP, left: 0, right: 0, alignItems: 'center' }}>
            <Text numberOfLines={1} style={{ fontSize: caption.fontSize, color: palette.text3 }}>
              {label}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function InjectedFault({ kind }: { kind: 'migration' | 'open' }): never {
  throw new Error(kind === 'migration' ? '数据升级失败' : '本地数据库打不开');
}

function DbErrorScreen({ message, onFailure }: { message: string; onFailure: () => void }) {
  // 数据库或设置读失败时 ThemeProvider 可能不在，useTheme 会退回系统深浅色。
  const { palette } = useTheme();
  useEffect(() => {
    onFailure();
  }, [onFailure]);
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

class DbErrorBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }

  render() {
    if (this.state.message) return <DbErrorScreen message={this.state.message} onFailure={this.props.onFailure} />;
    return this.props.children;
  }
}
