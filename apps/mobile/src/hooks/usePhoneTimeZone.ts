import { msUntilNextMidnight, zonedParts } from '@guanyue/shared';
import * as Localization from 'expo-localization';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** 每次读取都问系统，不把时区写死，也不沿用上一次的缓存。 */
export function readPhoneTimeZone(): string {
  const calendar = Localization.getCalendars()[0];
  const timeZone = calendar?.timeZone;
  if (typeof timeZone === 'string' && timeZone.length > 0) return timeZone;
  return 'UTC';
}

/** 时区变了，或在该时区里跨过了日历日，才需要让分组和「今年」重算。 */
export function phoneTimeShouldUpdate(previousZone: string, previousNow: number, nextZone: string, nextNow: number): boolean {
  if (previousZone !== nextZone) return true;
  const before = zonedParts(previousNow, previousZone);
  const after = zonedParts(nextNow, nextZone);
  return before.year !== after.year || before.month !== after.month || before.day !== after.day;
}

/**
 * 冷启动读一次手机时区。回到前台时，只有日期或时区变了才更新。
 * 前台跨过该时区的午夜时，now 会更新，分组和「今年」跟着重算。
 */
export function usePhoneTimeZone(): { timeZone: string; now: number } {
  const [timeZone, setTimeZone] = useState(readPhoneTimeZone);
  const [now, setNow] = useState(() => Date.now());
  const zoneRef = useRef(timeZone);
  const nowRef = useRef(now);
  zoneRef.current = timeZone;
  nowRef.current = now;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const nextZone = readPhoneTimeZone();
      const nextNow = Date.now();
      if (!phoneTimeShouldUpdate(zoneRef.current, nowRef.current, nextZone, nextNow)) return;
      if (nextZone !== zoneRef.current) setTimeZone(nextZone);
      setNow(nextNow);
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

  return useMemo(() => ({ timeZone, now }), [timeZone, now]);
}
