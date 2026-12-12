import { Button, Divider, HStack, Image, ScrollView, Text, VStack } from '@expo/ui/swift-ui';
import {
  Animation,
  accessibilityAddTraits,
  accessibilityLabel,
  animation,
  buttonBorderShape,
  buttonStyle,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
  scaleEffect,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId } from '../../../api/queries';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftPage, SwiftRNHostView, swiftFont, tappable } from '../../../ui/swift';
import { useReduceMotion } from '../../orbits/useSkyMotion';
import { leaveGrammar } from '../grammarNav';
import { ROUTE, chapterTally, nextChapter, openChapter, waypointById, waypointLabel, type Waypoint } from '../route';
import { SentenceLine, stopLabel, useSentenceStop } from '../RouteSentence';
import { useDone } from '../routeStore';
import { sentenceAt, stopAdds } from '../sentence';

/**
 * The Madinah Route in SwiftUI (ADR 0019): the twin of GrammarRouteScreen, with the same rows,
 * routes and test ids. The sentence that grows sits on top; the Arabic line is drawn by React
 * Native in a host so its marks never clip.
 */
export function GrammarRouteSwift() {
  const j = useJariya();
  const learnerId = useActiveLearnerId() ?? null;
  const done = useDone(learnerId);
  const tally = chapterTally(done);
  const next = nextChapter(done);
  return (
    <SwiftPage
      testID="grammar-route"
      column="wide"
      leading={
        <Button
          testID="grammar-back"
          onPress={leaveGrammar}
          modifiers={[accessibilityLabel(copy.readerBack), frame({ width: 44, height: 44 })]}
        >
          <Image systemName="chevron.backward" size={18} color={j.ink} />
        </Button>
      }
    >
      <VStack alignment="leading" spacing={6}>
        <Text modifiers={[swiftFont('display', 28), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
          {copy.grammarRouteTitle}
        </Text>
        <Text testID="route-tally" modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>
          {copy.grammarRouteFound(tally.done, tally.total)}
        </Text>
      </VStack>
      <SentenceCardSwift next={next} />
      {next ? (
        <SwiftCard
          testID="route-next"
          tint={j.accent}
          label={`${copy.grammarRouteContinue}: ${copy.grammarRouteLesson(waypointLabel(next))}, ${next.point}`}
          onPress={() => openChapter(next)}
        >
          <HStack spacing={12} alignment="center">
            <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.bg)]}>
                {`${copy.grammarRouteContinue} · ${copy.grammarRouteLesson(waypointLabel(next))}`}
              </Text>
              <Text modifiers={[swiftFont('display', 16), foregroundStyle(j.bg)]}>{next.point}</Text>
            </VStack>
            <Image systemName="chevron.forward" size={16} color={j.bg} />
          </HStack>
        </SwiftCard>
      ) : null}
      <SwiftCard testID="route-chapters">
        <VStack alignment="leading" spacing={0} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          {ROUTE.map((w, i) => (
            <VStack key={w.id} spacing={0}>
              {i > 0 ? <Divider /> : null}
              <ChapterRowSwift waypoint={w} done={done.includes(w.id)} />
            </VStack>
          ))}
        </VStack>
      </SwiftCard>
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{copy.grammarRouteCredit}</Text>
    </SwiftPage>
  );
}

function SentenceCardSwift({ next }: { next: Waypoint | null }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const { stop, pick } = useSentenceStop(next);
  const s = sentenceAt(stop.id);
  const from = waypointById(s.from);
  return (
    <SwiftCard testID="route-sentence-card">
      <VStack alignment="center" spacing={10} modifiers={[frame({ maxWidth: Infinity })]}>
        <Text
          modifiers={[
            swiftFont('display', 17),
            foregroundStyle(j.ink),
            accessibilityAddTraits(['isHeader']),
            frame({ maxWidth: Infinity, alignment: 'leading' }),
          ]}
        >
          {copy.grammarSentenceTitle}
        </Text>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft), frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          {copy.grammarSentenceHint}
        </Text>
        <SwiftRNHostView>
          <SentenceLine waypointId={stop.id} />
        </SwiftRNHostView>
        <Text
          testID="route-sentence-english"
          modifiers={[swiftFont('display', 18), foregroundStyle(j.ink), multilineTextAlignment('center')]}
        >
          {s.english}
        </Text>
        {from ? (
          <Text
            testID="route-sentence-added"
            modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.goldText), multilineTextAlignment('center')]}
          >
            {`${copy.grammarSentenceAdded} · ${copy.grammarRouteLesson(waypointLabel(from))}: ${s.added}`}
          </Text>
        ) : null}
        <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.soft), frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          {copy.grammarSentenceStops}
        </Text>
        <ScrollView axes="horizontal" showsIndicators={false}>
          <HStack spacing={8} modifiers={[padding({ vertical: 6, horizontal: 2 })]}>
            {ROUTE.map((w) => {
              const on = w.id === stop.id;
              return (
                <Button
                  key={w.id}
                  testID={`stop-${w.id}`}
                  onPress={() => pick(w.id)}
                  modifiers={[
                    buttonStyle(on ? 'borderedProminent' : 'bordered'),
                    buttonBorderShape('circle'),
                    tint(stopAdds(w.id) ? j.gold : j.soft),
                    accessibilityLabel(stopLabel(w)),
                    ...(on ? [accessibilityAddTraits(['isSelected'])] : []),
                    scaleEffect(on ? 1.12 : 1),
                    ...(reduce ? [] : [animation(Animation.snappy(), on ? 1 : 0)]),
                  ]}
                >
                  <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.ink), frame({ minWidth: 28, minHeight: 28 })]}>
                    {waypointLabel(w)}
                  </Text>
                </Button>
              );
            })}
          </HStack>
        </ScrollView>
        <SwiftButton
          variant="tinted"
          label={`${copy.grammarRouteLesson(waypointLabel(stop))}: ${stop.point}`}
          onPress={() => openChapter(stop)}
        />
        <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft), multilineTextAlignment('center')]}>
          {copy.chapterNotQuran}
        </Text>
      </VStack>
    </SwiftCard>
  );
}

function ChapterRowSwift({ waypoint, done }: { waypoint: Waypoint; done: boolean }) {
  const j = useJariya();
  const label = copy.grammarRouteLesson(waypointLabel(waypoint));
  return (
    <HStack
      testID={`route-${waypoint.id}`}
      spacing={12}
      alignment="center"
      modifiers={[
        padding({ vertical: 12 }),
        frame({ maxWidth: Infinity, minHeight: 56, alignment: 'leading' }),
        ...tappable(`${label}, ${waypoint.point}, ${done ? copy.grammarRouteFoundMark : copy.grammarRouteNotFound}`, () =>
          openChapter(waypoint),
        ),
      ]}
    >
      <Image systemName={done ? 'checkmark.circle.fill' : 'circle'} size={22} color={done ? j.accent : j.soft} />
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.soft)]}>{label}</Text>
        <Text modifiers={[swiftFont('display', 16), foregroundStyle(j.ink)]}>{waypoint.point}</Text>
      </VStack>
      <Image systemName="chevron.forward" size={14} color={j.soft} />
    </HStack>
  );
}
