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
  game: string;
  danger: string;
  line: string;
  surface: string;
  surface2: string;
  /** 缺图占位底。只用于读不到的图片槽，不替代 surface2。 */
  imageMissing: string;
  /** 超长竖图 contain 时左右留边。 */
  imgMat: string;
  /** 透明 PNG 的像素洞。浅色和深色都是纯白，不跟 img-mat 走。 */
  alphaMat: string;
  /** 分享图外圈 32px。 */
  shareMat: string;
  /** 分享图票根轮廓 2px。 */
  shareEdge: string;
  /** 分享页脚「回首」。浅色 #676C66，深色 #8E968F。 */
  shareBrand: string;
  /** 票根投影。浅色沿用 1px 软影，深色沿用 2px 重影。 */
  ticketShadow: string;
  /** 全屏原图底。不跟卡片色走。 */
  viewerScrim: string;
  surface3: string;
  surfaceDisabled: string;
  lineRow: string;
  lineField: string;
  track: string;
  placeholder: string;
  text4: string;
  tabIdle: string;
  accentPress: string;
  accentSoft: string;
  accentLine: string;
  dangerPress: string;
  dangerInk: string;
  dangerSoft: string;
  mangaBg: string;
  movieBg: string;
  seriesBg: string;
  gameBg: string;
  toastFg: string;
  toastFg2: string;
  toastOk: string;
  toastErr: string;
  scrim: string;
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
  game: '#6B4A78',
  danger: '#B23A2E',
  line: '#E4DFD3',
  surface: '#FFFEFA',
  surface2: '#F1EEE6',
  imageMissing: '#E8E4DC',
  imgMat: '#ECE8DE',
  alphaMat: '#FFFFFF',
  shareMat: '#E6E1D5',
  shareEdge: '#D6D0C1',
  shareBrand: '#676C66',
  ticketShadow: 'rgba(60, 50, 30, 0.06)',
  viewerScrim: '#000000',
  surface3: '#2B3530',
  surfaceDisabled: '#EEEBE3',
  lineRow: '#ECE8DE',
  lineField: '#D8D2C4',
  track: '#D3CCBD',
  placeholder: '#66625A',
  text4: '#ABA597',
  tabIdle: '#5E5A50',
  accentPress: '#2A4C3A',
  accentSoft: '#E9EFE5',
  accentLine: 'rgba(52,94,72,0.22)',
  dangerPress: '#962F25',
  dangerInk: '#FFFFFF',
  dangerSoft: '#F9EAE6',
  mangaBg: '#EAF0E6',
  movieBg: '#F4EADF',
  seriesBg: '#E5ECF0',
  gameBg: '#EFE8F1',
  toastFg: '#F4F3EE',
  toastFg2: '#C3C9C1',
  toastOk: '#A9D3B8',
  toastErr: '#F0A090',
  scrim: 'rgba(35,46,40,0.36)',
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
  game: '#CDB0DD',
  danger: '#F38D86',
  line: '#363E47',
  surface: '#272E36',
  surface2: '#313840',
  imageMissing: '#3A3A3A',
  imgMat: '#1E242B',
  alphaMat: '#FFFFFF',
  shareMat: '#0B0D10',
  shareEdge: '#3B434D',
  shareBrand: '#8E968F',
  ticketShadow: 'rgba(0, 0, 0, 0.55)',
  viewerScrim: '#000000',
  surface3: '#363E47',
  surfaceDisabled: '#1F242A',
  lineRow: '#2F363E',
  lineField: '#3E4650',
  track: '#4A535D',
  placeholder: '#ADA89C',
  text4: '#626A73',
  tabIdle: '#ADA89C',
  accentPress: '#6FA383',
  accentSoft: 'rgba(134,188,154,0.14)',
  accentLine: 'rgba(134,188,154,0.28)',
  dangerPress: '#D2625B',
  dangerInk: '#2B0B09',
  dangerSoft: 'rgba(243,141,134,0.12)',
  mangaBg: 'rgba(156,203,174,0.16)',
  movieBg: 'rgba(227,185,143,0.16)',
  seriesBg: 'rgba(158,194,219,0.16)',
  gameBg: 'rgba(205,176,221,0.16)',
  toastFg: '#FFFFFF',
  toastFg2: '#B9B4A8',
  toastOk: '#86BC9A',
  toastErr: '#EF7B73',
  scrim: 'rgba(0,0,0,0.55)',
};

/** 编辑页删除钮。深浅色同一套：圆底 #232E28、不透明度 0.9，× 为白色，不跟着主题反色。 */
export const REMOVE_BADGE_BACKGROUND = 'rgba(35, 46, 40, 0.9)';
export const REMOVE_MARK_COLOR = '#FFFFFF';
/** 看原图关闭钮底。#000 的 50%，叉本身用 REMOVE_MARK_COLOR，不跟着变淡。 */
export const ORIGINAL_CLOSE_BACKGROUND = 'rgba(0, 0, 0, 0.5)';
export const REMOVE_BADGE_DIAMETER = 22;
export const REMOVE_BADGE_INSET = 6;
export const REMOVE_BADGE_HIT = 48;
/** 列表封面 1px 内描边。浅色照片和卡片分开。 */
export const COVER_STROKE_LIGHT = 'rgba(0,0,0,0.10)';
export const COVER_STROKE_DARK = 'rgba(255,255,255,0.09)';

export type ColorScheme = 'light' | 'dark';

export function paletteFor(scheme: ColorScheme): Palette {
  return scheme === 'dark' ? darkPalette : lightPalette;
}

/** 已有主题就用它；读不到（数据库或设置失败）时用系统深浅色。 */
export function schemeOrSystem(provided: ColorScheme | null | undefined, system: string | null | undefined): ColorScheme {
  if (provided === 'dark' || provided === 'light') return provided;
  return system === 'dark' ? 'dark' : 'light';
}
