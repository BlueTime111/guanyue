import { Ionicons } from '@expo/vector-icons';
import type { StyleProp, TextStyle } from 'react-native';

const NAMES = {
  book: 'book-outline',
  manga: 'book-outline',
  film: 'film-outline',
  tv: 'tv-outline',
  history: 'time-outline',
  search: 'search',
  close: 'close',
  plus: 'add',
  back: 'chevron-back',
  more: 'ellipsis-horizontal',
  sort: 'swap-vertical',
  filter: 'options-outline',
  check: 'checkmark',
  clock: 'time-outline',
  lock: 'lock-closed-outline',
  info: 'information-circle-outline',
  alert: 'alert-circle-outline',
  pen: 'create-outline',
  trash: 'trash-outline',
  download: 'download-outline',
  upload: 'cloud-upload-outline',
  phone: 'phone-portrait-outline',
  db: 'server-outline',
  arrow: 'chevron-forward',
  down: 'chevron-down',
  file: 'document-outline',
} as const;

export type IconName = keyof typeof NAMES;

/** 图标尺寸和线宽固定，不跟系统字号放大。 */
export function Icon({ name, size = 20, color, style }: { name: IconName; size?: number; color: string; style?: StyleProp<TextStyle> }) {
  return <Ionicons name={NAMES[name]} size={size} color={color} allowFontScaling={false} style={style} />;
}
