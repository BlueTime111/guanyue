import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const WEB_KEY = 'guanyue.backups.v1';

export interface BackupDirectory {
  listNames(): Promise<string[]>;
  read(name: string): Promise<string | null>;
  write(name: string, body: string): Promise<void>;
  readBytes(name: string): Promise<Uint8Array | null>;
  writeBytes(name: string, body: Uint8Array): Promise<void>;
  remove(name: string): Promise<void>;
}

function encodeBytes(body: Uint8Array): string {
  let text = '';
  for (const byte of body) text += String.fromCharCode(byte);
  return btoa(text);
}

function decodeBytes(body: string): Uint8Array | null {
  try {
    const binary = atob(body);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

function readWeb(): Record<string, string> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(WEB_KEY) ?? '{}') as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const map: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') map[key] = value;
    }
    return map;
  } catch {
    return {};
  }
}

function writeWeb(map: Record<string, string>): void {
  localStorage.setItem(WEB_KEY, JSON.stringify(map));
}

const webDirectory: BackupDirectory = {
  async listNames() {
    return Object.keys(readWeb());
  },
  async read(name) {
    const map = readWeb();
    return Object.prototype.hasOwnProperty.call(map, name) ? (map[name] ?? null) : null;
  },
  async write(name, body) {
    const map = readWeb();
    map[name] = body;
    writeWeb(map);
  },
  async readBytes(name) {
    const text = readWeb()[name];
    if (typeof text !== 'string') return null;
    if (text.startsWith('{') || text.startsWith('[')) return new TextEncoder().encode(text);
    return decodeBytes(text);
  },
  async writeBytes(name, body) {
    const map = readWeb();
    map[name] = encodeBytes(body);
    writeWeb(map);
  },
  async remove(name) {
    const map = readWeb();
    delete map[name];
    writeWeb(map);
  },
};

function nativeDirectory(): Directory {
  const dir = new Directory(Paths.document, 'backups');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const nativeStore: BackupDirectory = {
  async listNames() {
    return nativeDirectory()
      .list()
      .filter((entry): entry is File => entry instanceof File)
      .map((file) => file.name);
  },
  async read(name) {
    const file = new File(nativeDirectory(), name);
    if (!file.exists) return null;
    try {
      return await file.text();
    } catch {
      return null;
    }
  },
  async write(name, body) {
    const file = new File(nativeDirectory(), name);
    if (!file.exists) file.create();
    file.write(body);
  },
  async readBytes(name) {
    const file = new File(nativeDirectory(), name);
    if (!file.exists) return null;
    try {
      return await file.bytes();
    } catch {
      return null;
    }
  },
  async writeBytes(name, body) {
    const file = new File(nativeDirectory(), name);
    if (file.exists) file.delete();
    file.create();
    file.write(body);
  },
  async remove(name) {
    const file = new File(nativeDirectory(), name);
    if (file.exists) file.delete();
  },
};

export function backupDirectory(): BackupDirectory {
  return Platform.OS === 'web' ? webDirectory : nativeStore;
}
