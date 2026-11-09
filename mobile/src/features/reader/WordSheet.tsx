import { Pressable, ScrollView, Text, View } from "react-native";
import { usePlayer } from "../../audio/player";
import { useJariya } from "../../theme/theme";
import { ErrorCard } from "../../ui/ErrorCard";
import { Shimmer } from "../../ui/Shimmer";
import { Icon } from "../../ui/icons";
import { WordRootSection } from "../roots/WordRootSection";
import { sheet } from "./sheetStyles";
import { useVerse } from "./useVerse";

/** Word study for the word at `loc` ("chapter:verse:position"). */
export function WordSheet({ loc }: { loc: string }) {
  const j = useJariya();
  const [c = "", v = "", p = ""] = loc.split(":");
  const verseKey = `${c}:${v}`;
  const { verse, settled, error, refetch } = useVerse(verseKey);
  const word = verse?.words.find((w) => w.location === loc);

  let body;
  if (word) {
    body = (
      <>
        <Text
          style={{
            fontFamily: "AmiriQuran",
            fontSize: 48,
            lineHeight: 100,
            textAlign: "center",
            writingDirection: "rtl",
            color: j.ink,
          }}
        >
          {word.textUthmani}
        </Text>
        <View style={{ gap: 4 }}>
          {word.transliteration.text !== "" && (
            <Text
              style={{
                fontFamily: "Inter-Regular",
                fontStyle: "italic",
                fontSize: 16,
                color: j.muted,
              }}
            >
              {word.transliteration.text}
            </Text>
          )}
          <Text style={[sheet.heading, { color: j.ink }]}>
            {word.translation.text}
          </Text>
        </View>
        {word.audioUrl && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play"
            onPress={() =>
              word.audioUrl && void usePlayer.getState().playWord(word.audioUrl)
            }
            style={[
              sheet.button,
              { backgroundColor: j.buttonFill, alignSelf: "flex-start" },
            ]}
          >
            <Icon name="sound" color={j.buttonInk} size={20} />
            <Text style={[sheet.buttonText, { color: j.buttonInk }]}>Play</Text>
          </Pressable>
        )}
        <WordRootSection location={loc} />
      </>
    );
  } else if (error) {
    body = <ErrorCard error={error} onRetry={refetch} />;
  } else if (settled) {
    body = (
      <Text style={[sheet.rowText, { color: j.soft }]}>
        This word couldn’t be found
      </Text>
    );
  } else {
    body = <Shimmer width="100%" height={120} radius={16} />;
  }

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      {word && (
        <Text
          style={[sheet.label, { color: j.muted }]}
        >{`Word ${p} · Ayah ${verseKey}`}</Text>
      )}
      {body}
    </ScrollView>
  );
}
