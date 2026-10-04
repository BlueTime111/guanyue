import type { TypeFilter } from './works';

export interface WorksSession {
  query: string;
  type: TypeFilter;
}

let session: WorksSession = { query: '', type: 'ALL' };

export function readWorksSession(): WorksSession {
  return session;
}

export function updateWorksSession(patch: Partial<WorksSession>): void {
  session = { ...session, ...patch };
}

export function resetWorksSession(): void {
  session = { query: '', type: 'ALL' };
}
