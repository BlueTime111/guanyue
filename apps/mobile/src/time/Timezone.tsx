import { createContext, useContext, type ReactNode } from 'react';

import { usePhoneTimeZone } from '@/hooks/usePhoneTimeZone';

interface PhoneTime {
  timeZone: string;
  now: number;
}

const TimezoneContext = createContext<PhoneTime | null>(null);

/** 全应用共用手机时区。回前台重读，跨过午夜时 now 更新，分组跟着重算。 */
export function TimezoneProvider({ children }: { children: ReactNode }) {
  const value = usePhoneTimeZone();
  return <TimezoneContext.Provider value={value}>{children}</TimezoneContext.Provider>;
}

export function usePhoneTime(): PhoneTime {
  const value = useContext(TimezoneContext);
  if (!value) throw new Error('usePhoneTime 需要放在 TimezoneProvider 里');
  return value;
}
