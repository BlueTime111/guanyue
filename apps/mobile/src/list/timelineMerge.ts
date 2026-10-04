export function mergeIfCurrent<T extends { id: string }>(
  token: number,
  currentToken: number,
  existing: readonly T[],
  incoming: readonly T[],
): T[] | null {
  if (token !== currentToken) return null;
  const seen = new Set(existing.map((item) => item.id));
  return [...existing, ...incoming.filter((item) => !seen.has(item.id))];
}
