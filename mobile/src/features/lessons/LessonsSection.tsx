import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { usePracticeLessons } from './usePracticeLessons';

const INITIAL_SURAHS = 3;

export function LessonsSection() {
  const j = useJariya();
  const [selectedStage, setSelectedStage] = useState<number | null>(null);
  const v = usePracticeLessons(selectedStage);
  const [expanded, setExpanded] = useState(false);

  if (v.loading) {
    return (
      <View style={styles.wrap}>
        <Shimmer width="100%" height={84} radius={16} />
      </View>
    );
  }
  if (!v.nextLesson) return null;

  const progressPct = v.totalCount > 0 ? Math.min(1, v.completedCount / v.totalCount) * 100 : 0;
  const visibleSurahs = expanded ? v.surahComprehension : v.surahComprehension.slice(0, INITIAL_SURAHS);
  const activeStageNum = v.stage?.stage ?? 1;

  return (
    <View style={styles.wrap}>
      {v.stages.length > 1 ? (
        <View style={styles.stagePillRow}>
          {v.stages.map((s) => {
            const active = s.stage === activeStageNum;
            return (
              <Pressable
                key={s.stage}
                accessibilityRole="button"
                accessibilityLabel={`Stage ${s.stage}: ${s.title}`}
                onPress={() => {
                  setSelectedStage(s.stage);
                  setExpanded(true);
                }}
                style={[
                  styles.stagePill,
                  {
                    borderColor: active ? j.accent : j.outline,
                    backgroundColor: active ? j.goldFaint : 'transparent',
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.stagePillText, { color: active ? j.accent : j.soft }]}
                >
                  {`Stage ${s.stage}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.headerRow}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionTitle, { color: j.ink }]}>
          {v.stage ? `Stage ${v.stage.stage}: ${v.stage.title}` : 'Quranic Arabic Lessons'}
        </Text>
        {v.stage ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.coverage, { color: j.accent }]}>
            {v.stage.coverageLabel}
          </Text>
        ) : null}
      </View>

      <View style={[styles.track, { backgroundColor: j.outline }]}>
        <View style={[styles.fill, { width: `${progressPct}%`, backgroundColor: j.accent }]} />
      </View>

      {v.unlockedAyahs.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.accent }]}>
            Unlocked in Reader (i+1)
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {v.unlockedAyahs.slice(0, 4).map((a) => (
              <Pressable
                key={a.verseKey}
                accessibilityRole="button"
                onPress={() => router.push(`/reader/${a.chapter}?verse=${a.verse}`)}
              >
                <Card style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily: 'Inter-Medium', fontSize: 13, color: j.ink }}>
                    {a.caption}
                  </Text>
                </Card>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {visibleSurahs.length > 0 ? (
        <Card style={styles.surahCard}>
          <View style={styles.headerRow}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.accent }]}>
              Surah Comprehension
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.soft }]}>
              Words & roots unlocked
            </Text>
          </View>
          {visibleSurahs.map((s) => (
            <Pressable
              key={s.chapter}
              accessibilityRole="button"
              onPress={() => router.push(`/reader/${s.chapter}`)}
              style={styles.surahRow}
            >
              <View style={styles.headerRow}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lessonRowTitle, { color: j.ink }]}>
                  {`${s.name} · ${s.arabicName}`}
                </Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.coverage, { color: j.accent }]}>
                  {`${s.percent}% (${s.knownTokens}/${s.totalTokens})`}
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: j.outline }]}>
                <View style={[styles.fill, { width: `${s.percent}%`, backgroundColor: j.accent }]} />
              </View>
            </Pressable>
          ))}
        </Card>
      ) : null}

      {expanded ? (
        <Card style={styles.listCard}>
          {v.rows.map((r, idx) => (
            <Pressable
              key={r.lesson.id}
              accessibilityRole="button"
              onPress={() => router.push(`/practice/lesson?id=${encodeURIComponent(r.lesson.id)}`)}
              style={[
                styles.lessonRow,
                idx < v.rows.length - 1 ? { borderBottomColor: j.cardBorder, borderBottomWidth: StyleSheet.hairlineWidth } : null,
              ]}
            >
              <View style={styles.heroText}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lessonRowTitle, { color: r.completed ? j.soft : j.ink }]}>
                  {`${r.lesson.order}. ${r.lesson.title}`}
                </Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.muted }]}>
                  {r.lesson.subtitle}
                </Text>
              </View>
              <Icon name={r.completed ? 'check' : 'chevron'} color={r.completed || r.isNext ? j.accent : j.muted} size={17} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Show less' : 'Show all lessons & surahs'}
        onPress={() => setExpanded((prev) => !prev)}
        style={styles.toggleBtn}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.toggleText, { color: j.accent }]}>
          {expanded ? 'Show less' : `Show all lessons (${v.completedCount}/${v.totalCount}) & surahs`}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, gap: 10 },
  headerRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  sectionTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 19 },
  coverage: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  heroCard: { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  reviewCard: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroText: { flex: 1, gap: 3 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 12, textTransform: 'uppercase' },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  reviewTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 13 },
  listCard: { overflow: 'hidden' },
  lessonRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  lessonRowTitle: { fontFamily: 'Inter-Medium', fontSize: 15 },
  surahCard: { padding: 16, gap: 12 },
  surahRow: { gap: 6 },
  toggleBtn: { paddingVertical: 6, alignSelf: 'flex-start' },
  toggleText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  stagePillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stagePill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  stagePillText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
});
