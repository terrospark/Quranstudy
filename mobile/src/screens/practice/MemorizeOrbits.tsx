import { router } from "../../navigation/router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { localDate } from "../../api/dates";
import { useHifzDue } from "../../api/hifz";
import {
  useActiveLearnerId,
  useChapters,
  useDailyPortion,
  useHifzSummary,
  useMe,
} from "../../api/queries";
import { copy } from "../../copy";
import {
  PLAN_ROUTE,
  useTodayNewAyat,
} from "../../features/methods/TodayNewAyat";
import { inMvp } from "../../features/mvp";
import { HoldToBegin } from "../../features/orbits/HoldToBegin";
import {
  buildOrbits,
  greetingKind,
  nextStep,
  sessionSteps,
  type GreetingKind,
  type SessionStep,
} from "../../features/orbits/model";
import { openMemorizePortion } from "../../features/portion/openMemorizePortion";
import { memorizeRow } from "../../features/portion/wayModel";
import { JourneyCard } from "../../features/hifzProfile/JourneyCard";
import { MemorizeReciterChip } from "../../features/memorize/MemorizeReciterChip";
import { OrbitsSky } from "../../features/orbits/OrbitsSky";
import { SkyTint } from "../../features/orbits/SkyPage";
import {
  duskDome,
  nightSky,
  skyPalette,
  type SkyPalette,
} from "../../features/orbits/skyPalette";
import { useSkyMotion } from "../../features/orbits/useSkyMotion";
import { usePrayerData } from "../../features/prayer/usePrayerData";
import { RecitePanel, RecitePanelError } from "../../features/recite/RecitePanel";
import { useReciteChoice } from "../../features/recite/reciteChoice";
import { useRecitePassage } from "../../features/recite/useRecitePassage";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { ErrorCard } from "../../ui/ErrorCard";
import { useTabContentInset } from "../../ui/NowPlaying";
import { useTabBarScroll } from '../../ui/tabs/tabBarCollapse';
import { useStartupMark } from "../../ui/startupTiming";
import { ProfileButton } from "../../ui/ProfileButton";
import { Card } from "../../ui/primitives/Card";
import { withAlpha } from "../../theme/contrast";
import { useLook } from "../../theme/look";
import { useJariya } from "../../theme/theme";
import { useContentDimensions } from '../../ui/primitives/contentWidth';

/** Where the tab leads. /hifz is "Your journey"; /memorize is this tab's own address. */
export const MEMORIZING_ROUTE = "/hifz";
export const REVIEW_ROUTE = "/review";
export const HIFZ_TEST_ROUTE = "/hifz-test";
const go = (route: string) => router.push(route as never);
export const openMemorizing = () => go(MEMORIZING_ROUTE);
export const openReview = () => go(REVIEW_ROUTE);
export const openHifzTest = () => go(HIFZ_TEST_ROUTE);

/** The recite panel with its passage. Mounted only when reciting is part of the app; the session lives on /recite. */
function ReciteSection({ styles, sky }: { styles: Styles; sky: SkyPalette }) {
  const found = useRecitePassage();
  const amount = useReciteChoice((s) => s.amount);
  const [held, setHeld] = useState(found.passage);
  if (found.passage && found.passage !== held) setHeld(found.passage);
  useStartupMark("Memorize: recite passage ready", !!found.passage);
  const tones = useMemo(
    () => ({ card: sky.panel, outline: sky.panelEdge, ink: sky.ink, soft: sky.soft, gold: sky.gold }),
    [sky.panel, sky.panelEdge, sky.ink, sky.soft, sky.gold],
  );
  if (found.status === "error") return <RecitePanelError onRetry={found.retry} />;
  // Stepping through amounts keeps the card in place: the last passage stays until the next one's words arrive.
  const passage = found.passage ?? (held && (found.range ? found.range.chapter === held.chapter : amount) ? held : null);
  if (!passage) {
    return (
      <Card style={styles.loading}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={copy.grammarLoading}
        >
          <ActivityIndicator color={sky.soft} />
        </View>
      </Card>
    );
  }
  return <RecitePanel passage={passage} asked={found.range ?? undefined} cut={found.chosen} tones={tones} />;
}

function greetingText(kind: GreetingKind, next: string): [string, string] {
  switch (kind) {
    case "empty":
      return [copy.orbitsWelcome, copy.orbitsWelcomeSub];
    case "done":
      return [copy.orbitsDone, copy.orbitsDoneSub];
    case "back":
      return [copy.orbitsBack, copy.orbitsBackSub];
    case "friday":
      return [copy.orbitsSalaam, copy.orbitsFriday];
    case "month":
      return [copy.orbitsSalaam, copy.orbitsNewMonth];
    default:
      return [copy.orbitsSalaam, next];
  }
}

function StepRow({
  step,
  title,
  detail,
  last,
  styles,
}: {
  step: SessionStep;
  title: string;
  detail: string;
  last: boolean;
  styles: Styles;
}) {
  const dot =
    step.state === "done"
      ? styles.dotDone
      : step.state === "current"
        ? styles.dotCurrent
        : styles.dotLater;
  return (
    <Pressable
      style={styles.step}
      onPress={step.route ? () => go(step.route!) : undefined}
      accessibilityRole={step.route ? "button" : "text"}
      accessibilityLabel={`${title}. ${detail}. ${step.state === "done" ? copy.orbitsStepDone : ""}`}
      accessibilityState={{ disabled: !step.route }}
    >
      <View style={styles.rail}>
        <View style={[styles.dot, dot]} />
        {!last ? (
          <View
            style={[styles.line, step.state === "done" && styles.lineDone]}
          />
        ) : null}
      </View>
      <View style={styles.stepText}>
        <Text style={[styles.stepTitle, step.state === "done" && styles.dim]}>
          {title}
        </Text>
        <Text style={styles.stepDetail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

/** "Today's Daily Portion" above the weekday-plan rows: shown only when the Learner's ways include memorizing. */
function DailyPortionRow({ learnerId, styles }: { learnerId: string | null; styles: Styles }) {
  const state = useDailyPortion(learnerId).data;
  const row = memorizeRow(state);
  if (!row) return null;
  const dot = row.done ? styles.dotDone : styles.dotCurrent;
  return (
    <Pressable
      testID="orbits-daily-portion"
      style={styles.step}
      onPress={() => openMemorizePortion(state, learnerId)}
      accessibilityRole="button"
      accessibilityLabel={[row.title, row.detail, row.done ? copy.orbitsStepDone : null].filter(Boolean).join(". ")}
    >
      <View style={styles.rail}>
        <View style={[styles.dot, dot]} />
        <View style={[styles.line, row.done && styles.lineDone]} />
      </View>
      <View style={styles.stepText}>
        <Text style={[styles.stepTitle, row.done && styles.dim]}>{row.title}</Text>
        <Text style={styles.stepDetail}>{row.detail}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Memorize tab: the learner's hifz as a turning sky, and today's session in a teacher's order
 * (revision, then the new lesson). Its colours come from the learner's theme and accent. No streaks, points or counters.
 */
export function MemorizeOrbits() {
  const insets = useSafeAreaInsets();
  const bottom = useTabContentInset();
  const tabBarScroll = useTabBarScroll();
  const { width, height } = useContentDimensions();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const due = useHifzDue(learnerId);
  const chapters = useChapters();
  const newAyat = useTodayNewAyat(learnerId);
  const prayer = usePrayerData();
  const motion = useSkyMotion();
  const theme = useJariya();
  const sky = useMemo(() => skyPalette(theme), [theme]);
  const colour = useLook("colour");
  const trim = useLook("trim");
  // The orbits are always drawn on a night sky; on a light page that sky is a dusk dome fading into the page.
  const night = useMemo(() => nightSky(theme, colour, trim), [theme, colour, trim]);
  const dome = useMemo(
    () => (sky.dark ? undefined : duskDome(night, prayer.currentPrayer)),
    [sky.dark, night, prayer.currentPrayer],
  );
  const styles = useMemo(() => makeStyles(sky), [sky]);
  const today = localDate();
  useStartupMark("Memorize: sky ready", !!summary.data);

  const dueRows = due.data;
  const dueChapters = useMemo(
    () => new Set((dueRows ?? []).map((r) => r.chapter)),
    [dueRows],
  );
  const chapterList = chapters.data;
  // Rebuilt only when data or the day changes, never on the prayer clock's ticks.
  const model = useMemo(
    () =>
      buildOrbits(summary.data?.chapters, dueChapters, chapterList, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [summary.data, dueChapters, chapterList, today],
  );
  const chapterName = useCallback(
    (id: number) =>
      chapterList?.find((c) => c.id === id)?.nameSimple ?? copy.orbitsSurah(id),
    [chapterList],
  );

  const portion = newAyat?.find((r) => r.key === "portion");
  const portionRoute = portion?.route ?? null;
  // The React Compiler memoises this on portionRoute, keeping the sky's props stable.
  const onCentre = () => go(portionRoute ?? PLAN_ROUTE);
  // A rest day in the plan counts as nothing new today, like a finished lesson.
  const restRow = newAyat?.find((r) => r.key === "done" || r.key === "rest");
  const newDone = !!restRow;
  const dueCount = dueRows?.length ?? 0;
  const steps = sessionSteps(
    dueCount,
    portion?.route ?? null,
    newDone,
    REVIEW_ROUTE,
  );
  const next = nextStep(steps);
  // Done means the new lesson is finished too, not just that nothing was due.
  const todayDone = model.count > 0 && !next && (newDone || newAyat === null);
  const kind = greetingKind(model, prayer.now, prayer.hijri.day, todayDone);
  const nextLine = portion
    ? copy.orbitsNextLesson(portion.title)
    : dueCount
      ? copy.orbitsNextRevise
      : copy.orbitsNextChoose;
  const [hello, sub] = greetingText(kind, nextLine);

  const dueNames = [...dueChapters].slice(0, 2).map(chapterName).join(" · ");
  const stepCopy = (s: SessionStep): [string, string] =>
    s.kind === "revise"
      ? [
          copy.orbitsRevise,
          s.state === "done"
            ? copy.orbitsReviseDone
            : `${copy.orbitsReviseDue(dueCount)}${dueNames ? ` · ${dueNames}` : ""}`,
        ]
      : [copy.orbitsNew, portion?.title ?? restRow?.title ?? copy.methodDone];

  // Small enough that today's session and its button show above the tab bar without scrolling.
  const skySize = Math.min(width - 16, 400, Math.round(height * 0.4));
  const frame = (body: React.ReactNode) => (
    <View collapsable={false} style={styles.root} testID="memorize-orbits">
      {/* "automatic" lets iOS add the system tab bar's height at the bottom (useTabContentInset is 0 then) and
          the status bar's at the top, which is why the top padding leaves it out on iOS. */}
      <ScrollView
        {...tabBarScroll}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: (Platform.OS === "ios" ? 0 : insets.top) + 12,
          paddingBottom: bottom + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* The sky sits inside the scroll view, not beside it: iOS only shrinks the tab bar for a scroll view
            that is the screen's first native child, and a sibling drawn behind (even by zIndex) takes that place. */}
        <View pointerEvents="none" style={[styles.skyBehind, { top: -insets.top, height: height + insets.top }]}>
          <SkyTint prayer={prayer.currentPrayer} height={height + insets.top} sky={sky} />
        </View>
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

  if (!me.data && me.error)
    return frame(
      <ErrorCard error={me.error} onRetry={() => void me.refetch()} />,
    );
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
          sky={night}
          dome={dome}
          centreLabel={centreLabel}
          centreSub={centreSub}
          chapterName={chapterName}
          onCentre={onCentre}
        />
      </View>
      <JourneyCard summary={summary.data} sky={sky} onPress={openMemorizing} />
      {summary.error && !summary.data ? (
        <ErrorCard
          error={summary.error}
          onRetry={() => void summary.refetch()}
        />
      ) : null}
      <View style={styles.panel} testID="orbits-session">
        <Text style={styles.panelLabel}>
          {copy.orbitsSession.toUpperCase()}
        </Text>
        <DailyPortionRow learnerId={learnerId} styles={styles} />
        {steps.map((s, i) => {
          const [title, detail] = stepCopy(s);
          return (
            <StepRow
              key={s.kind}
              step={s}
              title={title}
              detail={detail}
              last={i === steps.length - 1}
              styles={styles}
            />
          );
        })}
        <View style={styles.reciterRow}>
          <MemorizeReciterChip
            ink={sky.ink}
            fill={sky.chip}
            edge={sky.chipEdge}
          />
        </View>
        {next?.route ? (
          <HoldToBegin
            testID="orbits-begin"
            label={copy.orbitsBegin}
            hint={copy.orbitsBeginHint}
            onBegin={begin}
            fill={sky.button}
            ink={sky.buttonInk}
          />
        ) : !portion && !newDone ? (
          <HoldToBegin
            testID="orbits-plan"
            label={copy.orbitsChoose}
            hold={false}
            onBegin={() => go(PLAN_ROUTE)}
            fill={sky.button}
            ink={sky.buttonInk}
          />
        ) : (
          <Text style={styles.doneNote}>{copy.orbitsDoneNote}</Text>
        )}
      </View>
      {inMvp("recite") ? (
        <View style={styles.recite} testID="orbits-recite">
          <ReciteSection styles={styles} sky={sky} />
        </View>
      ) : null}
      <View style={styles.links}>
        {inMvp("hifzTest") ? (
          <Link
            label={copy.hifzTestTitle}
            onPress={openHifzTest}
            styles={styles}
          />
        ) : null}
        {newAyat ? (
          <Link
            label={copy.planTitle}
            onPress={() => go(PLAN_ROUTE)}
            styles={styles}
          />
        ) : null}
      </View>
    </>,
  );
}

function Link({
  label,
  onPress,
  styles,
}: {
  label: string;
  onPress: () => void;
  styles: Styles;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={styles.link}
      hitSlop={6}
    >
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (sky: SkyPalette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: sky.base },
    skyBehind: { position: 'absolute', left: 0, right: 0 },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      paddingHorizontal: 24,
    },
    eyebrow: {
      color: sky.soft,
      fontFamily: "Inter-SemiBold",
      fontSize: 15,
      letterSpacing: 2.5,
    },
    date: {
      color: sky.soft,
      fontFamily: "Inter-Regular",
      fontSize: 13,
      marginTop: 4,
    },
    greeting: { paddingHorizontal: 24, marginTop: 18 },
    hello: {
      color: sky.ink,
      fontFamily: "Inter-SemiBold",
      fontSize: 26,
      lineHeight: 32,
      letterSpacing: -0.4,
    },
    sub: {
      color: sky.soft,
      fontFamily: "Inter-Regular",
      fontSize: 14,
      lineHeight: 20,
      marginTop: 6,
    },
    skyWrap: { alignItems: "center", marginTop: 8 },
    panel: {
      marginHorizontal: 14,
      marginTop: 12,
      borderRadius: 28,
      padding: 18,
      gap: 12,
      backgroundColor: sky.panel,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: sky.panelEdge,
    },
    panelLabel: {
      color: sky.soft,
      fontFamily: "Inter-SemiBold",
      fontSize: 11,
      letterSpacing: 1.6,
    },
    step: { flexDirection: "row", gap: 14, minHeight: 48 },
    rail: { width: 14, alignItems: "center", paddingTop: 4 },
    dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
    dotDone: { backgroundColor: sky.gold, borderColor: sky.gold },
    dotCurrent: {
      borderColor: sky.gold,
      backgroundColor: withAlpha(sky.gold, 0.18),
    },
    dotLater: { borderColor: sky.chipEdge },
    line: { flex: 1, width: 1.5, marginTop: 4, backgroundColor: sky.line },
    lineDone: { backgroundColor: sky.gold },
    stepText: { flex: 1, paddingBottom: 6 },
    stepTitle: { color: sky.ink, fontFamily: "Inter-SemiBold", fontSize: 16 },
    stepDetail: {
      color: sky.soft,
      fontFamily: "Inter-Regular",
      fontSize: 13.5,
      lineHeight: 19,
      marginTop: 2,
    },
    dim: { color: sky.soft },
    doneNote: {
      color: sky.goldSoft,
      fontFamily: "Inter-Regular",
      fontSize: 14,
      textAlign: "center",
      paddingVertical: 6,
    },
    links: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: 8,
      marginTop: 16,
      paddingHorizontal: 14,
    },
    link: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: sky.chipEdge,
      backgroundColor: sky.chip,
    },
    linkText: { color: sky.ink, fontFamily: "Inter-Regular", fontSize: 13.5 },
    recite: { marginTop: 16 },
    reciterRow: { alignItems: "flex-start" },
    loading: {
      marginHorizontal: 20,
      padding: 20,
      minHeight: 96,
      justifyContent: "center",
    },
  });
