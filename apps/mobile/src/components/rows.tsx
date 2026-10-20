import {
  SECTION_HEADER_BASE,
  WORK_TYPE_LABEL,
  countGraphemes,
  formatClock,
  formatDate,
  isEntryEdited,
  structuralSize,
  zonedParts,
  type WorkType,
} from '@guanyue/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { EntryImages } from '@/components/EntryImages';
import { TimelineImages } from '@/components/TimelineImages';
import { WorkCover } from '@/components/WorkCover';
import { Icon } from '@/components/Icon';
import { EmptyTicketSketch, Postmark, TicketCard, WaveRule } from '@/components/Ticket';
import { leadingHead, MORE_LINE_RESERVE, moreFloatingHitSlop } from '@/list/foldYield';
import { foldToggleBox, WORK_NAME_VISUAL_GAP, workNameHitRect } from '@/list/hitArea';
import { INLINE_CHEVRON, INLINE_DOT, inlineChevronDot, tailFitsInline, unbreakable } from '@/list/miniTail';
import { type WorkSummary } from '@/list/works';
import { imageContentRevision } from '@/images/uriRevision';
import { MeasureText } from '@/text/lines';
import { STUB_CLOCK_TEXT, STUB_DATE_TEXT, STUB_TEXT_INSET } from '@/text/stubClock';
import { useFontScale, usePx, useType } from '@/theme/scale';
import { useSerif } from '@/theme/font';
import { useTheme } from '@/theme/Theme';
import { COVER_STROKE_DARK, COVER_STROKE_LIGHT, type Palette } from '@/theme/palette';

/** 原生 Text 会把样式里的行高再乘系统字号。点击区和名称占位要用画出来的高度。网页的 useType 已经乘过。 */
function drawnTextLine(design: number | undefined, fallback: number, fontScale: number): number {
  const base = design ?? fallback;
  return Platform.OS === 'web' ? base : base * fontScale;
}

/**
 * 第一行画在右侧空出 reserve 的盒子里，折行以这个盒子的真实宽度为准。
 * 字号放大后，行宽数字会偏小，不能拿它反推行数。后面的行不留这道空。
 */
function useLeadingHead(text: string, reserve: number) {
  const [state, setState] = useState<{ text: string; head: number | null }>({ text, head: null });
  const head = state.text === text ? state.head : null;
  const apply = (next: number) => {
    if (reserve <= 0) return;
    setState((current) => {
      const prev = current.text === text ? current.head : null;
      if (prev != null && next >= prev) return current.text === text ? current : { text, head: prev };
      if (prev === next && current.text === text) return current;
      return { text, head: next };
    });
  };
  return {
    head,
    line: head == null ? text : text.slice(0, head),
    rest: head == null ? '' : text.slice(head),
    onLine(lineText: string) {
      const next = leadingHead(text, lineText);
      if (next != null) apply(next);
    },
  };
}

function StubInset({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <View accessibilityLabel={label} style={{ width: '100%', paddingHorizontal: STUB_TEXT_INSET, alignItems: 'center' }}>
      {children}
    </View>
  );
}

function typeColor(palette: Palette, type: WorkType): { fg: string; bg: string } {
  if (type === 'MOVIE') return { fg: palette.movie, bg: palette.movieBg };
  if (type === 'SERIES') return { fg: palette.series, bg: palette.seriesBg };
  if (type === 'GAME') return { fg: palette.game, bg: palette.gameBg };
  return { fg: palette.manga, bg: palette.mangaBg };
}

export function DateHeader({ label, year, date }: { label: string; year?: string; date: string }) {
  const { palette } = useTheme();
  const [width, setWidth] = useState(120);
  return (
    <View
      accessibilityRole="header"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 4, paddingLeft: 18, paddingRight: 16, backgroundColor: palette.bg }}>
      <Postmark palette={palette} date={date} year={year} />
      <View style={{ flex: 1 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <WaveRule palette={palette} width={width} />
      </View>
    </View>
  );
}

export function SectionLabel({ title }: { title: string }) {
  const { palette } = useTheme();
  const fontScale = useFontScale();
  const type = useType(12, 16);
  if (!title) return null;
  return (
    <View style={{ minHeight: structuralSize(SECTION_HEADER_BASE, fontScale), justifyContent: 'center', paddingHorizontal: 24, backgroundColor: palette.bg }}>
      <Text accessibilityRole="header" style={{ color: palette.accent, fontSize: type.fontSize, fontWeight: '700', letterSpacing: 2 }}>
        {title}
      </Text>
    </View>
  );
}

export function ListWorkRow({
  work,
  sortAdded,
  now,
  timeZone,
  onPress,
}: {
  work: WorkSummary;
  sortAdded: boolean;
  now: number;
  timeZone: string;
  onPress: () => void;
}) {
  const { palette, scheme } = useTheme();
  const serif = useSerif();
  const px = usePx();
  const longName = countGraphemes(work.title) > 24;
  const nameType = useType(longName ? 14.5 : 16, longName ? 21 : 23);
  const metaType = useType(13, 20);
  const timeType = useType(11.5, 16);
  const colors = typeColor(palette, work.type);
  const when = sortAdded
    ? `添加于 ${formatDate(work.createdAt, now, timeZone)}`
    : work.latestRecordedAt
      ? `${formatDate(work.latestRecordedAt, now, timeZone)} ${formatClock(work.latestRecordedAt, timeZone)}`
      : '';
  const note = work.entryCount === 0 ? '暂无记录' : work.latestNote ? work.latestNote.replace(/\s+/g, ' ') : '记录了一次';
  const label = work.entryCount === 0
    ? `${work.title}，${WORK_TYPE_LABEL[work.type]}，暂无记录`
    : `${work.title}，${WORK_TYPE_LABEL[work.type]}，${work.entryCount} 次记录，最近 ${when}，最近一条：${note}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ marginHorizontal: 16, marginBottom: 8, borderRadius: 10 }}>
      {({ pressed }) => (
      <TicketCard
        variant="list"
        palette={palette}
        backgroundColor={pressed ? palette.surfacePressed : palette.card}
        stub={
          <WorkCover
            title={work.title}
            path={work.latestCoverPath}
            revision={imageContentRevision(work.imageCacheRevision, work.latestCoverRevision)}
            background={colors.bg}
            foreground={colors.fg}
            stroke={scheme === 'dark' ? COVER_STROKE_DARK : COVER_STROKE_LIGHT}
          />
        }
        body={
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <Text style={{ flex: 1, color: palette.text, fontFamily: serif, fontSize: nameType.fontSize, lineHeight: nameType.lineHeight, includeFontPadding: false }}>
                {work.title}
              </Text>
              {when ? (
                <Text style={{ marginLeft: 10, color: palette.text2, fontSize: timeType.fontSize, lineHeight: timeType.lineHeight, fontVariant: ['tabular-nums'] }}>
                  {when}
                </Text>
              ) : null}
            </View>
            <Text numberOfLines={1} style={{ marginTop: 2, color: palette.text2, fontSize: metaType.fontSize, lineHeight: metaType.lineHeight }}>
              <Text style={{ color: colors.fg, fontWeight: '700' }}>{WORK_TYPE_LABEL[work.type]}</Text>
              {work.entryCount === 0 ? <Text style={{ color: palette.text3 }}> · 暂无记录</Text> : <Text>{` · ${work.entryCount} 次 · `}</Text>}
              {work.entryCount > 0 ? <Text style={{ color: work.latestNote ? palette.text2 : palette.text3 }}>{note}</Text> : null}
            </Text>
          </View>
        }
      />
      )}
    </Pressable>
  );
}

export function FoldingNote({
  text,
  expanded,
  onToggle,
  avoidRight = 0,
  onFoldFrame,
}: {
  text: string;
  expanded: boolean;
  onToggle: (expand: boolean) => void;
  /** 右上角按钮占掉的宽度。只有第一行让开，后面的行用满宽。 */
  avoidRight?: number;
  /** 「展开 / 收起」边框盒相对本组件根的 y。没有按钮时为 null。 */
  onFoldFrame?: (frame: { y: number; height: number } | null) => void;
}) {
  const { palette } = useTheme();
  const serif = useSerif();
  const type = useType(16, 26);
  const foldType = useType(13, 20);
  const fontScale = useFontScale();
  const [width, setWidth] = useState(0);
  const [lines, setLines] = useState(0);
  const reserved = avoidRight > 0;
  const { line, rest, onLine } = useLeadingHead(text, avoidRight);
  // 展开与否按整段原文在满宽下的行数，不按第一行让开后的断点。
  const overflow = lines > 3;
  const style = {
    color: palette.text,
    fontFamily: serif,
    fontWeight: '400' as const,
    fontSize: type.fontSize,
    lineHeight: type.lineHeight,
    includeFontPadding: false as const,
  };
  const foldBox = foldToggleBox(drawnTextLine(foldType.lineHeight, 20, fontScale));
  useEffect(() => {
    if (!overflow) onFoldFrame?.(null);
  }, [onFoldFrame, overflow]);
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={overflow ? { paddingBottom: foldBox.parentPaddingBottom, marginBottom: foldBox.parentMarginBottom } : undefined}>
      {width > 0 ? (
        <MeasureText
          text={text}
          width={width}
          style={style}
          onLines={(next) => setLines((current) => (current === next.length ? current : next.length))}
        />
      ) : null}
      <View accessible accessibilityLabel={text}>
        <View style={reserved ? { marginRight: avoidRight } : undefined}>
          <Text
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            numberOfLines={!reserved && !expanded && overflow ? 3 : undefined}
            onTextLayout={(event) => {
              const first = event.nativeEvent.lines[0];
              if (first) onLine(first.text ?? '');
            }}
            style={style}>
            {line}
          </Text>
        </View>
        {rest ? (
          <Text accessible={false} importantForAccessibility="no-hide-descendants" numberOfLines={!expanded && overflow ? 2 : undefined} style={style}>
            {rest}
          </Text>
        ) : null}
      </View>
      {overflow ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? '收起' : '展开全文'}
          accessibilityState={{ expanded }}
          onPress={() => onToggle(!expanded)}
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            onFoldFrame?.({ y, height });
          }}
          style={{
            alignSelf: 'stretch',
            minWidth: foldBox.minWidth,
            minHeight: foldBox.minHeight,
            marginTop: foldBox.marginTop,
            marginBottom: foldBox.marginBottom,
            paddingTop: foldBox.paddingTop,
            paddingBottom: foldBox.paddingBottom,
            justifyContent: 'center',
          }}>
          <Text style={{ color: palette.accent, fontSize: foldType.fontSize, lineHeight: foldType.lineHeight, fontWeight: '600' }}>{expanded ? '收起' : '展开'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function dateParts(ms: number, now: number, timeZone: string): { year?: string; date: string; full: string } {
  const parts = zonedParts(ms, timeZone);
  const today = zonedParts(now, timeZone);
  const date = `${parts.month}月${parts.day}日`;
  if (parts.year === today.year) return { date, full: date };
  return { year: `${parts.year}年`, date, full: `${parts.year}年${date}` };
}

export function MiniBody({ lead, leadSerif, tail }: { lead: string; leadSerif?: boolean; tail: string }) {
  const { palette } = useTheme();
  const serif = useSerif();
  const type = useType(13, 18);
  const [width, setWidth] = useState(0);
  const [lastW, setLastW] = useState(0);
  const [tailW, setTailW] = useState(0);
  const inline = width > 0 && tailW > 0 && tailFitsInline(lastW, 0, tailW, width);
  const glue = leadSerif ? inlineChevronDot() : INLINE_DOT;
  const tailMark = `${glue}${unbreakable(tail)}`;
  const leadStyle = {
    color: palette.text,
    fontFamily: leadSerif ? serif : undefined,
    fontSize: type.fontSize,
    lineHeight: type.lineHeight,
    includeFontPadding: false as const,
  };
  const tailNode = <Text style={{ color: palette.text3 }}>{unbreakable(tail)}</Text>;
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <MeasureText
          text={lead}
          width={width}
          style={leadStyle}
          onLines={(next) => {
            const measured = next[next.length - 1]?.width ?? 0;
            setLastW((current) => (current === measured ? current : measured));
          }}
        />
      ) : null}
      <MeasureText
        text={tailMark}
        style={{ fontSize: type.fontSize, lineHeight: type.lineHeight }}
        onLines={(next) => {
          const measured = next[0]?.width ?? 0;
          setTailW((current) => (current === measured ? current : measured));
        }}
      />
      {inline ? (
        <Text style={{ fontSize: type.fontSize, lineHeight: type.lineHeight, includeFontPadding: false }}>
          <Text style={leadStyle}>{lead}</Text>
          <Text style={{ color: palette.text3 }}>{glue}</Text>
          {tailNode}
        </Text>
      ) : (
        <View>
          <Text style={leadStyle}>
            {lead}
            {leadSerif ? <Text style={{ color: palette.text3 }}>{INLINE_CHEVRON}</Text> : null}
          </Text>
          <Text style={{ color: palette.text3, fontSize: type.fontSize, lineHeight: type.lineHeight }}>{unbreakable(tail)}</Text>
        </View>
      )}
    </View>
  );
}

export function DetailTicket({
  recordedAt,
  updatedAt,
  note,
  images = [],
  imageSizes,
  now,
  timeZone,
  expanded,
  onToggle,
  onMore,
  imageRevision,
}: {
  recordedAt: number;
  updatedAt: number;
  note: string;
  images?: readonly string[];
  imageSizes?: readonly { width: number; height: number }[];
  imageRevision?: string;
  now: number;
  timeZone: string;
  expanded: boolean;
  onToggle: (expand: boolean) => void;
  onMore: () => void;
}) {
  const { palette } = useTheme();
  const px = usePx();
  const timeType = useType(15, 20);
  const dateType = useType(11, 15);
  const edited = isEntryEdited({ recordedAt, updatedAt });
  const clock = formatClock(recordedAt, timeZone);
  const parts = dateParts(recordedAt, now, timeZone);
  const spokenDate = formatDate(recordedAt, now, timeZone);
  if (!note && images.length === 0) {
    const tail = edited ? `记录了一次${INLINE_DOT}已编辑` : '记录了一次';
    const label = `${spokenDate} ${clock}，${edited ? '记录了一次，已编辑' : '记录了一次'}`;
    return (
      <View accessibilityLabel={label}>
        <TicketCard
          variant="mini"
          palette={palette}
          stub={
            <StubInset>
              <Text {...STUB_CLOCK_TEXT} style={{ alignSelf: 'stretch', textAlign: 'center', color: palette.text, fontSize: timeType.fontSize, lineHeight: px(18), fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                {clock}
              </Text>
            </StubInset>
          }
          body={
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <MiniBody lead={parts.year ? `${parts.year}${parts.date}` : parts.date} tail={tail} />
              </View>
              <MoreButton label={`记录操作，${spokenDate} ${clock}`} onPress={onMore} compact />
            </View>
          }
        />
      </View>
    );
  }
  const stubLabel = edited ? `${spokenDate} ${clock}，已编辑` : `${spokenDate} ${clock}`;
  return (
    <TicketCard
      variant="record"
      palette={palette}
      stub={
        <StubInset label={stubLabel}>
          <Text {...STUB_CLOCK_TEXT} style={{ alignSelf: 'stretch', textAlign: 'center', color: palette.text, fontSize: timeType.fontSize, lineHeight: timeType.lineHeight, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{clock}</Text>
          {parts.year ? <Text {...STUB_CLOCK_TEXT} style={{ alignSelf: 'stretch', marginTop: 2, textAlign: 'center', color: palette.text2, fontSize: dateType.fontSize, lineHeight: dateType.lineHeight }}>{parts.year}</Text> : null}
          <Text {...STUB_DATE_TEXT} style={{ alignSelf: 'stretch', marginTop: parts.year ? 0 : 2, textAlign: 'center', color: palette.text2, fontSize: dateType.fontSize, lineHeight: dateType.lineHeight, fontVariant: ['tabular-nums'] }}>{parts.date}</Text>
          {edited ? <Text {...STUB_CLOCK_TEXT} style={{ alignSelf: 'stretch', marginTop: 3, textAlign: 'center', color: palette.text3, fontSize: dateType.fontSize, lineHeight: dateType.lineHeight }}>已编辑</Text> : null}
        </StubInset>
      }
      body={
        <View>
          {note ? <FoldingNote text={note} expanded={expanded} onToggle={onToggle} avoidRight={MORE_LINE_RESERVE} /> : null}
          <EntryImages paths={images} sizes={imageSizes} revision={imageRevision} />
          <MoreButton label={`记录操作，${spokenDate} ${clock}`} onPress={onMore} floating />
        </View>
      }
    />
  );
}

export function TimelineTicket({
  title,
  type,
  recordedAt,
  note,
  images = [],
  imageSizes,
  timeZone,
  expanded,
  onToggle,
  onOpen,
  onMore,
  imageRevision,
}: {
  title: string;
  type: WorkType;
  recordedAt: number;
  note: string;
  images?: readonly string[];
  imageSizes?: readonly { width: number; height: number }[];
  imageRevision?: string;
  timeZone: string;
  expanded: boolean;
  onToggle: (expand: boolean) => void;
  onOpen: () => void;
  onMore?: () => void;
}) {
  const { palette } = useTheme();
  const serif = useSerif();
  const px = usePx();
  const timeType = useType(15, 20);
  const nameType = useType(14, 20);
  const fontScale = useFontScale();
  const nameLine = drawnTextLine(nameType.lineHeight, 20, fontScale);
  const [nameText, setNameText] = useState({ y: 0, height: nameLine, width: 0 });
  const [noteOffset, setNoteOffset] = useState(0);
  const [foldInNote, setFoldInNote] = useState<{ y: number; height: number } | null>(null);
  const foldTop = foldInNote == null ? null : noteOffset + foldInNote.y;
  const nameHit = workNameHitRect(nameText.y, nameText.height, foldTop);
  const [namePressed, setNamePressed] = useState(false);
  const titleReserve = onMore ? MORE_LINE_RESERVE : 0;
  const { line: titleLine, rest: titleRest, onLine: onTitleLine } = useLeadingHead(title, titleReserve);
  const titleStyle = { color: palette.text, fontFamily: serif, fontSize: nameType.fontSize, lineHeight: nameType.lineHeight, includeFontPadding: false as const };
  const kind = useType(11, 15);
  const colors = typeColor(palette, type);
  const clock = formatClock(recordedAt, timeZone);
  if (!note && images.length === 0) {
    return (
      <Pressable accessibilityRole="link" accessibilityLabel={`${clock}，打开作品 ${title}，${WORK_TYPE_LABEL[type]}，记录了一次`} onPress={onOpen} style={{ marginHorizontal: 16, marginBottom: 6 }}>
        {({ pressed }) => (
        <TicketCard
          variant="mini"
          palette={palette}
          backgroundColor={pressed ? palette.surfacePressed : palette.card}
          stub={
            <StubInset>
              <Text {...STUB_CLOCK_TEXT} style={{ alignSelf: 'stretch', textAlign: 'center', color: palette.text, fontWeight: '700', fontSize: px(13), lineHeight: px(18), fontVariant: ['tabular-nums'] }}>
                {clock}
              </Text>
            </StubInset>
          }
          body={
            onMore ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <MiniBody lead={title} leadSerif tail={`${WORK_TYPE_LABEL[type]}${INLINE_DOT}记录了一次`} />
                </View>
                <MoreButton label={`记录操作，${clock}`} onPress={onMore} compact />
              </View>
            ) : (
              <MiniBody lead={title} leadSerif tail={`${WORK_TYPE_LABEL[type]}${INLINE_DOT}记录了一次`} />
            )
          }
        />
        )}
      </Pressable>
    );
  }
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 8 }}>
      <TicketCard
        variant="record"
        palette={palette}
        backgroundColor={namePressed ? palette.surfacePressed : palette.card}
        stub={
          <StubInset label={`${clock}，${WORK_TYPE_LABEL[type]}`}>
            <Text {...STUB_CLOCK_TEXT} style={{ alignSelf: 'stretch', textAlign: 'center', color: palette.text, fontSize: timeType.fontSize, lineHeight: timeType.lineHeight, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{clock}</Text>
            <Text style={{ marginTop: 3, color: colors.fg, fontSize: kind.fontSize, fontWeight: '700', letterSpacing: 1 }}>{WORK_TYPE_LABEL[type]}</Text>
          </StubInset>
        }
        body={
          <View style={{ position: 'relative' }}>
            <View
              accessible={false}
              focusable={false}
              importantForAccessibility="no-hide-descendants"
              onLayout={(event) => {
                const { y, height, width } = event.nativeEvent.layout;
                setNameText((current) => (current.y === y && current.height === height && current.width === width ? current : { y, height, width }));
              }}>
              <View style={titleReserve > 0 ? (nameText.width > 0 ? { width: nameText.width - titleReserve } : { marginRight: titleReserve }) : undefined}>
                <Text
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                  onTextLayout={(event) => {
                    const first = event.nativeEvent.lines[0];
                    if (first) onTitleLine(first.text ?? '');
                  }}
                  style={titleStyle}>
                  {titleLine}
                  {titleRest ? null : (
                    <>
                      <Text accessible={false} importantForAccessibility="no" style={{ color: palette.text3, fontFamily: undefined }}>{'\u00A0'}</Text>
                      <Icon name="arrow" size={12} color={palette.text3} />
                    </>
                  )}
                </Text>
              </View>
              {titleRest ? (
                <Text accessible={false} importantForAccessibility="no-hide-descendants" style={[titleStyle, nameText.width > 0 ? { width: nameText.width } : undefined]}>
                  {titleRest}
                  <Text accessible={false} importantForAccessibility="no" style={{ color: palette.text3, fontFamily: undefined }}>{'\u00A0'}</Text>
                  <Icon name="arrow" size={12} color={palette.text3} />
                </Text>
              ) : null}
            </View>
            <View
              style={{ marginTop: WORK_NAME_VISUAL_GAP }}
              onLayout={(event) => {
                const y = event.nativeEvent.layout.y;
                setNoteOffset((current) => (current === y ? current : y));
              }}>
              {note ? (
                <FoldingNote
                  text={note}
                  expanded={expanded}
                  onToggle={onToggle}
                  onFoldFrame={(frame) =>
                    setFoldInNote((current) => {
                      if (current == null && frame == null) return current;
                      if (current && frame && current.y === frame.y && current.height === frame.height) return current;
                      return frame;
                    })
                  }
                />
              ) : null}
              <TimelineImages paths={images} sizes={imageSizes} revision={imageRevision} />
            </View>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`打开作品 ${title}`}
              onPress={onOpen}
              onPressIn={() => setNamePressed(true)}
              onPressOut={() => setNamePressed(false)}
              style={{ position: 'absolute', left: 0, right: 0, top: nameHit.top, height: nameHit.height }}
            />
            {onMore ? <MoreButton label={`记录操作，${clock}`} onPress={onMore} floating /> : null}
          </View>
        }
      />
    </View>
  );
}

function MoreButton({
  label,
  onPress,
  floating,
  compact,
}: {
  label: string;
  onPress: () => void;
  floating?: boolean;
  compact?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={floating ? moreFloatingHitSlop() : compact ? { top: 12, bottom: 12, left: 12, right: 10 } : undefined}
      onPress={onPress}
      style={
        floating
          ? { position: 'absolute', right: -8, top: 0, width: 28, height: 26, alignItems: 'center', justifyContent: 'center' }
          : compact
            ? { width: 28, height: 24, alignItems: 'center', justifyContent: 'center' }
            : { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }
      }>
      <Icon name="more" size={20} color={palette.text3} />
    </Pressable>
  );
}

export function EmptyMark({ title, body, action, ticket = false }: { title: string; body: string; action?: ReactNode; ticket?: boolean }) {
  const { palette } = useTheme();
  const titleType = useType(20, 28);
  const bodyType = useType(14, 21);
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 72 }}>
      {ticket ? (
        <EmptyTicketSketch />
      ) : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: palette.stamp, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }], marginBottom: 18 }}>
          <View style={{ position: 'absolute', width: 54, height: 54, borderRadius: 27, borderWidth: 1, borderColor: palette.stamp, opacity: 0.7 }} />
          <Icon name="book" size={26} color={palette.stamp} />
        </View>
      )}
      <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      <Text style={{ marginTop: 6, maxWidth: 290, textAlign: 'center', color: palette.text2, fontSize: bodyType.fontSize, lineHeight: bodyType.lineHeight }}>{body}</Text>
      {action ? <View style={{ marginTop: 22, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}
