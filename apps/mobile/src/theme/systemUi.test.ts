import { readFileSync } from 'fs';
import { join } from 'path';

describe('根背景跟随主题（P5-7）', () => {
  it('app.json 跟随系统外观，根布局用当前页面背景设系统底色', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8')) as {
      expo: { userInterfaceStyle?: string; android?: { versionCode?: number } };
    };
    const pkg = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
    };
    const layout = readFileSync(join(__dirname, '../app/_layout.tsx'), 'utf8');
    expect(app.expo.userInterfaceStyle).toBe('automatic');
    expect(app.expo.android?.versionCode).toBe(10);
    expect(pkg.dependencies['expo-system-ui']).toBeTruthy();
    expect(layout).toContain('expo-system-ui');
    expect(layout).toMatch(/setBackgroundColorAsync\(\s*palette\.bg\s*\)/);
  });
});
