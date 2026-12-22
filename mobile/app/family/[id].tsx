import { familyText } from '../../src/features/family/familyText';
import { errorText } from '../../src/api/errorText';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../src/platform/confirm';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { GOAL_LABELS, LEVEL_LABELS, useUpdateLearner, useDailyPortionHistory, type Level } from '../../src/api/family';
import { targetLabel, useTarget } from '../../src/api/hifz';
import { useChapters, useHifzSummary, useMe, useDailyPortion } from '../../src/api/queries';
import type { DailyPortionState } from '../../src/api/types';
import { copy } from '../../src/copy';
import { t as say } from '../../src/i18n/store';
import { HistoryDots } from '../../src/features/family/HistoryDots';
import { JourneyStones } from '../../src/features/family/JourneyStones';
import { initialOf, ProfileHeader } from '../../src/features/family/ProfileHeader';
import { settingsSummary } from '../../src/features/portion/portionDraft';
import { SettingCard } from '../../src/features/family/SettingCard';
import { StatTiles, type Stat } from '../../src/features/family/StatTiles';
import { inMvp } from '../../src/features/mvp';
import { haptics } from '../../src/haptics';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { config } from '../../src/config';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Shimmer } from '../../src/ui/Shimmer';
import { BackButton } from '../../src/ui/BackButton';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/family'));

const Loading = ({ height }: { height: number }) => (
  <View accessible accessibilityLabel={copy.readLoading} accessibilityRole="progressbar">
    <Shimmer width="100%" height={height} radius={14} />
  </View>
);

function Section({ title, hint, children }: { title?: string; hint?: string; children: ReactNode }) {
  const j = useJariya();
  return (
    <Glass style={styles.card}>
      {title !== undefined && (
        <View style={styles.cardHead}>
          <Text accessibilityRole="header" style={[styles.cardTitle, { color: j.ink }]}>
            {title}
          </Text>
          {hint !== undefined && <Text style={[styles.note, { color: j.soft }]}>{hint}</Text>}
        </View>
      )}
      {children}
    </Glass>
  );
}

const dailyGoalLabel = (w: DailyPortionState | undefined, failed: boolean) => {
  if (!w) return failed ? copy.couldNotLoad : '…';
  const s = w.settings;
  return s ? settingsSummary(s) : copy.noGoal;
};

export default function ChildPage() {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const chapters = useChapters();
  const learner = me.data?.learners.find((l) => l.id === id);
  // A foreign or removed id must not fetch (the server would only answer 404s).
  const knownId = learner ? learner.id : null;
  const dailyPortion = useDailyPortion(knownId);
  const history = useDailyPortionHistory(knownId, 14);
  const target = useTarget(knownId);
  const summary = useHifzSummary(knownId);
  const update = useUpdateLearner(id ?? null);

  const [levelError, setLevelError] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  // State updates are async, so two taps in one frame would both pass a `moving` check.
  const inFlight = useRef(false);

  if (!me.data && me.error) {
    return (
      <LargeTitle title={copy.settingsProfile}>
        <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
      </LargeTitle>
    );
  }
  if (!me.data) {
    return (
      <LargeTitle title={copy.settingsProfile}>
        <View style={styles.pad}>
          <Loading height={240} />
        </View>
      </LargeTitle>
    );
  }
  if (!learner || !id) {
    return (
      <LargeTitle title={familyText('profileNotFound')}>
        <View style={[styles.pad, { gap: 14 }]}>
          <Text style={[styles.body, { color: j.soft }]}>{copy.profileGone}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.readerBack}
            onPress={leave}
            style={[styles.button, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.readerBack}</Text>
          </Pressable>
        </View>
      </LargeTitle>
    );
  }

  const own = learner.kind === 'self';
  const name = learner.displayName;

  const move = async (level: Level) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setMoving(true);
    setLevelError(null);
    try {
      await update.mutateAsync({ level });
      void haptics.select();
    } catch (e) {
      setLevelError(errorText(e, familyText('saveFailed')));
      void haptics.warn();
    } finally {
      inFlight.current = false;
      setMoving(false);
    }
  };

  const askMove = (stage: Level) => {
    if (stage === learner.level || moving) return;
    confirmAction({ title: familyText('moveTitle', { name, level: LEVEL_LABELS[stage] }), cancel: copy.cancel, confirm: familyText('move'), onConfirm: () => void move(stage) });
  };

  const t = target.data?.target ?? null;
  const p = target.data?.progress ?? null;
  const tLabel = t ? targetLabel(t, chapters.data ?? []) : null;
  // Each load the page needs that failed with nothing cached: one card retries them all.
  const failed = [dailyPortion, summary, target].filter((q) => !q.data && q.error);
  const retryFailed = () => failed.forEach((q) => void q.refetch());
  const stats: Stat[] = [];
  if (dailyPortion.data && summary.data) {
    const days = dailyPortion.data.streak?.current ?? 0;
    stats.push({ figure: String(days), label: copy.daysFlowingLabel(days) });
    stats.push({ figure: String(summary.data.memorized), label: copy.byHeartLabel(summary.data.memorized) });
    if (t && p && tLabel) {
      const pct = p.total > 0 ? Math.round((p.memorized / p.total) * 100) : 0;
      stats.push({ figure: `${pct}%`, label: copy.ofTargetLabel(tLabel) });
    }
  }
  const params = { id };

  return (
    <LargeTitle
      title={name}
      top={
        <BackButton onPress={leave} />
      }
      header={
        <ProfileHeader
          name={name}
          ageBand={learner.ageBand}
          level={learner.level}
          onEdit={() => router.push({ pathname: '/family/name', params })}
        />
      }
    >
      <View style={styles.stack}>
        {failed[0]?.error ? (
          // ErrorCard brings its own side margin; the stack already has one.
          <View style={styles.bleed}>
            <ErrorCard error={failed[0].error} onRetry={retryFailed} />
          </View>
        ) : stats.length > 0 ? (
          <StatTiles stats={stats} />
        ) : (
          <Loading height={72} />
        )}

        <Section title={familyText('readingLevel')} hint={copy.journeyHint}>
          <JourneyStones initial={initialOf(name)} level={learner.level} disabled={moving} onPick={askMove} />
          {levelError && (
            <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
              {levelError}
            </Text>
          )}
        </Section>

        <View style={styles.grid}>
          <View style={styles.gridRow}>
            <SettingCard
              label={familyText('mainGoal')}
              value={GOAL_LABELS[learner.goal]}
              href={{ pathname: '/family/goal', params }}
            />
            <SettingCard
              label={copy.dailyGoal}
              value={dailyGoalLabel(dailyPortion.data, !!dailyPortion.error)}
              href={{ pathname: '/family/daily-goal', params }}
            />
          </View>
          <View style={styles.gridRow}>
            <SettingCard
              label={copy.targetSheetTitle}
              value={tLabel ?? (target.data ? say('onboardingFlow.placeNotSet') : target.error ? copy.couldNotLoad : '…')}
              href={{ pathname: '/family/target', params }}
            />
            <SettingCard label={copy.restDays} value={copy.restDaysValue} />
          </View>
        </View>

        <Section title={familyText('last14Days')}>
          {history.data ? (
            <HistoryDots
              days={history.data}
              current={dailyPortion.data?.streak?.current ?? null}
              longest={dailyPortion.data?.streak?.longest ?? null}
            />
          ) : history.error ? (
            <ErrorCard error={history.error} onRetry={() => void history.refetch()} />
          ) : (
            <Loading height={60} />
          )}
        </Section>

        {!own && (
          <SettingCard
            label={familyText('signInOnDevice', { name })}
            value={familyText('signInOnDeviceValue')}
            href={{ pathname: '/family/devices', params }}
            hint={copy.settingOpensPage}
          />
        )}

        {!own && (config.quranLockEnabled || config.quranLockChildEnabled) && inMvp('quranLock') && (
          <SettingCard
            label={copy.quranLockTitle}
            value={copy.quranLockRowValue}
            href={{ pathname: '/family/quran-lock', params }}
            hint={copy.settingOpensPage}
          />
        )}

        <Text style={[styles.note, styles.center, { color: j.soft }]}>{copy.savesAsYouGo}</Text>

        {!own && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={familyText('removeName', { name })}
            onPress={() => router.push({ pathname: '/family/remove', params })}
            style={styles.quiet}
          >
            <Text style={[styles.quietText, { color: j.error }]}>{familyText('removeName', { name })}</Text>
          </Pressable>
        )}
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 4, paddingBottom: 40, paddingHorizontal: 20 },
  pad: { paddingHorizontal: 20 },
  bleed: { marginHorizontal: -20 },
  card: { padding: 16, gap: 10 },
  cardHead: { gap: 2 },
  cardTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  grid: { gap: 8 },
  gridRow: { flexDirection: 'row', gap: 8 },
  body: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 22 },
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  center: { textAlign: 'center' },
  button: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  quiet: { minHeight: 44, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  quietText: { fontFamily: 'Inter-Medium', fontSize: 15, textAlign: 'center' },
});
