import GraphemerImport from 'graphemer';

/**
 * 全 App 只用 graphemer 1.4.0 计字素簇。
 * Hermes 没有 Intl.Segmenter，这里也不使用它。
 * 这个包的 CJS 导出在 Node ESM 里会多包一层 default，两种形状都接。
 */
interface Splitter {
  countGraphemes(value: string): number;
  splitGraphemes(value: string): string[];
}

function splitterCtor(value: unknown): (new () => Splitter) | null {
  if (typeof value === 'function') return value as new () => Splitter;
  if (value && typeof value === 'object' && 'default' in value) {
    return splitterCtor((value as { default: unknown }).default);
  }
  return null;
}

const Ctor = splitterCtor(GraphemerImport);
if (!Ctor) throw new Error('graphemer 没有正确加载');
const splitter = new Ctor();

export function countGraphemes(value: string): number {
  return splitter.countGraphemes(value);
}

export function splitGraphemes(value: string): string[] {
  return splitter.splitGraphemes(value);
}
