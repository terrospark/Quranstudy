import { HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { useTodayNewAyat } from '../../features/methods/TodayNewAyat';
import { inMvp } from '../../features/mvp';
import { ReciteCardSwift } from '../../features/recite/swift/ReciteCardSwift';
import { router, useIsFocused } from 'expo-router';
import { useRecitePassage } from '../../features/recite/useRecitePassage';
import { useReciteSession } from '../../features/recite/useReciteSession';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ProfileToolbarButton, SwiftCard, SwiftError, SwiftLoading, SwiftScreen, swiftFont } from '../../ui/swift';
import { openHifzTest, openMemorizing, openReview } from './MemorizeTabNative';

function ReciteSection() {
  const found = useRecitePassage();
  const view = useReciteSession(found.passage, useIsFocused());
  if (found.status === 'error') {
    return <SwiftError error={new Error(copy.errorMemorize)} onRetry={found.retry} message={copy.errorMemorize} />;
  }
  if (!found.passage) {
    return (
      <SwiftCard>
        <SwiftLoading label={copy.grammarLoading} />
      </SwiftCard>
    );
  }
  return <ReciteCardSwift view={view} passage={found.passage} onReview={openReview} />;
}

function TabRow({ icon, title, subtitle, onPress }: { icon: 'star' | 'sparkle' | 'scope' | 'book'; title: string; subtitle?: string; onPress?: () => void }) {
  const j = useJariya();
  return (
    <SwiftCard onPress={onPress} label={subtitle ? `${title}, ${subtitle}` : title}>
      <HStack spacing={14} alignment="center">
        <Image systemName={icon} size={20} color={j.ink} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{title}</Text>
          {subtitle ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{subtitle}</Text> : null}
        </VStack>
      </HStack>
    </SwiftCard>
  );
}

/** SwiftUI twin of the Memorize tab. */
export function MemorizeTabSwift() {
  const j = useJariya();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const newAyat = useTodayNewAyat(learnerId);
  const refresh = async () => {
    haptics.refresh();
    await Promise.allSettled([me.refetch()]);
  };
  const frame = (body: React.ReactNode) => (
    <SwiftScreen title={copy.tabMemorize} column="narrow" trailing={<ProfileToolbarButton />} onRefresh={refresh} testID="memorize-tab-swift">
      {body}
    </SwiftScreen>
  );

  if (!me.data && me.error) return frame(<SwiftError error={me.error} onRetry={() => void me.refetch()} />);
  if (me.data && !learnerId) {
    return frame(
      <SwiftCard>
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{copy.learnAddProfile}</Text>
      </SwiftCard>,
    );
  }
  return frame(
    <>
      <TabRow icon="star" title={copy.yourMemorizing} subtitle={copy.memorizeRowSubtitle} onPress={openMemorizing} />
      <TabRow icon="sparkle" title={copy.reviewAndStrengthen} onPress={openReview} />
      {inMvp('hifzTest') ? (
        <TabRow icon="scope" title={copy.hifzTestTitle} subtitle={copy.hifzTestRowSubtitle} onPress={openHifzTest} />
      ) : null}
      {newAyat?.map((r) => (
        <TabRow
          key={r.key}
          icon="book"
          title={r.title}
          subtitle={r.subtitle}
          onPress={r.route ? () => router.push(r.route as never) : undefined}
        />
      ))}
      {inMvp('recite') ? <ReciteSection /> : null}
    </>,
  );
}
