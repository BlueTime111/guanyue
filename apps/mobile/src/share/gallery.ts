type NativeGallery = {
  saveToGallery(fileUri: string, fileName: string): Promise<void>;
};

/** 写入系统相册。原生模块只在真正保存时加载，测试里可以换成 mock。 */
export function saveToGallery(fileUri: string, fileName: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireNativeModule } = require('expo-modules-core') as {
    requireNativeModule: (moduleName: string) => NativeGallery;
  };
  return requireNativeModule('GuanyueGallery').saveToGallery(fileUri, fileName);
}
