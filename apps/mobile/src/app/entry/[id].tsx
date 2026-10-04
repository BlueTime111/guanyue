import { useLocalSearchParams } from 'expo-router';

import { RecordForm } from '@/screens/RecordForm';

export default function EditRecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecordForm entryId={id} />;
}
