import { useLocalSearchParams } from 'expo-router';

import { RecordForm } from '@/screens/RecordForm';

export default function NewRecordScreen() {
  const params = useLocalSearchParams<{ id: string; debugImages?: string; importStill?: string; stageStill?: string }>();
  // 正式包不解析调试参数。开发版才种草稿图、才从缓存静图走选图写入。
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const parsed = typeof params.debugImages === 'string' ? Number(params.debugImages) : undefined;
    const still = typeof params.importStill === 'string' ? params.importStill : undefined;
    const stage = typeof params.stageStill === 'string' ? params.stageStill : undefined;
    return (
      <RecordForm
        workId={params.id}
        debugImages={typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined}
        importStill={still}
        stageStill={stage}
      />
    );
  }
  return <RecordForm workId={params.id} />;
}
