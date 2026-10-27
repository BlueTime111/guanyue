import { execFileSync } from 'child_process';
import { readFileSync, readdirSync, writeFileSync } from 'fs';
import { join } from 'path';

import { interpretBackup, packBackupZip } from './zip';

const ROOT = join(process.cwd(), 'src/backup');
const OUT = process.env.BACKUP_MEASURE_DIR ?? '/tmp/vc15i-backup';

function procHwmKb(): number {
  const status = readFileSync('/proc/self/status', 'utf8');
  return Number(/VmHWM:\s+(\d+)/.exec(status)?.[1] ?? 0);
}

describe('大备份的内存', () => {
  it('导出先把全部文件放进同一个对象，再一次性 zipSync', () => {
    const source = readFileSync(join(ROOT, 'zip.ts'), 'utf8');
    const pack = source.slice(source.indexOf('export function packBackupZip'), source.indexOf('function unreadable'));
    expect(pack).toContain("entries[path] = bytes");
    expect(pack).toContain('return zipSync(entries');
    const open = source.slice(source.indexOf('function openZip'), source.indexOf('function filesFor'));
    expect(open).toContain('unzipSync');
  });

  const measure = process.env.MEASURE_BACKUP === '1' ? it : it.skip;
  measure('100 张 1920 边的截图 PNG：导出和导入的体积、耗时、峰值内存', () => {
    execFileSync('python3', [join(process.cwd(), 'scripts/make-screenshot-pngs.py'), OUT], { stdio: 'inherit' });
    const names = readdirSync(OUT).filter((name) => name.endsWith('.png')).sort();
    expect(names).toHaveLength(100);
    const files: Record<string, Uint8Array> = {};
    const entries = [];
    let raw = 0;
    for (let index = 0; index < names.length; index += 3) {
      const entryId = `e${index / 3}`;
      const images: string[] = [];
      for (const name of names.slice(index, index + 3)) {
        const bytes = readFileSync(join(OUT, name));
        const path = `images/${entryId}/${images.length}.png`;
        files[path] = bytes;
        images.push(path);
        raw += bytes.byteLength;
      }
      entries.push({
        id: entryId,
        workId: 'w1',
        note: `截图 ${entryId}`,
        recordedAt: 20 + index,
        updatedAt: 20 + index,
        images,
      });
    }
    const backup = {
      app: 'guanyue',
      schemaVersion: 2,
      exportedAt: 30,
      works: [{ id: 'w1', title: '截图合集', type: 'SERIES', createdAt: 10, updatedAt: 10 }],
      entries,
    };
    const before = procHwmKb();
    const exportStart = process.hrtime.bigint();
    const packed = packBackupZip(JSON.stringify(backup), files);
    const exportMs = Number(process.hrtime.bigint() - exportStart) / 1e6;
    const afterExport = procHwmKb();
    const importStart = process.hrtime.bigint();
    const parsed = interpretBackup(packed);
    const importMs = Number(process.hrtime.bigint() - importStart) / 1e6;
    const afterImport = procHwmKb();
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.entries).toHaveLength(entries.length);
    expect(Object.keys(parsed.files)).toHaveLength(100);
    const sample = JSON.parse(readFileSync(join(OUT, 'sample-sizes.json'), 'utf8')) as { png: number; jpeg: number; width: number; height: number };
    const report = {
      images: 100,
      stored: `${sample.width}x${sample.height}`,
      rawPngBytes: raw,
      zipBytes: packed.byteLength,
      exportMs: Math.round(exportMs),
      importMs: Math.round(importMs),
      hwmBeforeKb: before,
      hwmAfterExportKb: afterExport,
      hwmAfterImportKb: afterImport,
      samplePngBytes: sample.png,
      sampleJpegBytes: sample.jpeg,
      pngOverJpeg: Number((sample.png / sample.jpeg).toFixed(2)),
    };
    console.log(JSON.stringify(report));
    writeFileSync('/opt/cursor/artifacts/vc15i/backup-measure.json', JSON.stringify(report, null, 2));
    expect(report.zipBytes).toBeGreaterThan(0);
    expect(report.images).toBe(100);
  }, 180000);
});
