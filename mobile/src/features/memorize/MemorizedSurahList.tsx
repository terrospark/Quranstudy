import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ProgressLine } from '../../ui/ProgressLine';
import { useJariya } from '../../theme/theme';
import { type } from '../../theme/type';
import type { Chapter } from '../../api/types';

export interface MemorizedSurahItem {
  chapter: Chapter;
  memorizedCount: number;
  learningCount: number;
}

interface MemorizedSurahListProps {
  items: MemorizedSurahItem[];
  onSelectSurah: (chapterId: number) => void;
}

export const MemorizedSurahList = memo(function MemorizedSurahList({
  items,
  onSelectSurah,
}: MemorizedSurahListProps) {
  const j = useJariya();

  return (
    <View testID="memorized-surah-list" style={styles.root}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: j.ink }]}>Memorized surahs</Text>
        <Text style={[styles.subtitle, { color: j.soft }]}>
          {items.length > 0
            ? `${items.length} surah${items.length === 1 ? '' : 's'} in progress`
            : 'Start memorizing surahs to track them here'}
        </Text>
      </View>

      <View style={styles.list}>
        {items.map(({ chapter, memorizedCount }) => {
          const total = chapter.versesCount;
          const ratio = total > 0 ? Math.min(1, memorizedCount / total) : 0;
          const complete = memorizedCount >= total;

          return (
            <Pressable
              key={`surah-${chapter.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${chapter.nameSimple}, ${chapter.nameArabic}, ${memorizedCount} of ${total} ayat memorized`}
              onPress={() => onSelectSurah(chapter.id)}
              style={({ pressed }) => [
                styles.row,
                { borderBottomColor: j.hairline, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.leftCol}>
                <Text style={[styles.arabicName, { color: j.ink }]}>{chapter.nameArabic}</Text>
                <Text style={[styles.englishName, { color: j.soft }]}>
                  {`${chapter.nameSimple} · ${chapter.revelationPlace}`}
                </Text>
              </View>

              <View style={styles.rightCol}>
                <Text
                  style={[
                    styles.countText,
                    { color: complete ? j.madinah : j.ink },
                  ]}
                >
                  {`${memorizedCount} / ${total}`}
                </Text>
                <Text style={[styles.ayatLabel, { color: j.soft }]}>ayat</Text>
              </View>

              {ratio > 0 ? (
                <View style={styles.progressWrap}>
                  <ProgressLine value={ratio} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    paddingVertical: 12,
    gap: 12,
  },
  header: {
    gap: 4,
  },
  title: {
    fontFamily: type.display,
    fontSize: 20,
    lineHeight: 26,
  },
  subtitle: {
    fontFamily: type.ui,
    fontSize: 14,
    lineHeight: 18,
  },
  list: {
    flexDirection: 'column',
  },
  row: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
  },
  leftCol: {
    gap: 2,
    flex: 1,
  },
  arabicName: {
    fontFamily: type.display,
    fontSize: 20,
    lineHeight: 26,
  },
  englishName: {
    fontFamily: type.ui,
    fontSize: 13,
    lineHeight: 16,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 1,
  },
  countText: {
    fontFamily: type.uiSemiBold,
    fontSize: 15,
  },
  ayatLabel: {
    fontFamily: type.ui,
    fontSize: 11,
  },
  progressWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
