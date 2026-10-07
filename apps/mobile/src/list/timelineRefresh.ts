/** 首屏还没有记录才转圈。已经画出列表之后静默换数据，不卸掉 FlatList。 */
export function beginTimelineRefresh(itemCount: number): { showSpinner: boolean } {
  return { showSpinner: itemCount === 0 };
}

/** 转圈只盖住空列表。有记录时即使这次请求还没回来，也继续显示原来的列表。 */
export function timelineShowsSpinner(loading: boolean, itemCount: number): boolean {
  return loading && itemCount === 0;
}
