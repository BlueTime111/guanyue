import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('相册搬家原生路径', () => {
  it('单张搬不动时其余继续，查询失败或有残留都不记完成，也不弹窗', () => {
    const kotlin = readFileSync(
      join(process.cwd(), 'modules/guanyue-gallery/android/src/main/java/expo/modules/guanyuegallery/GuanyueGalleryModule.kt'),
      'utf8',
    );
    const body = kotlin.slice(kotlin.indexOf('AsyncFunction("migrateOwnedAlbum")'), kotlin.indexOf('private fun openSource'));
    expect(body).toContain('arrayOf("Pictures/观阅/%"');
    expect(body).not.toContain('Pictures/观阅%"');
    expect(body).toContain('?: throw CodedException("没有读到相册")');
    expect(body).not.toContain('?: return@AsyncFunction');
    const loop = body.indexOf('while (it.moveToNext())');
    const caught = body.indexOf('stuck = true');
    const giveUp = body.indexOf('if (stuck) throw CodedException("有图片没有搬完")');
    expect(loop).toBeGreaterThan(0);
    expect(caught).toBeGreaterThan(loop);
    expect(giveUp).toBeGreaterThan(caught);
    expect(body).not.toContain('createWriteRequest');
    expect(body).not.toContain('AlertDialog');
    expect(body).toContain('继续搬后面的');
  });
});
