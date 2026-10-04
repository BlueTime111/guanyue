import { useEffect, useState } from 'react';

type Listener = () => void;

const listeners = new Set<Listener>();

export function notifyChanged(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDataSignal(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeChanged(() => setVersion((current) => current + 1)), []);
  return version;
}
