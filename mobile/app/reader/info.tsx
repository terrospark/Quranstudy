import { useLocalSearchParams } from 'expo-router';
import { SurahInfoSheet } from '../../src/features/reader/SurahInfoSheet';
import { SurahInfoSheetSwift } from '../../src/features/reader/swift/SurahInfoSheetSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (Reader spec §4); the React Native sheet everywhere else. */
export default function SurahInfoRoute() {
  const { chapter = '0' } = useLocalSearchParams<{ chapter?: string }>();
  const chapterId = Number(chapter) || 0;
  return swiftUIScreens() ? <SurahInfoSheetSwift chapterId={chapterId} /> : <SurahInfoSheet chapterId={chapterId} />;
}
