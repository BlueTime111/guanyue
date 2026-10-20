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
      'a8b8667ed36772fd77ad8aa19ccaacabe28152938d90dcc6485ae792238ff012',
    );
    expect(sha256('assets/images/adaptive-icon.png')).toBe(
      '755fdd2bf5ef4a44f899ef998c8adff41d540af9c95fed7b8c99bc0c49c5ede1',
    );
    expect(sha256('assets/images/monochrome-icon.png')).toBe(
      'c65e38751410f8f9910a76181cd6b6205b3519d3ab096c925dfd34a5eea1dd02',
    );

    const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
      expo: {
        icon?: string;
        android?: { versionCode?: number; adaptiveIcon?: Record<string, string> };
      };
    };
    expect(app.expo.icon).toBe('./assets/images/icon.png');
    expect(app.expo.android?.versionCode).toBe(15);
    expect(app.expo.android?.adaptiveIcon).toEqual({
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#345E48',
      monochromeImage: './assets/images/monochrome-icon.png',
    });
  });
});
