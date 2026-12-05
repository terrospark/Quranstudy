import { router, useIsFocused } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { localDate } from '../../api/dates';
import { useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { PLAN_ROUTE, useTodayNewAyat } from '../../features/methods/TodayNewAyat';
import { inMvp } from '../../features/mvp';
import { HoldToBegin } from '../../features/orbits/HoldToBegin';
import { buildOrbits, greetingKind, nextStep, sessionSteps, type GreetingKind, type SessionStep } from '../../features/orbits/model';
import { OrbitsSky, SKY } from '../../features/orbits/OrbitsSky';
import { useSkyMotion } from '../../features/orbits/useSkyMotion';
import type { PrayerName } from '../../features/prayer/times';
import { usePrayerData } from '../../features/prayer/usePrayerData';
import { ReciteCard } from '../../features/recite/ReciteCard';
import { useRecitePassage } from '../../features/recite/useRecitePassage';
import { useReciteSession } from '../../features/recite/useReciteSession';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';

/** Where the tab leads. /hifz is "Your memorizing"; /memorize is this tab's own address. */
export const MEMORIZING_ROUTE = '/hifz';
export const REVIEW_ROUTE = '/review';
export const HIFZ_TEST_ROUTE = '/hifz-test';
const go = (route: string) => router.push(route as never);
export const openMemorizing = () => go(MEMORIZING_ROUTE);
export const openReview = () => go(REVIEW_ROUTE);
export const openHifzTest = () => go(HIFZ_TEST_ROUTE);

/** Sky colour by prayer period: dawn violet after Fajr, deep blue by day, dusk rose after Maghrib, night after Isha. */
const TINT: Record<PrayerName, [string, string]> = {
  Fajr: ['#3B2F63', '#08081A'],
  Dhuhr: ['#1E2C6E', '#060A1E'],
  Asr: ['#22306E', '#070A1D'],
  Maghrib: ['#4A2A4A', '#07060F'],
  Isha: ['#16205A', '#04050F'],
};

function SkyTint({ prayer, height }: { prayer: PrayerName; height: number }) {
  const [inner, outer] = TINT[prayer] ?? TINT.Isha;
  return (
    <Svg style={StyleSheet.absoluteFill} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id="sky" cx="50%" cy="30%" rx="90%" ry="55%">
          <Stop offset="0" stopColor={inner} />
          <Stop offset="1" stopColor={outer} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={outer} />
      <Rect x="0" y="0" width="100%" height={height} fill="url(#sky)" />
    </Svg>
  );
}

/** The recite card with its passage and session. Mounted only when reciting is part of the app. */
function ReciteSection() {
  const found = useRecitePassage();
  const view = useReciteSession(found.passage, useIsFocused());
  if (found.status === 'error') {
    return <ErrorCard error={new Error(copy.errorMemorize)} onRetry={found.retry} message={copy.errorMemorize} />;
  }
  if (!found.passage) {
    return (
      <Card style={styles.loading}>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.grammarLoading}>
          <ActivityIndicator color={SKY.soft} />
        </View>
      </Card>
    );
  }
  return <ReciteCard view={view} passage={found.passage} onReview={openReview} />;
}

function greetingText(kind: GreetingKind, next: string): [string, string] {
  switch (kind) {
    case 'empty':
      return [copy.orbitsWelcome, copy.orbitsWelcomeSub];
    case 'done':
      return [copy.orbitsDone, copy.orbitsDoneSub];
    case 'back':
      return [copy.orbitsBack, copy.orbitsBackSub];
    case 'friday':
      return [copy.orbitsSalaam, copy.orbitsFriday];
    case 'month':
      return [copy.orbitsSalaam, copy.orbitsNewMonth];
    default:
      return [copy.orbitsSalaam, next];
  }
}

function StepRow({ step, title, detail, last }: { step: SessionStep; title: string; detail: string; last: boolean }) {
  const dot =
    step.state === 'done' ? styles.dotDone : step.state === 'current' ? styles.dotCurrent : styles.dotLater;
  return (
    <Pressable
      style={styles.step}
      onPress={step.route ? () => go(step.route!) : undefined}
      accessibilityRole={step.route ? 'button' : 'text'}
      accessibilityLabel={`${title}. ${detail}. ${step.state === 'done' ? copy.orbitsStepDone : ''}`}
      accessibilityState={{ disabled: !step.route }}
    >
      <View style={styles.rail}>
        <View style={[styles.dot, dot]} />
        {!last ? <View style={[styles.line, step.state === 'done' && styles.lineDone]} /> : null}
      </View>
      <View style={styles.stepText}>
        <Text style={[styles.stepTitle, step.state === 'done' && styles.dim]}>{title}</Text>
        <Text style={styles.stepDetail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Memorize tab: the learner's hifz as a turning sky, and today's session in a teacher's order
 * (revision, then the new lesson). One dark screen in every theme. No streaks, points or counters.
 */
export function MemorizeOrbits() {
  const insets = useSafeAreaInsets();
  const bottom = useTabContentInset();
  const { width, height } = useWindowDimensions();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const due = useHifzDue(learnerId);
  const chapters = useChapters();
  const newAyat = useTodayNewAyat(learnerId);
  const prayer = usePrayerData();
  const motion = useSkyMotion();
  const today = localDate();

  const dueRows = due.data;
  const dueChapters = useMemo(() => new Set((dueRows ?? []).map((r) => r.chapter)), [dueRows]);
  const chapterList = chapters.data;
  // Rebuilt only when data or the day changes, never on the prayer clock's ticks.
  const model = useMemo(
    () => buildOrbits(summary.data?.chapters, dueChapters, chapterList, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [summary.data, dueChapters, chapterList, today],
  );
  const chapterName = useCallback(
    (id: number) => chapterList?.find((c) => c.id === id)?.nameSimple ?? copy.orbitsSurah(id),
    [chapterList],
  );

  const portion = newAyat?.find((r) => r.key === 'portion');
  const portionRoute = portion?.route ?? null;
  // The React Compiler memoises this on portionRoute, keeping the sky's props stable.
  const onCentre = () => go(portionRoute ?? PLAN_ROUTE);
  // A rest day in the plan counts as nothing new today, like a finished lesson.
  const restRow = newAyat?.find((r) => r.key === 'done' || r.key === 'rest');
  const newDone = !!restRow;
  const dueCount = dueRows?.length ?? 0;
  const steps = sessionSteps(dueCount, portion?.route ?? null, newDone, REVIEW_ROUTE);
  const next = nextStep(steps);
  // Done means the new lesson is finished too, not just that nothing was due.
  const todayDone = model.count > 0 && !next && (newDone || newAyat === null);
  const kind = greetingKind(model, prayer.now, prayer.hijri.day, todayDone);
  const nextLine = portion ? copy.orbitsNextLesson(portion.title) : dueCount ? copy.orbitsNextRevise : copy.orbitsNextChoose;
  const [hello, sub] = greetingText(kind, nextLine);

  const dueNames = [...dueChapters].slice(0, 2).map(chapterName).join(' · ');
  const stepCopy = (s: SessionStep): [string, string] =>
    s.kind === 'revise'
      ? [copy.orbitsRevise, s.state === 'done' ? copy.orbitsReviseDone : `${copy.orbitsReviseDue(dueCount)}${dueNames ? ` · ${dueNames}` : ''}`]
      : [copy.orbitsNew, portion?.title ?? restRow?.title ?? copy.methodDone];

  const skySize = Math.min(width - 16, 400);
  const frame = (body: React.ReactNode) => (
    <View style={styles.root} testID="memorize-orbits">
      <SkyTint prayer={prayer.currentPrayer} height={height} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: bottom + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow} accessibilityRole="header">
              {copy.tabMemorize.toUpperCase()}
            </Text>
            <Text style={styles.date}>{prayer.hijri.formatted}</Text>
          </View>
          <ProfileButton />
        </View>
        {body}
      </ScrollView>
    </View>
  );

  if (!me.data && me.error) return frame(<ErrorCard error={me.error} onRetry={() => void me.refetch()} />);
  if (me.data && !learnerId) {
    return frame(
      <View style={styles.panel}>
        <Text style={styles.stepDetail}>{copy.learnAddProfile}</Text>
      </View>,
    );
  }

  const centreLabel = portion?.title ?? restRow?.title ?? copy.orbitsChoose;
  const centreSub = portion ? copy.orbitsNew : copy.orbitsCentreSub;
  const begin = () => next?.route && go(next.route);

  return frame(
    <>
      <View style={styles.greeting}>
        <Text style={styles.hello}>{hello}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <View style={styles.skyWrap}>
        <OrbitsSky
          model={model}
          size={skySize}
          motion={motion}
          centreLabel={centreLabel}
          centreSub={centreSub}
          chapterName={chapterName}
          onCentre={onCentre}
        />
      </View>
      {summary.error && !summary.data ? (
        <ErrorCard error={summary.error} onRetry={() => void summary.refetch()} />
      ) : null}
      <View style={styles.panel} testID="orbits-session">
        <Text style={styles.panelLabel}>{copy.orbitsSession.toUpperCase()}</Text>
        {steps.map((s, i) => {
          const [title, detail] = stepCopy(s);
          return <StepRow key={s.kind} step={s} title={title} detail={detail} last={i === steps.length - 1} />;
        })}
        {next?.route ? (
          <HoldToBegin
            testID="orbits-begin"
            label={copy.orbitsBegin}
            hint={copy.orbitsBeginHint}
            onBegin={begin}
          />
        ) : !portion && !newDone ? (
          <HoldToBegin testID="orbits-plan" label={copy.orbitsChoose} onBegin={() => go(PLAN_ROUTE)} />
        ) : (
          <Text style={styles.doneNote}>{copy.orbitsDoneNote}</Text>
        )}
      </View>
      <View style={styles.links}>
        <Link label={copy.yourMemorizing} onPress={openMemorizing} />
        {inMvp('hifzTest') ? <Link label={copy.hifzTestTitle} onPress={openHifzTest} /> : null}
        {newAyat ? <Link label={copy.planTitle} onPress={() => go(PLAN_ROUTE)} /> : null}
      </View>
      {inMvp('recite') ? (
        <View style={styles.recite}>
          <ReciteSection />
        </View>
      ) : null}
    </>,
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.link} hitSlop={6}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#04050F' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 24 },
  eyebrow: { color: SKY.soft, fontFamily: 'Inter-SemiBold', fontSize: 15, letterSpacing: 2.5 },
  date: { color: SKY.soft, fontFamily: 'Inter-Regular', fontSize: 13, marginTop: 4 },
  greeting: { paddingHorizontal: 24, marginTop: 18 },
  hello: { color: SKY.ink, fontFamily: 'Inter-SemiBold', fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  sub: { color: SKY.soft, fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, marginTop: 6 },
  skyWrap: { alignItems: 'center', marginTop: 8 },
  panel: {
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 28,
    padding: 18,
    gap: 12,
    backgroundColor: 'rgba(23,29,69,0.86)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  panelLabel: { color: SKY.soft, fontFamily: 'Inter-SemiBold', fontSize: 11, letterSpacing: 1.6 },
  step: { flexDirection: 'row', gap: 14, minHeight: 48 },
  rail: { width: 14, alignItems: 'center', paddingTop: 4 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  dotDone: { backgroundColor: SKY.gold, borderColor: SKY.gold },
  dotCurrent: { borderColor: SKY.gold, backgroundColor: 'rgba(232,194,119,0.18)' },
  dotLater: { borderColor: 'rgba(255,255,255,0.35)' },
  line: { flex: 1, width: 1.5, marginTop: 4, backgroundColor: 'rgba(255,255,255,0.15)' },
  lineDone: { backgroundColor: SKY.gold },
  stepText: { flex: 1, paddingBottom: 6 },
  stepTitle: { color: SKY.ink, fontFamily: 'Inter-SemiBold', fontSize: 16 },
  stepDetail: { color: SKY.soft, fontFamily: 'Inter-Regular', fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  dim: { color: SKY.soft },
  doneNote: { color: SKY.gold2, fontFamily: 'Inter-Regular', fontSize: 14, textAlign: 'center', paddingVertical: 6 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16, paddingHorizontal: 14 },
  link: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  linkText: { color: SKY.ink, fontFamily: 'Inter-Regular', fontSize: 13.5 },
  recite: { marginTop: 20 },
  loading: { marginHorizontal: 20, padding: 20, minHeight: 96, justifyContent: 'center' },
});
