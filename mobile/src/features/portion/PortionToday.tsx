import { useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId, useChapters, useDailyPortion } from '../../api/queries';
import type { Chapter, DailyPortionState, PortionWay } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { router } from '../../navigation/router';
import { useIsChildDevice } from '../../state/childDevice';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Icon } from '../../ui/icons';
import { ProgressRing } from '../../ui/primitives/ProgressRing';
import { SheetLoading } from '../family/ProfileSheet';
import { sheet } from '../reader/sheetStyles';
import { openMemorizePortion } from './openMemorizePortion';
import { openReadPortion } from './openReadPortion';
import { closestWay, dayDone, doneByLabel, wayCard, type WayCard as WayCardModel } from './wayModel';
import { enabledWays } from './ways';

function open(card: WayCardModel, state: DailyPortionState, learnerId?: string | null) {
  haptics.select();
  // This page is a sheet; the reader and the memorize screen are full screens. Pushed while the
  // sheet is up they open underneath it and the sheet stays on top, so the sheet closes first.
  if (router.canDismiss()) router.dismiss();
  if (card.way === 'read') openReadPortion(card.path ?? '/reader/1');
  else openMemorizePortion(state, learnerId);
}

/** One way for today: what the slice is, how far along, and one button. */
function WayChoice({
  card,
  state,
  closest,
  completedBy,
  dayIsDone,
  learnerId,
}: {
  card: WayCardModel;
  state: DailyPortionState;
  closest: boolean;
  completedBy: PortionWay | null;
  dayIsDone: boolean;
  learnerId: string | null;
}) {
  const j = useJariya();
  const title = card.way === 'read' ? copy.portionWayRead : copy.portionWayMemorize;
  const finishedIt = dayIsDone && completedBy === card.way;
  const asExtra = dayIsDone && !finishedIt;
  const badge = finishedIt ? copy.portionFinished : asExtra ? copy.portionExtra : closest ? copy.portionClosest : null;
  const label = asExtra ? (card.way === 'read' ? copy.portionExtraRead : copy.portionExtraMemorize) : card.action;
  return (
    <View
      testID={`today-${card.way}`}
      style={[styles.card, { backgroundColor: j.bg, borderColor: closest ? j.ink : j.cardBorder, borderWidth: closest ? 2 : 1 }]}
    >
      <View style={styles.top}>
        <View style={styles.ring}>
          <ProgressRing value={card.fraction} size={56} label={`${title}, ${card.progress}`} />
          {card.fraction >= 1 ? (
            <View testID={`way-finished-${card.way}`} pointerEvents="none" style={styles.tick}>
              <Icon name="check" color={j.ink} size={24} />
            </View>
          ) : null}
        </View>
        <View style={styles.text}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
            {title}
          </Text>
          {card.range ? <Text style={[styles.range, { color: j.ink }]}>{card.range}</Text> : null}
          <Text style={[styles.progress, { color: j.soft }]}>{card.progress}</Text>
        </View>
      </View>
      {badge ? (
        <Text testID={`badge-${card.way}`} style={[styles.badge, { color: j.tintInk, backgroundColor: j.tintFill }]}>
          {badge}
        </Text>
      ) : null}
      <ActionButton label={label} variant={finishedIt || asExtra ? 'tinted' : closest ? 'filled' : 'tinted'} onPress={() => open(card, state, learnerId)} />
    </View>
  );
}

function TodayBody({ state, chapters, learnerId, id }: { state: DailyPortionState; chapters: Chapter[]; learnerId: string | null; id?: string }) {
  const j = useJariya();
  // A child does not set their own Daily Portion: /portion is closed on a Child Device.
  const isChild = useIsChildDevice();
  if (!state.settings) {
    return <Text style={[styles.range, { color: j.soft }]}>{copy.noGoal}</Text>;
  }
  const ways = enabledWays(state.settings.ways);
  const done = dayDone(state);
  const by = doneByLabel(state);
  const closest = closestWay(state);
  return (
    <>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {done ? (by ?? copy.doneToday) : copy.portionTodayHeading}
      </Text>
      {ways.map((w) => (
        <WayChoice
          key={w}
          card={wayCard(state, w, chapters)}
          state={state}
          closest={closest === w}
          completedBy={state.today.completedBy}
          dayIsDone={done}
          learnerId={learnerId}
        />
      ))}
      {isChild ? null : (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={copy.portionChange}
          onPress={() => (id ? router.push({ pathname: '/portion', params: { id } }) : router.push('/portion'))}
          style={styles.change}
        >
          <Text style={[styles.changeText, { color: j.accent }]}>{copy.portionChange}</Text>
        </Pressable>
      )}
    </>
  );
}

/** "How will you finish today?": the Learner who may read or memorize picks one for today's slice. */
export function PortionToday() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const active = useActiveLearnerId();
  const learnerId = id ?? active;
  const portion = useDailyPortion(learnerId);
  const chapters = useChapters();
  let body: React.ReactNode;
  if (!portion.data && portion.error) body = <ErrorCard error={portion.error} onRetry={() => void portion.refetch()} />;
  else if (!portion.data) body = <SheetLoading height={240} />;
  else body = <TodayBody state={portion.data} chapters={chapters.data ?? []} learnerId={learnerId} id={id} />;
  return (
    <ScrollView contentContainerStyle={sheet.body}>
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ring: { width: 56, height: 56 },
  tick: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 28 },
  range: { fontFamily: 'Inter-Medium', fontSize: 17, lineHeight: 24 },
  progress: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  badge: { alignSelf: 'flex-start', fontFamily: 'Inter-SemiBold', fontSize: 13, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, overflow: 'hidden' },
  change: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  changeText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
