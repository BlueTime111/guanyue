import { useLocalSearchParams } from 'expo-router';

import { WorkForm } from '@/screens/WorkForm';

export default function EditWorkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WorkForm mode="edit" workId={id} />;
}
