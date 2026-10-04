/** FlatList 有 ListHeaderComponent 时，吸顶下标从 1 起算。 */
export function stickyHeaderIndices(kinds: readonly string[], stickyKind: string, listHeader: boolean): number[] {
  const offset = listHeader ? 1 : 0;
  return kinds.flatMap((kind, index) => (kind === stickyKind ? [index + offset] : []));
}
