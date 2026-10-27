import { builtinCategories } from '@guanyue/shared';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState, type ReactNode } from 'react';

import { CategoryStateProvider } from '@/category/catalog';
import { listCategories } from '@/db/repository';
import { useDataSignal } from '@/db/signal';

/** 必须放在 SQLiteProvider 里面。分类还没读出来时 ready 是 false。 */
export function CategoryProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const version = useDataSignal();
  const [state, setState] = useState<{ categories: ReturnType<typeof builtinCategories>; ready: boolean }>({
    categories: builtinCategories(),
    ready: false,
  });
  useEffect(() => {
    let cancel = false;
    listCategories(db).then((rows) => {
      if (!cancel) setState({ categories: rows.length > 0 ? rows : builtinCategories(), ready: true });
    });
    return () => {
      cancel = true;
    };
  }, [db, version]);
  return <CategoryStateProvider value={state}>{children}</CategoryStateProvider>;
}
