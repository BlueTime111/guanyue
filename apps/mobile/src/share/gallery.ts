type NativeGallery = {
  saveToGallery(fileUri: string, fileName: string): Promise<void>;
  migrateOwnedAlbum(): Promise<void>;
};

/** 写入系统相册。原生模块只在真正保存时加载，测试里可以换成 mock。 */
export function saveToGallery(fileUri: string, fileName: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireNativeModule } = require('expo-modules-core') as {
    requireNativeModule: (moduleName: string) => NativeGallery;
  };
  return requireNativeModule('GuanyueGallery').saveToGallery(fileUri, fileName);
}

/** 把本 App 写在 Pictures/观阅 的图搬到 Pictures/回首。单张失败由原生留下，整次失败则抛出。 */
export function migrateOwnedAlbum(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireNativeModule } = require('expo-modules-core') as {
    requireNativeModule: (moduleName: string) => NativeGallery;
  };
  return requireNativeModule('GuanyueGallery').migrateOwnedAlbum();
}
