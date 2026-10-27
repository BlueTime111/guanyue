import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { StyleProp, TextStyle } from 'react-native';

const NAMES = {
  book: 'book-outline',
  manga: 'book-outline',
  film: 'film-outline',
  tv: 'tv-outline',
  gamepad: 'game-controller-outline',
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
  share: 'share-outline',
  copy: 'copy-outline',
  image: 'image-outline',
  categories: 'grid-outline',
  bookmark: 'bookmark-outline',
  library: 'library-outline',
  notes: 'musical-notes-outline',
  mic: 'mic-outline',
  ticket: 'ticket-outline',
  palette: 'color-palette-outline',
  camera: 'camera-outline',
  dice: 'dice-outline',
  football: 'football-outline',
  restaurant: 'restaurant-outline',
  airplane: 'airplane-outline',
  leaf: 'leaf-outline',
} as const;

/** Ionicons 没有带叉的文件。filex 用已安装的 MaterialCommunityIcons。 */
const COMMUNITY = {
  filex: 'file-cancel-outline',
} as const;

export type IconName = keyof typeof NAMES | keyof typeof COMMUNITY;

/** 图标尺寸和线宽固定，不跟系统字号放大。 */
export function Icon({ name, size = 20, color, style }: { name: IconName; size?: number; color: string; style?: StyleProp<TextStyle> }) {
  if (name === 'filex') {
    return <MaterialCommunityIcons name={COMMUNITY.filex} size={size} color={color} allowFontScaling={false} style={style} />;
  }
  return <Ionicons name={NAMES[name]} size={size} color={color} allowFontScaling={false} style={style} />;
}
