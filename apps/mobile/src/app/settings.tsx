import {
  BACKUP_SCHEMA_VERSION,
  DEFAULT_SHARE_SLOGAN,
  builtinCategories,
  exportFileName,
  saveSlogan,
  formatDateTime,
  type BackupFile,
} from '@guanyue/shared';
import Constants from 'expo-constants';
import { Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listAutoBackups, writeAutoBackup, type AutoBackupRow } from '@/backup/auto';
import { restoreHasRoom } from '@/backup/room';
import { backupDirectory } from '@/backup/directory';
import { pickBackupBytes, saveBackupBytes, saveBackupFile } from '@/backup/transfer';
import { confirmLargeBackup, estimateBackupBytes, LARGE_BACKUP_MESSAGE, LARGE_BACKUP_TITLE, largeBackupAlertButtons } from '@/backup/estimate';
import { entriesForExport } from '@/backup/sizes';
import { interpretBackup, packBackupZip, type BackupPackage } from '@/backup/zip';
import { Icon } from '@/components/Icon';
import { Dialog, useToast } from '@/components/ui';
import { bumpImageCacheRevision, countEntries, countWorks, getMeta, listAllImagePaths, listCategories, readLibrary, replaceLibrary, setMeta } from '@/db/repository';
import { clearAllMemoryDrafts } from '@/draft/memory';
import { clearIncoming, promoteIncoming, readEntryImageFiles, removeImages, stageIncoming } from '@/images/files';
import { readWorksSession, updateWorksSession } from '@/list/session';
import { leave, tryEnter } from '@/ui/reentry';
import { useDataSignal } from '@/db/signal';
import { nowMs } from '@/lib/id';
import { OPEN_SOURCE_NOTICES } from '@/legal/notices';
import { ShareSloganSettings } from '@/share/ShareSloganSettings';
import { publishShareSlogan, readShareSlogan, SHARE_SLOGAN_META_KEY, writeShareSlogan } from '@/share/sloganStore';
import { useFontScale, usePx, useType } from '@/theme/scale';
import { useTheme } from '@/theme/Theme';
import { usePhoneTime } from '@/time/Timezone';
import { APP_BAR_BASE, structuralSize } from '@guanyue/shared';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const versionSignal = useDataSignal();
  const { palette } = useTheme();
  const { now, timeZone } = usePhoneTime();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const fontScale = useFontScale();
  const titleType = useType(29, 38);
  const subType = useType(14, 20);
  const px = usePx();
  const [works, setWorks] = useState(0);
  const [entries, setEntries] = useState(0);
  const [lastExport, setLastExport] = useState<number | null>(null);
  const [autos, setAutos] = useState<AutoBackupRow[]>([]);
  const [pending, setPending] = useState<BackupPackage | null>(null);
  const [busy, setBusy] = useState(false);
  const exporting = useRef(false);
  const largeDecide = useRef<((accepted: boolean) => void) | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [watchlog, setWatchlog] = useState(false);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [slogan, setSlogan] = useState(DEFAULT_SHARE_SLOGAN);
  const [categorySubtitle, setCategorySubtitle] = useState('4 个内置 · 0 个自定义');
  const [sloganOpen, setSloganOpen] = useState(false);
  const [sloganDraft, setSloganDraft] = useState(DEFAULT_SHARE_SLOGAN);
  const sloganOpenRef = useRef(false);
  sloganOpenRef.current = sloganOpen;
  const sloganDraftRef = useRef(sloganDraft);
  sloganDraftRef.current = sloganDraft;
  const commitSloganRef = useRef<(() => void) | null>(null);
  const version = Constants.expoConfig?.version ?? '0.1.0';

  const refresh = useCallback(async () => {
    setWorks(await countWorks(db));
    setEntries(await countEntries(db));
    const exported = await getMeta(db, 'lastExportAt');
    setLastExport(exported ? Number(exported) : null);
    const nextSlogan = await readShareSlogan(db);
    setSlogan(nextSlogan);
    const categoryRows = await listCategories(db);
    setCategorySubtitle(`4 个内置 · ${categoryRows.filter((category) => !category.builtin).length} 个自定义`);
    if (!sloganOpenRef.current) setSloganDraft(nextSlogan);
    setAutos(await listAutoBackups(backupDirectory()));
  }, [db]);

  useEffect(() => {
    void refresh();
  }, [refresh, versionSignal]);

  useEffect(() => () => {
    const decide = largeDecide.current;
    largeDecide.current = null;
    decide?.(false);
  }, []);

  useEffect(() => () => {
    if (!sloganOpenRef.current) return;
    commitSloganRef.current?.();
  }, []);

  async function exportCurrent() {
    if (!tryEnter(exporting)) return;
    try {
      const library = await readLibrary(db);
      const images = await readEntryImageFiles(library.entries);
      if (!images) {
        toast({ tone: 'err', message: '没有导出：备份里的插图不完整或无法读取' });
        return;
      }
      const stamp = nowMs();
      const file: BackupFile = { app: 'guanyue', schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: stamp, works: library.works, entries: entriesForExport(library.entries, images), categories: await listCategories(db), shareSlogan: await readShareSlogan(db) };
      const json = JSON.stringify(file);
      const filename = exportFileName(stamp, timeZone);
      const accepted = await confirmLargeBackup(estimateBackupBytes(json, images), askLargeExport);
      if (!accepted) return;
      const result = await saveBackupBytes(filename, packBackupZip(json, images));
      if (!result.ok) {
        if (!result.cancelled) toast({ tone: 'err', message: `没有导出：${result.message}` });
        return;
      }
      await setMeta(db, 'lastExportAt', String(stamp), stamp);
      toast({ tone: 'ok', message: '备份已导出' });
    } finally {
      leave(exporting);
    }
  }

  function askLargeExport(): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const decide = (accepted: boolean) => {
        if (settled) return;
        settled = true;
        if (largeDecide.current === decide) largeDecide.current = null;
        resolve(accepted);
      };
      largeDecide.current = decide;
      Alert.alert(LARGE_BACKUP_TITLE, LARGE_BACKUP_MESSAGE, largeBackupAlertButtons(decide), { cancelable: true, onDismiss: () => decide(false) });
    });
  }

  async function exportOne(row: AutoBackupRow) {
    if (!tryEnter(exporting)) return;
    try {
      const filename = row.name.endsWith('.json')
        ? exportFileName(row.at, timeZone).replace(/\.zip$/i, '.json')
        : exportFileName(row.at, timeZone);
      const result = row.name.endsWith('.zip')
        ? await (async () => {
            const bytes = await backupDirectory().readBytes(row.name);
            if (!bytes) return { ok: false as const, cancelled: false as const, message: '这份备份无法读取' };
            return saveBackupBytes(filename, bytes);
          })()
        : await (async () => {
            const raw = await backupDirectory().read(row.name);
            if (!raw) return { ok: false as const, cancelled: false as const, message: '这份备份无法读取' };
            return saveBackupFile(filename, raw);
          })();
      if (!result.ok) {
        if (!result.cancelled) toast({ tone: 'err', message: `没有导出：${result.message}` });
        return;
      }
      toast({ tone: 'ok', message: '备份已导出' });
    } finally {
      leave(exporting);
    }
  }

  async function chooseFile() {
    const picked = await pickBackupBytes();
    if (!picked.ok) {
      if (!picked.cancelled) setBad(picked.message);
      return;
    }
    const parsed = interpretBackup(picked.bytes);
    if (!parsed.ok) {
      if (parsed.code === 'watchlog') setWatchlog(true);
      else setBad(parsed.message);
      return;
    }
    setPending({ backup: parsed.backup, files: parsed.files });
  }

  async function restore() {
    if (!pending || busy) return;
    setBusy(true);
    let committed = false;
    try {
      const incomingBytes = Object.values(pending.files).reduce((sum, file) => sum + file.byteLength, 0);
      const localWorks = await countWorks(db);
      const localEntries = await countEntries(db);
      let currentImages: Record<string, Uint8Array> | null = null;
      let library: Awaited<ReturnType<typeof readLibrary>> | null = null;
      if (localWorks + localEntries > 0) {
        library = await readLibrary(db);
        currentImages = await readEntryImageFiles(library.entries);
        if (!currentImages) {
          setPending(null);
          setBusy(false);
          toast({ tone: 'err', message: '自动备份没成功，这次没有恢复，当前数据没有变' });
          return;
        }
      }
      const currentBytes = currentImages ? Object.values(currentImages).reduce((sum, file) => sum + file.byteLength, 0) : 0;
      let freeBytes = Number.NaN;
      try {
        freeBytes = Paths.availableDiskSpace;
      } catch {
        freeBytes = Number.NaN;
      }
      if (!restoreHasRoom(freeBytes, currentBytes + incomingBytes)) {
        setBusy(false);
        toast({ tone: 'err', message: '图片没能保存，请再试一次' });
        return;
      }
      if (library && currentImages) {
        const file: BackupFile = {
          app: 'guanyue',
          schemaVersion: BACKUP_SCHEMA_VERSION,
          exportedAt: nowMs(),
          works: library.works,
          entries: entriesForExport(library.entries, currentImages),
          categories: await listCategories(db),
          shareSlogan: await readShareSlogan(db),
        };
        try {
          await writeAutoBackup(backupDirectory(), file, new Date(), currentImages);
        } catch {
          setPending(null);
          setBusy(false);
          toast({ tone: 'err', message: '自动备份没成功，这次没有恢复，当前数据没有变' });
          return;
        }
      }
      const previous = await listAllImagePaths(db);
      const nextPaths = Object.keys(pending.files);
      await stageIncoming(pending.files);
      let revised = false;
      try {
        const restoredSlogan = saveSlogan(pending.backup.shareSlogan ?? DEFAULT_SHARE_SLOGAN);
        const restoredCategories = pending.backup.categories ?? builtinCategories();
        await replaceLibrary(db, pending.backup.works, pending.backup.entries, [
          { key: SHARE_SLOGAN_META_KEY, value: restoredSlogan, updatedAt: nowMs() },
        ], restoredCategories);
        const timeline = await getMeta(db, 'timelineType');
        if (timeline && timeline !== 'ALL' && !restoredCategories.some((category) => category.id === timeline && !category.hidden)) {
          await setMeta(db, 'timelineType', 'ALL', nowMs(), false);
        }
        const sessionType = readWorksSession().type;
        if (sessionType !== 'ALL' && !restoredCategories.some((category) => category.id === sessionType && !category.hidden)) {
          updateWorksSession({ type: 'ALL' });
        }
        publishShareSlogan(restoredSlogan);
        committed = true;
        await promoteIncoming(nextPaths);
        await bumpImageCacheRevision(db, nowMs());
        revised = true;
        const keep = new Set(nextPaths);
        await removeImages(previous.filter((path) => !keep.has(path)));
        await clearIncoming(nextPaths);
      } catch (error) {
        if (committed && !revised) {
          try {
            await bumpImageCacheRevision(db, nowMs());
          } catch (revisionError) {
            // 文件已经盖住而修订号没加上时，下一轮恢复还会再加。
            void revisionError;
          }
        }
        if (!committed) await clearIncoming(nextPaths);
        throw error;
      }
      clearAllMemoryDrafts();
      setPending(null);
      toast({ tone: 'ok', message: '已恢复' });
    } catch {
      toast({ tone: 'err', message: committed ? '已恢复，有的图片没有写入' : '恢复失败，原有数据没有改动' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: structuralSize(APP_BAR_BASE, fontScale), justifyContent: 'center', paddingHorizontal: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={22} color={palette.accent} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 32 }}>
        <Text style={{ color: palette.text, fontSize: titleType.fontSize, lineHeight: titleType.lineHeight, fontWeight: '700' }}>数据与备份</Text>
        <Text style={{ marginTop: 2, color: palette.text2, fontSize: subType.fontSize, lineHeight: subType.lineHeight }}>你的记录，由你保管。</Text>
        <View style={{ marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.accentLine, backgroundColor: palette.accentSoft, padding: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="phone" size={18} color={palette.accent} />
            <Text style={{ color: palette.accent, fontSize: px(15), fontWeight: '700' }}>保存在这台手机</Text>
          </View>
          <Text style={{ marginTop: 4, color: palette.text, fontSize: px(13), lineHeight: px(19) }}>无需登录，离线也能随时记录。</Text>
          <View style={{ marginTop: 8, flexDirection: 'row', gap: 32 }}>
            <Text style={{ color: palette.text, fontSize: px(24), fontWeight: '700', fontVariant: ['tabular-nums'] }}>{works}<Text style={{ fontSize: px(13), fontWeight: '400' }}> 部作品</Text></Text>
            <Text style={{ color: palette.text, fontSize: px(24), fontWeight: '700', fontVariant: ['tabular-nums'] }}>{entries}<Text style={{ fontSize: px(13), fontWeight: '400' }}> 条记录</Text></Text>
          </View>
        </View>
        <Group>
          <Row icon="download" title="导出备份" subtitle={`保存全部作品和记录\n${lastExport ? `上次导出：${formatDateTime(lastExport, now, timeZone)}` : '还没有导出过'}`} onPress={() => void exportCurrent()} />
          <Row icon="upload" title="从备份恢复" subtitle="换手机时，把记录一起带走" onPress={() => void chooseFile()} />
        </Group>
        <View style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.accent, fontSize: px(12), fontWeight: '700', letterSpacing: 2 }}>恢复前的自动备份</Text>
          <Text style={{ color: palette.text2, fontSize: px(12) }}>最近 3 份</Text>
        </View>
        <Group>
          {autos.length === 0 ? <Text style={{ padding: 16, color: palette.text3, fontSize: px(13) }}>还没有自动备份</Text> : autos.map((row) => (
            <View key={row.name} accessibilityLabel={row.readable ? undefined : `${formatDateTime(row.at, now, timeZone)} 的自动备份，这份备份无法读取`} style={{ minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: row.readable ? palette.text : palette.text2, fontSize: px(15), fontWeight: '500' }}>{formatDateTime(row.at, now, timeZone)}</Text>
                {row.readable ? (
                  <Text style={{ color: palette.text3, fontSize: px(12), lineHeight: px(16) }}>{row.works} 部作品 · {row.entries} 条记录</Text>
                ) : (
                  <Text style={{ color: palette.danger, fontSize: px(12) }}>这份备份无法读取</Text>
                )}
              </View>
              {row.readable ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`导出 ${formatDateTime(row.at, now, timeZone)} 的自动备份`} onPress={() => void exportOne(row)} hitSlop={{ top: 2, bottom: 2 }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                  <Text style={{ color: palette.accent, fontWeight: '600' }}>导出这份</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </Group>
        <Text style={{ marginTop: 10, color: palette.text3, fontSize: px(12), lineHeight: px(18) }}>恢复会替换现在的全部数据，恢复前会自动备份一份。</Text>
        <Text style={{ color: palette.text3, fontSize: px(12), lineHeight: px(18) }}>备份文件是可读的明文，请妥善保管。</Text>
        <View style={{ marginTop: 16 }}>
          <Group>
            <Row icon="categories" title="分类" subtitle={categorySubtitle} onPress={() => router.push('/categories')} />
          </Group>
        </View>
        <View style={{ marginTop: 16 }}>
          <ShareSloganSettings
            saved={slogan}
            open={sloganOpen}
            draft={sloganDraft}
            commitRef={commitSloganRef}
            onOpen={() => {
              setSloganDraft(slogan);
              setSloganOpen(true);
            }}
            onDraft={(value) => {
              sloganDraftRef.current = value;
              setSloganDraft(value);
              publishShareSlogan(value);
            }}
            onCommit={(value) => {
              const next = saveSlogan(value);
              sloganDraftRef.current = next;
              setSloganDraft(next);
              setSlogan(next);
              if (next === slogan) return;
              void writeShareSlogan(db, next, nowMs(), false).then(setSlogan);
            }}
            onReset={() => {
              sloganDraftRef.current = DEFAULT_SHARE_SLOGAN;
              setSloganDraft(DEFAULT_SHARE_SLOGAN);
              setSlogan(DEFAULT_SHARE_SLOGAN);
              void writeShareSlogan(db, DEFAULT_SHARE_SLOGAN, nowMs(), false).then(setSlogan);
            }}
          />
        </View>
        <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.text3, fontSize: px(12) }}>关于 · 回首</Text>
          <Text style={{ color: palette.text3, fontSize: px(12) }}>版本 {version}</Text>
        </View>
        <Text style={{ marginTop: 12, color: palette.accent, fontSize: px(12), fontWeight: '700', letterSpacing: 1 }}>开源声明</Text>
        {OPEN_SOURCE_NOTICES.map((notice) => (
          <View key={notice.name} style={{ marginTop: 12 }}>
            <Text style={{ color: palette.text, fontSize: px(14), lineHeight: px(20) }}>{notice.name} · {notice.license}</Text>
            <Text style={{ marginTop: 4, color: palette.text2, fontSize: px(13), lineHeight: px(18) }}>{notice.summary}</Text>
          </View>
        ))}
        <Pressable accessibilityRole="button" onPress={() => setLicenseOpen((value) => !value)} style={{ marginTop: 8, minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: palette.accent, fontSize: px(13) }}>{licenseOpen ? '收起 OFL 全文' : '查看 SIL Open Font License 1.1 全文'}</Text>
        </Pressable>
        {licenseOpen ? <Text style={{ color: palette.text2, fontSize: px(12), lineHeight: px(18) }}>{OFL_TEXT}</Text> : null}
      </ScrollView>
      <Dialog
        visible={pending != null}
        title="用这份备份恢复？"
        icon="upload"
        inset={28}
        body={pending ? `导出于 ${formatDateTime(pending.backup.exportedAt, now, timeZone)}` : ''}
        cancelLabel="取消"
        confirmLabel="替换并恢复"
        danger
        busy={busy}
        busyLabel="正在恢复…"
        backdropCloses={!busy}
        onCancel={() => { if (!busy) setPending(null); }}
        onConfirm={() => void restore()}>
        {pending ? (
          <View style={{ marginTop: 12 }}>
            {pending.backup.works.length === 0 ? <Text style={{ color: palette.danger, fontWeight: '600', textAlign: 'center', marginBottom: 6 }}>这份备份里没有作品，恢复后本机的数据会全部清空</Text> : null}
            <Text style={{ textAlign: 'center', color: palette.text2, fontSize: px(13), lineHeight: px(19) }}>备份文件　{pending.backup.works.length} 部作品 · {pending.backup.entries.length} 条记录</Text>
            <Text style={{ textAlign: 'center', color: palette.text2, fontSize: px(13), lineHeight: px(19) }}>这台手机　{works} 部作品 · {entries} 条记录</Text>
            <Text style={{ marginTop: 8, textAlign: 'center', color: palette.text2, fontSize: px(13.5), lineHeight: px(21) }}>恢复会替换现在的全部数据，恢复前会自动备份一份。</Text>
          </View>
        ) : null}
      </Dialog>
      <Dialog visible={bad != null} title={bad ?? ''} icon="filex" iconTone="danger" body="当前数据没有任何改动。" cancelLabel="取消" confirmLabel="重新选择" onCancel={() => setBad(null)} onConfirm={() => { setBad(null); void chooseFile(); }} />
      <Dialog visible={watchlog} title="这是 WatchLog 的备份，回首不能导入" icon="alert" iconTone="danger" body="当前数据没有任何改动。" cancelLabel="取消" confirmLabel="重新选择" onCancel={() => setWatchlog(false)} onConfirm={() => { setWatchlog(false); void chooseFile(); }} />
    </View>
  );
}

function Group({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  return <View style={{ marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.cardLine, backgroundColor: palette.card, overflow: 'hidden' }}>{children}</View>;
}

function Row({ icon, title, subtitle, onPress }: { icon: 'download' | 'upload' | 'categories'; title: string; subtitle: string; onPress: () => void }) {
  const { palette } = useTheme();
  const px = usePx();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? palette.surfacePressed : 'transparent' })}>
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={palette.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: palette.text, fontSize: px(16), fontWeight: '500' }}>{title}</Text>
        <Text style={{ color: palette.text3, fontSize: px(12), lineHeight: px(16) }}>{subtitle}</Text>
      </View>
      <Icon name="arrow" size={18} color={palette.text3} />
    </Pressable>
  );
}

const OFL_TEXT = `Copyright 2014-2021 Adobe, with Reserved Font Name 'Source'.

This Font Software is licensed under the SIL Open Font License, Version 1.1.
https://openfontlicense.org

The OFL allows the licensed fonts to be used, studied, modified and redistributed freely as long as they are not sold by themselves. The fonts, including any derivative works, can be bundled, embedded, redistributed and/or sold with any software provided that any reserved names are not used by derivative works. Noto Serif SC is bundled with 回首 under this license.`;
