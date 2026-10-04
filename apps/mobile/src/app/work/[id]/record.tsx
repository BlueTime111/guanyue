import { useLocalSearchParams } from 'expo-router';

import { RecordForm } from '@/screens/RecordForm';

export default function NewRecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecordForm workId={id} />;
}
