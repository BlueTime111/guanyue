/** 详情和时间线记录「更多」的固定顺序。 */
export const ENTRY_MENU_LABELS = ['分享', '编辑', '删除'] as const;

export function entryMenuLabels(): readonly string[] {
  return ENTRY_MENU_LABELS;
}
