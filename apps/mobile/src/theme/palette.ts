/** 色值与 design/v0.3/SPEC.md §1.1、§1.2.1 一致。 */

export interface Palette {
  bg: string;
  card: string;
  cardLine: string;
  perf: string;
  stamp: string;
  text: string;
  text2: string;
  text3: string;
  accent: string;
  accentInk: string;
  surfacePressed: string;
  guide: string;
  guideOn: string;
  manga: string;
  movie: string;
  series: string;
  danger: string;
  line: string;
}

export const lightPalette: Palette = {
  bg: '#F6F4EE',
  card: '#FFFEFA',
  cardLine: '#E4DFD3',
  perf: '#C9C1AF',
  stamp: '#345E48',
  text: '#232E28',
  text2: '#5E5A50',
  text3: '#66625A',
  accent: '#345E48',
  accentInk: '#FFFFFF',
  surfacePressed: '#E8E4DA',
  guide: '#E9E4D8',
  guideOn: '#345E48',
  manga: '#345E48',
  movie: '#87552F',
  series: '#3D5D72',
  danger: '#B23A2E',
  line: '#E4DFD3',
};

export const darkPalette: Palette = {
  bg: '#121519',
  card: '#272E36',
  cardLine: '#3B434D',
  perf: '#5A636D',
  stamp: '#86BC9A',
  text: '#F2F0EA',
  text2: '#B9B4A8',
  text3: '#ADA89C',
  accent: '#86BC9A',
  accentInk: '#0F2418',
  surfacePressed: '#343B44',
  guide: '#343C45',
  guideOn: '#86BC9A',
  manga: '#9CCBAE',
  movie: '#E3B98F',
  series: '#9EC2DB',
  danger: '#F38D86',
  line: '#363E47',
};

export type ColorScheme = 'light' | 'dark';

export function paletteFor(scheme: ColorScheme): Palette {
  return scheme === 'dark' ? darkPalette : lightPalette;
}
