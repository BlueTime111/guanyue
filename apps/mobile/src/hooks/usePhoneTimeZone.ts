import { msUntilNextMidnight } from '@guanyue/shared';
import * as Localization from 'expo-localization';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** 每次读取都问系统，不把时区写死，也不沿用上一次的缓存。 */
export function readPhoneTimeZone(): string {
  const calendar = Localization.getCalendars()[0];
  const timeZone = calendar?.timeZone;
  if (typeof timeZone === 'string' && timeZone.length > 0) return timeZone;
  return 'UTC';
}

/**
 * 冷启动和每次回到前台都重新读手机时区。
 * 前台跨过该时区的午夜时，now 会更新，分组和「今年」跟着重算。
 */
export function usePhoneTimeZone(): { timeZone: string; now: number } {
  const [timeZone, setTimeZone] = useState(readPhoneTimeZone);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setTimeZone(readPhoneTimeZone());
      setNow(Date.now());
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const current = Date.now();
      setNow(current);
      timer = setTimeout(arm, msUntilNextMidnight(current, timeZone));
    };
    arm();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [timeZone]);

  return { timeZone, now };
}
