import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const VC5_USES_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.VIBRATE',
  'com.leonxgp.guanyue.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
];

describe('相册权限', () => {
  it('A48：挡住相机、麦克风和媒体读取，不比 vc5 多申请危险权限', () => {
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
    for (const name of [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ]) {
      expect(app.expo.android.blockedPermissions).toContain(name);
      expect(VC5_USES_PERMISSIONS).not.toContain(name);
    }
  });

  it('正式包没有调试用的相册旁路', () => {
    const picker = readFileSync(join(__dirname, '../images/pick.ts'), 'utf8');
    const form = readFileSync(join(__dirname, '../screens/RecordForm.tsx'), 'utf8');
    expect(picker).toContain('launchImageLibraryAsync');
    expect(picker).toContain('allowsMultipleSelection: remaining > 1');
    expect(picker).toContain('selectionLimit: remaining');
    expect(picker).not.toContain('allowsMultipleSelection: false');
    const batch = picker.slice(picker.indexOf('for (const asset of chosen.slice(0, remaining))'));
    const skipped = batch.slice(batch.indexOf('} catch (error) {'), batch.indexOf('return { paths, overflow, failure };'));
    expect(skipped).toContain('preferImagePickFailure');
    expect(skipped).not.toContain('return');
    expect(picker).toContain('SaveFormat.JPEG');
    expect(picker).toContain('stripJpegExif');
    expect(picker).not.toContain('WEBP');
    expect(picker).not.toContain('__DEV__');
    expect(form).not.toContain('__DEV__');
    expect(form).not.toContain('gallery-bypass');
  });
});
