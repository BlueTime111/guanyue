import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Postmark, SERIF, TicketCard, WaveRule } from '@/components/Ticket';
import { paletteFor, type ColorScheme } from '@/theme/palette';

export default function TicketDemoScreen() {
  const params = useLocalSearchParams<{ scheme?: string }>();
  const system = useColorScheme();
  const requested: ColorScheme | null = params.scheme === 'dark' ? 'dark' : params.scheme === 'light' ? 'light' : null;
  const [scheme, setScheme] = useState<ColorScheme>(requested ?? (system === 'dark' ? 'dark' : 'light'));
  const palette = paletteFor(scheme);
  const insets = useSafeAreaInsets();
  const [waveWidth, setWaveWidth] = useState(180);

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 29, lineHeight: 38, fontWeight: '700', color: palette.text }}>票根</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <SchemeButton label="浅色" selected={scheme === 'light'} onPress={() => setScheme('light')} palette={palette} />
            <SchemeButton label="深色" selected={scheme === 'dark'} onPress={() => setScheme('dark')} palette={palette} />
          </View>
        </View>
        <Text style={{ marginTop: 4, marginBottom: 18, fontSize: 14, lineHeight: 20, color: palette.text2 }}>代码绘制，没有用图片。</Text>

        <View
          accessibilityRole="header"
          accessibilityLabel="10月4日"
          style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 6 }}>
          <Postmark palette={palette} date="10月4日" />
          <View style={{ flex: 1 }} onLayout={(event) => setWaveWidth(event.nativeEvent.layout.width)}>
            <WaveRule palette={palette} width={waveWidth} />
          </View>
        </View>

        <TicketCard
          variant="record"
          palette={palette}
          accessibilityLabel="10月4日 21:08，已编辑"
          stub={
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '700', color: palette.text, fontVariant: ['tabular-nums'] }}>21:08</Text>
              <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 15, color: palette.text2, fontVariant: ['tabular-nums'] }}>10月4日</Text>
              <Text style={{ marginTop: 3, fontSize: 11, lineHeight: 15, color: palette.text3 }}>已编辑</Text>
            </View>
          }
          body={
            <Text style={{ fontFamily: SERIF, fontSize: 16, lineHeight: 26, color: palette.text }}>
              有些故事，要走很远以后才读得懂。
            </Text>
          }
        />

        <View style={{ height: 8 }} />

        <TicketCard
          variant="mini"
          palette={palette}
          accessibilityLabel="9月25日 20:40，记录了一次，已编辑"
          stub={
            <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '700', color: palette.text, fontVariant: ['tabular-nums'] }}>20:40</Text>
          }
          body={
            <Text style={{ fontSize: 13, lineHeight: 18, color: palette.text2 }}>
              9月25日 · <Text style={{ color: palette.text3 }}>记录了一次 · 已编辑</Text>
            </Text>
          }
        />

        <View style={{ height: 16 }} />

        <TicketCard
          variant="record"
          palette={palette}
          accessibilityLabel="21:08，打开作品 葬送的芙莉莲，漫画"
          stub={
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '700', color: palette.text, fontVariant: ['tabular-nums'] }}>21:08</Text>
              <Text style={{ marginTop: 3, fontSize: 11, lineHeight: 15, fontWeight: '700', letterSpacing: 1, color: palette.manga }}>漫画</Text>
            </View>
          }
          body={
            <View>
              <Text style={{ fontFamily: SERIF, fontSize: 14, lineHeight: 20, color: palette.text }}>葬送的芙莉莲</Text>
              <Text style={{ marginTop: 3, fontFamily: SERIF, fontSize: 16, lineHeight: 26, color: palette.text }}>今晚又翻到了那一话。</Text>
            </View>
          }
        />

        <View style={{ height: 16 }} />

        <TicketCard
          variant="list"
          palette={palette}
          accessibilityLabel="葬送的芙莉莲，漫画，3 次"
          stub={
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 9,
                backgroundColor: scheme === 'dark' ? 'rgba(156,203,174,0.16)' : '#EAF0E6',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: palette.manga }}>葬</Text>
            </View>
          }
          body={
            <View>
              <Text style={{ fontFamily: SERIF, fontSize: 16, lineHeight: 23, color: palette.text }}>葬送的芙莉莲</Text>
              <Text style={{ marginTop: 2, fontSize: 13, lineHeight: 20, color: palette.text2 }} numberOfLines={1}>
                <Text style={{ color: palette.manga, fontWeight: '700' }}>漫画</Text>
                <Text> · 3 次 · </Text>
                <Text style={{ fontFamily: SERIF }}>有些故事，要走很远以后才读得懂。</Text>
              </Text>
            </View>
          }
        />

        <View
          accessibilityRole="header"
          accessibilityLabel="2025年12月30日"
          style={{ flexDirection: 'row', alignItems: 'center', marginTop: 22, marginBottom: 12, gap: 6 }}>
          <Postmark palette={palette} year="2025年" date="12月30日" />
          <View style={{ flex: 1 }}>
            <WaveRule palette={palette} width={waveWidth} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function SchemeButton({
  label,
  selected,
  onPress,
  palette,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  palette: ReturnType<typeof paletteFor>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        minWidth: 48,
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? palette.accent : 'transparent',
        borderWidth: 1,
        borderColor: selected ? palette.accent : palette.cardLine,
      }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: selected ? palette.accentInk : palette.text2 }}>{label}</Text>
    </Pressable>
  );
}
