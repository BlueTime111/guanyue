import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { readBootQuery } from '@/lib/bootQuery';
import { CategoryProvider } from '@/category/provider';
import { BottomNav } from '@/components/BottomNav';
import { PrimaryButton, ToastProvider } from '@/components/ui';
import { initDatabase } from '@/db/migrate';
import { seedShowcase } from '@/dev/seed';
import { FONT_LOAD_TIMEOUT_MS, fontGateReady, resolveSerifFamily } from '@/theme/fontGate';
import { FontProvider } from '@/theme/font';
import { FontScaleProvider, useType } from '@/theme/scale';
import { createSplashHideController } from '@/theme/splashHide';
import { BOOT_CAPTION_GAP, splashMarkSize } from '@/theme/splashMark';
import { ThemeProvider, useTheme } from '@/theme/Theme';
import { TimezoneProvider } from '@/time/Timezone';

void SplashScreen.preventAutoHideAsync();

const WEB_OUTLINE_RESET = "input, textarea, button, [role='button'] { outline: none !important; box-shadow: none !important; }";

function installWebOutlineReset() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('guanyue-outline-reset')) return;
  const style = document.createElement('style');
  style.id = 'guanyue-outline-reset';
  style.textContent = WEB_OUTLINE_RESET;
  document.head.appendChild(style);
}

installWebOutlineReset();

async function openDatabase(db: SQLiteDatabase) {
  await initDatabase(db);
  try {
    const { listAllImagePaths } = await import('@/db/repository');
    const { sweepStartupImages } = await import('@/images/files');
    await sweepStartupImages(await listAllImagePaths(db));
  } catch {
    // 清扫失败不挡住打开。迁移失败时不会走到这里。
  }
}

/** 首屏画出来之后再搬相册。不挡住打开；失败只记日志，下次再试。 */
function AlbumMigrate() {
  const db = useSQLiteContext();
  useEffect(() => {
    let cancel = false;
    void import('@/share/albumMigrate')
      .then(({ migrateAlbumOnLaunch }) => {
        if (cancel) return;
        return migrateAlbumOnLaunch(db);
      })
      .catch((error: unknown) => {
        console.warn('相册搬家失败', error);
      });
    return () => {
      cancel = true;
    };
  }, [db]);
  return null;
}

function ImageSizeBackfill() {
  const db = useSQLiteContext();
  useEffect(() => {
    let cancel = false;
    void (async () => {
      try {
        const { backfillImageSizes } = await import('@/images/backfill');
        if (cancel) return;
        await backfillImageSizes(db);
      } catch {
        // 补宽高失败不挡住已经打开的界面。展示时缺尺寸按 16:9。
      }
    })();
    return () => {
      cancel = true;
    };
  }, [db]);
  return null;
}

function WebOutlineReset() {
  useEffect(() => {
    installWebOutlineReset();
  }, []);
  return null;
}

function ErrorFallback({ error, retry }: ErrorBoundaryProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    installWebOutlineReset();
    void SplashScreen.hideAsync();
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingHorizontal: 24, paddingBottom: insets.bottom + 16 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ textAlign: 'center', fontSize: 16, fontWeight: '700', color: palette.text }}>回首遇到问题，没能打开</Text>
        <View style={{ marginTop: 20 }}>
          <PrimaryButton compact label="重新打开" onPress={() => { void retry(); }} />
        </View>
      </View>
      <Text numberOfLines={3} style={{ textAlign: 'center', fontSize: 12, lineHeight: 16, color: palette.text2 }}>
        {error.message}
      </Text>
    </View>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <WebOutlineReset />
      <ErrorFallback {...props} />
    </SafeAreaProvider>
  );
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
      <WebOutlineReset />
      <FontProvider serif={serif}>
        <FontScaleProvider forced={boot.fontScale}>
          <ThemeProvider forced={boot.scheme}>
            <TimezoneProvider>
              <DbErrorBoundary onFailure={hideSplash.onFailure}>
                {boot.error ? <InjectedFault kind={boot.error} /> : null}
                <Suspense fallback={<Boot label="正在打开…" onImageLoad={hideSplash.onLoad} onImageError={hideSplash.onError} />}>
                  <SQLiteProvider databaseName="guanyue.db" onInit={openDatabase} useSuspense>
                    <ImageSizeBackfill />
                    <AlbumMigrate />
                    <CategoryProvider>
                    <Ready>
                      <Seed enabled={boot.seed} onImageLoad={hideSplash.onLoad} onImageError={hideSplash.onError}>
                        <ToastProvider>
                          <Chrome onContent={hideSplash.onContent} />
                        </ToastProvider>
                      </Seed>
                    </Ready>
                    </CategoryProvider>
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
              accessibilityLabel="回首"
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
