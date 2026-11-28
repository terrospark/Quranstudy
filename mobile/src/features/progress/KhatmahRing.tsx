import { useMemo } from 'react';
import { View } from 'react-native';
import type { ChapterRead } from '../../api/types';
import { copy } from '../../copy';
import { khatmahRingView } from '../../native/jariyaUI';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { SwiftRNHostView } from '../../ui/swift/SwiftRNHostView';
import { KhatmahRingSvg, type KhatmahRingColors } from './KhatmahRingSvg';
import { juzProgress, khatmahSummary } from './quranIndex';

/** Juz fractions and the words around the ring, from the profile's per-surah reads. */
export function useKhatmah(chapters: readonly ChapterRead[] | undefined) {
  return useMemo(() => {
    const juz = juzProgress(chapters ?? []);
    const summary = khatmahSummary(juz);
    return {
      juz,
      ...summary,
      title: `${summary.complete}`,
      caption: `${copy.khatmahCaption}\n${copy.khatmahRead(summary.read)}`,
      label: copy.khatmahLabel(summary.complete, summary.read),
    };
  }, [chapters]);
}

// Resolved once: the build either has the native view or it does not.
const NativeRing = khatmahRingView();

export function useRingColors(): KhatmahRingColors {
  const j = useJariya();
  return { gold: j.gold, goldDeep: j.goldText, track: j.track, ink: j.ink, muted: j.muted };
}

/** compact: a small ring whose caption is only "juz complete", because the card beside it says the rest. */
/** `caption` overrides the words under the count; pass '' for a ring too small for them. */
type Props = { chapters: readonly ChapterRead[] | undefined; size?: number; compact?: boolean; caption?: string };

/**
 * The khatmah ring inside a SwiftUI page: the native SwiftUI view (gold sweep, staggered reveal,
 * a haptic per completed juz) when this build has it, otherwise the SVG ring in an RN host.
 */
export function KhatmahRingSwift({ chapters, size = 232, compact, caption: override }: Props) {
  const k = useKhatmah(chapters);
  const caption = override ?? (compact ? copy.khatmahCaption : k.caption);
  const colors = useRingColors();
  const { reduceMotion } = useA11y();
  if (NativeRing) {
    return (
      <NativeRing
        testID="khatmah-ring-native"
        juz={k.juz}
        size={size}
        {...colors}
        title={k.title}
        caption={caption}
        label={k.label}
        reduceMotion={reduceMotion}
      />
    );
  }
  return (
    <SwiftRNHostView>
      <View style={{ alignItems: 'center' }}>
        <KhatmahRingSvg juz={k.juz} size={size} colors={colors} title={k.title} caption={caption} label={k.label} />
      </View>
    </SwiftRNHostView>
  );
}

/** The khatmah ring on a React Native screen (Android). */
export function KhatmahRing({ chapters, size = 220, compact, caption: override }: Props) {
  const k = useKhatmah(chapters);
  const colors = useRingColors();
  const caption = override ?? (compact ? copy.khatmahCaption : k.caption);
  return <KhatmahRingSvg juz={k.juz} size={size} colors={colors} title={k.title} caption={caption} label={k.label} />;
}
