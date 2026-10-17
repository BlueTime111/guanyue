import { useLocalSearchParams } from 'expo-router';

import { RecordForm } from '@/screens/RecordForm';

export default function NewRecordScreen() {
  const { id, debugImages, importStill } = useLocalSearchParams<{ id: string; debugImages?: string; importStill?: string }>();
  const parsed = typeof debugImages === 'string' ? Number(debugImages) : undefined;
  const still = typeof importStill === 'string' ? importStill : undefined;
  return <RecordForm workId={id} debugImages={typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined} importStill={still} />;
}
