import { useLocalSearchParams } from "expo-router";
import { AyahWordsSheet } from "../../src/features/reader/AyahWordsSheet";

export default function AyahWordsRoute() {
  const { key = "" } = useLocalSearchParams<{ key?: string }>();
  return <AyahWordsSheet verseKey={key} />;
}
