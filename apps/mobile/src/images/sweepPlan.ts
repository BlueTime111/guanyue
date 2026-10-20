/** 冷启动要删的分享临时图。旧的固定文件名、改名前的「观阅-分享-」也算。 */
export function isShareTempFileName(name: string): boolean {
  return name === 'guanyue-share.png' || /^(观阅|回首)-分享-\d{4}-\d{2}-\d{2}-\d{6}\.png$/.test(name);
}

/**
 * 正式图片目录里没有数据库引用的文件，以及选图临时目录。
 * `images/.incoming` 留给「库已提交但图片还没归位」的恢复，冷启动不删。
 */
export function startupImageDeletes(paths: readonly string[], referenced: ReadonlySet<string>): string[] {
  return paths.filter((path) => {
    if (path.startsWith('images/tmp/')) return true;
    if (path.startsWith('images/.incoming/')) return false;
    if (!path.startsWith('images/')) return false;
    return !referenced.has(path);
  });
}

export function startupShareDeletes(cacheNames: readonly string[]): string[] {
  return cacheNames.filter(isShareTempFileName);
}
