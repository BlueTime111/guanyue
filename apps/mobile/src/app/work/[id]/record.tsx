import { useLocalSearchParams } from 'expo-router';

import { RecordForm } from '@/screens/RecordForm';

export default function NewRecordScreen() {
  const { id, debugImages } = useLocalSearchParams<{ id: string; debugImages?: string }>();
  const parsed = typeof debugImages === 'string' ? Number(debugImages) : undefined;
  return <RecordForm workId={id} debugImages={typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined} />;
}
