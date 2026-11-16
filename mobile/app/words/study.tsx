import { useLocalSearchParams } from 'expo-router';
import { WordStudyScreen } from '../../src/features/words/WordStudyScreen';

/** The route param may arrive URI-encoded; a stray `%` must not crash the page. */
function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function WordStudyRoute() {
  const { lemma } = useLocalSearchParams<{ lemma?: string | string[] }>();
  const raw = Array.isArray(lemma) ? (lemma[0] ?? '') : (lemma ?? '');
  return <WordStudyScreen lemma={decode(raw)} />;
}
