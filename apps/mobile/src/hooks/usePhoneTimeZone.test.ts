jest.mock('expo-localization', () => ({ getCalendars: () => [{ timeZone: 'UTC' }] }));
jest.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));

import { phoneTimeShouldUpdate } from './usePhoneTimeZone';

const HOUR = 60 * 60 * 1000;

describe('手机时区', () => {
  it('同一天同一时区不更新，跨日或换时区才更新', () => {
    const morning = Date.UTC(2026, 9, 7, 2, 0, 0);
    expect(phoneTimeShouldUpdate('Asia/Shanghai', morning, 'Asia/Shanghai', morning + HOUR)).toBe(false);
    expect(phoneTimeShouldUpdate('Asia/Shanghai', morning, 'Asia/Shanghai', morning + 20 * HOUR)).toBe(true);
    expect(phoneTimeShouldUpdate('Asia/Shanghai', morning, 'America/New_York', morning)).toBe(true);
  });
});