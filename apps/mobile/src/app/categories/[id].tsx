import { useLocalSearchParams } from 'expo-router';

import { CategoryForm } from '@/screens/CategoryForm';

export default function EditCategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CategoryForm mode="edit" categoryId={typeof id === 'string' ? id : id?.[0]} />;
}
