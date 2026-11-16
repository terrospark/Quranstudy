import { useLocalSearchParams } from 'expo-router';
import { TargetForm } from '../../src/features/family/TargetForm';

export default function FamilyTargetRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id ? <TargetForm learnerId={id} /> : null;
}
