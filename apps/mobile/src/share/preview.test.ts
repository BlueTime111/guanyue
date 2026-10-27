import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('分享预览文案', () => {
  const source = readFileSync(join(process.cwd(), 'src/share/SharePreview.tsx'), 'utf8');

  it('标题、按钮和复制成功提示用定稿', () => {
    expect(source).toContain('分享预览');
    expect(source).toContain('label="分享"');
    expect(source).toContain('label="复制文字"');
    expect(source).toContain("message: '已复制'");
    expect(source).toContain("message: '没有生成分享图，请再试一次'");
  });

  it('生成超过约 0.4 秒才在预览区转圈', () => {
    expect(source).toContain('setTimeout(() => setSlowPreview(true), 400)');
    expect(source).toContain('setTimeout(() => setSlowCapture(true), 400)');
    expect(source).toContain('accessibilityLabel="正在生成分享图"');
  });

  it('短票根仍导出长图，不写还有 N 张', () => {
    const ticket = readFileSync(join(process.cwd(), 'src/share/ShareTicket.tsx'), 'utf8');
    expect(ticket).not.toContain('记录了一次');
    expect(ticket).not.toContain('shareEmptyBodyLabel');
    expect(ticket).not.toContain('已编辑');
    expect(ticket).toContain('onLoaded={() => onImageLoad?.(`${path}-${index}`)}');
    expect(ticket).toContain('onFail={() => onImageError?.(`${path}-${index}`)}');
    expect(ticket).toContain('imageEpoch');
    expect(ticket).not.toContain('onSettle={() => onImageLoad?.(`${path}-${index}`)}');
    expect(ticket).not.toContain('还有');
    expect(ticket).not.toContain('切换主题');
  });

  it('长图跟随当前主题，预览页没有主题开关', () => {
    expect(source).toContain('useTheme()');
    expect(source).not.toContain('切换主题');
    expect(source).toContain('displayTime: when');
    expect(source).toContain('formatDateTime');
    expect(source).toContain('sharePreviewAccessibilityLabel');
    expect(source).not.toContain('正文…');
    expect(source).toContain('label="复制文字"');
    expect(source).not.toContain('label="复制文字" disabled={busy}');
    expect(source).toContain('label="保存到相册"');
    expect(source).toContain("message: '已保存到相册'");
    expect(source).toContain("message: '没有保存成功，请再试一次'");
    expect(source).toContain('startCaptureRef.current()');
    expect(source).toContain('sharePngFileName');
    expect(source).toContain('width: SHARE_CANVAS_WIDTH_PX');
  });
});

describe('记录表单添加图片', () => {
  const source = readFileSync(join(process.cwd(), 'src/screens/RecordForm.tsx'), 'utf8');
  const thumbs = readFileSync(join(process.cwd(), 'src/screens/DraftThumbs.tsx'), 'utf8');

  it('IMG-17 添加图片是虚线格，调顺序是前移和后移', () => {
    const cell = thumbs.slice(thumbs.indexOf('accessibilityLabel="添加图片"'), thumbs.indexOf('{ADD_TILE_LABEL}'));
    expect(cell).toContain("borderStyle: 'dashed'");
    expect(cell).toContain('palette.perf');
    expect(cell).toContain('palette.surfacePressed');
    expect(cell).toContain('IMAGE_DISPLAY_RADIUS_DP');
    expect(cell).toContain('disabled={Boolean(addDisabled)}');
    expect(cell).toContain('accessibilityState={{ disabled: Boolean(addDisabled) }}');
    expect(thumbs).toContain('images.length < IMAGE_MAX_PER_RECORD');
    expect(thumbs).toContain('>前移</Text>');
    expect(thumbs).toContain('>后移</Text>');
    expect(thumbs).toContain('strokeWidth={1.75}');
    expect(thumbs).not.toContain('>×</Text>');
    expect(thumbs).toContain('accessibilityLabel={`删除第 ${order} 张图片`}');
    expect(thumbs).toContain('REMOVE_BADGE_DIAMETER');
    expect(source).toContain('imagePickFailureMessage');
    const failure = source.slice(source.lastIndexOf('} catch {'), source.indexOf('leave(picking)'));
    expect(failure).toContain('imagePickFailureMessage');
    expect(failure).not.toContain('setNote');
    expect(failure).not.toContain('clearMemoryDraft');
    expect(thumbs).toContain('第 ${order} 张图片前移');
    expect(thumbs).toContain('第 ${order} 张图片后移');
    expect(source + thumbs).not.toContain('>上移</Text>');
    expect(source + thumbs).not.toContain('>下移</Text>');
    expect(source).toContain("message: '每条记录最多 3 张'");
    expect(source).not.toContain('>添加图片</Text>');
    expect(thumbs).toContain('accessibilityLabel="添加图片"');
    expect(thumbs).toContain('{ADD_TILE_LABEL}');
    expect(thumbs).not.toContain('>添加图片</Text>');
    expect(source).toContain('paperRowCount');
    expect(source).toContain('keyboardRevealOffset');
  });

  it('详情和时间线交给同一份分享参数，票根不写已编辑', () => {
    for (const file of ['src/app/work/[id]/index.tsx', 'src/app/timeline.tsx']) {
      const page = readFileSync(join(process.cwd(), file), 'utf8');
      const start = page.indexOf('<SharePreview');
      const block = page.slice(start, page.indexOf('/>', start));
      expect(block).toContain('recordedAt=');
      expect(block).toContain('images=');
      expect(block).toContain('imageRevision=');
      expect(block).not.toMatch(/updatedAt\s*=/);
    }
    const preview = readFileSync(join(process.cwd(), 'src/share/SharePreview.tsx'), 'utf8');
    const ticket = readFileSync(join(process.cwd(), 'src/share/ShareTicket.tsx'), 'utf8');
    expect(preview).toContain('formatDate(');
    expect(ticket).not.toContain('已编辑');
  });

  it('没有图片时不画空的图片区', () => {
    expect(source).not.toContain('最多 {IMAGE_MAX_PER_RECORD} 张');
    expect(source).not.toContain('>图片</Text>');
  });
});
