import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '../..');

function sha256(rel: string): string {
  return createHash('sha256').update(readFileSync(join(ROOT, rel))).digest('hex');
}

describe('应用图标（P7-1）', () => {
  it('三个文件的 sha256 和 adaptiveIcon 配置', () => {
    expect(sha256('assets/images/icon.png')).toBe(
      'b079e9edda86f3188598364f31a48ee0a569f57a4a743f4e2f060f46b3d99cfa',
    );
    expect(sha256('assets/images/adaptive-icon.png')).toBe(
      '20a6a49700b6fa578485a69519e982a15800b89b35eecc72d4349a29c54c6fb6',
    );
    expect(sha256('assets/images/monochrome-icon.png')).toBe(
      '0607183f28d06fbd83a3d6f2f625a5ff8434caa393c3d279d867d02f7194fc08',
    );

    const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
      expo: {
        icon?: string;
        android?: { versionCode?: number; adaptiveIcon?: Record<string, string> };
      };
    };
    expect(app.expo.icon).toBe('./assets/images/icon.png');
    expect(app.expo.android?.versionCode).toBe(18);
    expect(app.expo.android?.adaptiveIcon).toEqual({
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#3F6B4F',
      monochromeImage: './assets/images/monochrome-icon.png',
    });
  });
});
