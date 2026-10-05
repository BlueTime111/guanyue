import { Platform } from 'react-native';

import { readBootQuery } from './bootQuery';

jest.mock('react-native', () => ({
  Platform: { OS: 'web' },
}));

describe('readBootQuery', () => {
  const previousWindow = global.window;

  afterEach(() => {
    global.window = previousWindow;
    Platform.OS = 'web';
  });

  it('window 没有 location 时返回空启动参数', () => {
    Platform.OS = 'web';
    global.window = {} as Window & typeof globalThis;
    expect(readBootQuery()).toEqual({ seed: false });
  });

  it('原生不读 window.location', () => {
    Platform.OS = 'android';
    global.window = {} as Window & typeof globalThis;
    expect(readBootQuery()).toEqual({ seed: false });
  });
});
