import { createContext, useContext, type ReactNode } from 'react';

const FontContext = createContext<string | undefined>(undefined);

export function FontProvider({ serif, children }: { serif?: string; children: ReactNode }) {
  return <FontContext.Provider value={serif}>{children}</FontContext.Provider>;
}

/** 思源宋体。加载失败时是 undefined，文字回退到系统黑体。 */
export function useSerif(): string | undefined {
  return useContext(FontContext);
}
