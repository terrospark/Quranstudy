import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDailyPortion, useMarkDone } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { pageTickView } from '../portion/pageTick';

interface Props {
  /** The verse keys on one printed page (or the part of it in this surah). */
  pageKeys: string[];
  learnerId: string | null;
  /** In a list the button sits in the flow; over a page it floats (the caller positions it). */
  inline?: boolean;
  /** Small enough for the printed page's 36pt footer strip; the touch area stays 44pt. */
  strip?: boolean;
}

/**
 * "Mark this page read": ticks every ayah of today's read slice on a page in one request.
 * Renders nothing unless the Learner reads by pages or juz and the page holds today's ayat,
 * so a guest, a Learner without a portion, or a page outside the slice never sees it.
 * It subscribes to the cached daily portion itself, so a tick re-renders only this button.
 */
export const PageReadButton = memo(function PageReadButton({ pageKeys, learnerId, inline, strip }: Props) {
  const state = useDailyPortion(learnerId).data;
  const { mutate } = useMarkDone(learnerId);
  const j = useJariya();
  const view = pageTickView(state, pageKeys);
  if (!view) return null;
  const done = view.kind === 'done';
  return (
    <View style={inline ? styles.inline : styles.float} pointerEvents="box-none">
      <Pressable
        testID="page-read-button"
        accessibilityRole="button"
        accessibilityLabel={done ? copy.pageRead : copy.markPageRead}
        accessibilityState={{ disabled: done }}
        disabled={done}
        hitSlop={strip ? 6 : undefined}
        onPress={() => {
          if (view.kind !== 'mark') return;
          mutate({ verseKeys: view.keys });
          void haptics.tick();
        }}
        style={[
          styles.pill,
          strip && styles.pillStrip,
          done
            ? { borderColor: j.outline, borderWidth: StyleSheet.hairlineWidth, backgroundColor: 'transparent' }
            : { backgroundColor: j.buttonFill, shadowColor: j.ink },
        ]}
      >
        <Text maxFontSizeMultiplier={strip ? 1.2 : undefined} style={[styles.text, { color: done ? j.soft : j.buttonInk }]}>
          {done ? `✓ ${copy.pageRead}` : copy.markPageRead}
        </Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  inline: { alignItems: 'center', paddingVertical: 10 },
  float: { alignItems: 'center' },
  pill: {
    minHeight: 40,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
  pillStrip: { minHeight: 32, paddingVertical: 3 },
  text: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
