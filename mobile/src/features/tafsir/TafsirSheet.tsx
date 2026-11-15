import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useChapters } from '../../api/queries';
import { coversLabel, useTafsir, type TafsirLevel } from '../../api/tafsir';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon, type IconName } from '../../ui/icons';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';
import { nextAyah, prevAyah } from './step';
import { TafsirText } from './TafsirText';

const LEVELS = [
  { value: 'simple', label: copy.tafsirSimple },
  { value: 'moderate', label: copy.tafsirModerate },
  { value: 'detailed', label: copy.tafsirDetailed },
] as const;

function StepButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: (() => void) | null }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress ?? undefined}
      hitSlop={4}
      style={[styles.step, !onPress && styles.disabled]}
    >
      <Icon name={icon} size={22} color={j.soft} />
    </Pressable>
  );
}

/** The tafsir of one ayah (or the group of ayahs it is explained with), at three depths. */
export function TafsirSheet({ verseKey, level: initialLevel }: { verseKey: string; level: TafsirLevel }) {
  const j = useJariya();
  const [key, setKey] = useState(verseKey);
  const [level, setLevel] = useState<TafsirLevel>(initialLevel);
  const [showInfo, setShowInfo] = useState(false);
  const { data, isLoading, error, refetch } = useTafsir(level, key);
  const chapters = useChapters().data;
  const versesIn = useCallback((c: number) => chapters?.find((ch) => ch.id === c)?.versesCount, [chapters]);

  const covers = data?.covers ?? [key];
  const range = coversLabel(covers);
  const go = (to: string | null) =>
    to
      ? () => {
          void haptics.select();
          setKey(to);
        }
      : null;

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <View style={styles.titleRow}>
        <StepButton icon="back" label={copy.tafsirPrev} onPress={go(prevAyah(covers, versesIn))} />
        <Text accessibilityRole="header" style={[sheet.heading, styles.title, { color: j.ink }]}>
          {copy.tafsir}
        </Text>
        <StepButton icon="info" label={copy.tafsirLevel} onPress={() => setShowInfo((s) => !s)} />
        <StepButton icon="chevron" label={copy.tafsirNext} onPress={go(nextAyah(covers, versesIn))} />
      </View>
      {showInfo && <Text style={[styles.info, { color: j.soft }]}>{copy.tafsirInfo}</Text>}
      <SegmentedControl label={copy.tafsirLevel} hideLabel options={LEVELS} value={level} onChange={setLevel} />
      <View style={styles.meta}>
        <Text style={[styles.source, { color: j.muted }]}>{data?.source ?? ' '}</Text>
        <Text style={[styles.ref, { color: j.goldText }]}>
          {range.plural ? copy.tafsirAyahs(range.text) : copy.tafsirAyah(range.text)}
        </Text>
      </View>
      {error && !data ? (
        <ErrorCard error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <View style={styles.loading} testID="tafsir-loading">
          <Shimmer width="100%" height={18} />
          <Shimmer width="100%" height={18} />
          <Shimmer width={220} height={18} />
        </View>
      ) : data.html ? (
        <TafsirText html={data.html} />
      ) : (
        <Text style={[styles.info, { color: j.soft }]}>{copy.tafsirEmpty}</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { flex: 1, textAlign: 'center' },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  info: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  meta: { gap: 2 },
  source: { fontFamily: font.uiMedium, fontSize: 13 },
  ref: { fontFamily: font.uiSemiBold, fontSize: 15 },
  loading: { gap: 10 },
});
