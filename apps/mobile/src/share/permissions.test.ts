import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('相册权限', () => {
  it('不申请相机和麦克风，并挡住存储和媒体读取', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8')) as {
      expo: { android: { blockedPermissions: string[] }; plugins: unknown[] };
    };
    expect(app.expo.android.blockedPermissions).toEqual(
      expect.arrayContaining([
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.CAMERA',
        'android.permission.RECORD_AUDIO',
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_MEDIA_VIDEO',
        'android.permission.READ_MEDIA_AUDIO',
      ]),
    );
    const picker = app.expo.plugins.find((item) => Array.isArray(item) && item[0] === 'expo-image-picker') as
      | [string, { cameraPermission?: boolean; microphonePermission?: boolean; photosPermission?: boolean }]
      | undefined;
    expect(picker?.[1]).toMatchObject({
      cameraPermission: false,
      microphonePermission: false,
      photosPermission: false,
    });
  });
});
