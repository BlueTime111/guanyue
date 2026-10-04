import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { paletteFor, schemeOrSystem, type ColorScheme, type Palette } from './palette';

const ThemeContext = createContext<{ scheme: ColorScheme; palette: Palette } | null>(null);

export function ThemeProvider({
  children,
  forced,
}: {
  children: ReactNode;
  forced?: ColorScheme | null;
}) {
  const system = useColorScheme();
  const scheme: ColorScheme = forced ?? (system === 'dark' ? 'dark' : 'light');
  const value = useMemo(() => ({ scheme, palette: paletteFor(scheme) }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): { scheme: ColorScheme; palette: Palette } {
  const provided = useContext(ThemeContext);
  const system = useColorScheme();
  if (provided) return provided;
  const scheme = schemeOrSystem(null, system);
  return { scheme, palette: paletteFor(scheme) };
}
