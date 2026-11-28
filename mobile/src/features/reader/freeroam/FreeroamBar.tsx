import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { copy } from '../../../copy';
import { Icon, type IconName } from '../../../ui/icons';
import { swiftUIScreens } from '../../../ui/swift/available';
import { getMushafStyle } from '../mushafStyles';
import { useReaderSettings } from '../readerSettings';
import { chromePalette, type ChromePalette } from './chromePalette';
import { FreeroamBarSwift } from './FreeroamBarSwift';
import { Slide } from './Slide';
import { useFreeroamBarActions, type FreeroamBarActions } from './useFreeroamBarActions';
import { remainingLabel } from './useTimedAutoScroll';

export interface FreeroamAutoScroll {
  running: boolean;
  start: () => void;
  stop: () => void;
  minutesPerJuz: number;
  faster: () => void;
  slower: () => void;
  remainingMs: number;
}

interface Props {
  /** The surah at the top of the screen; Play, Bookmarks and Share are scoped to it. */
  chapter: number;
  visibleVerse: () => number | null;
  page: number;
  /** The ayah the reader last tapped, if any. */
  tappedVerseKey: string | null;
  /** Share of the current juz still ahead, 0 to 1. */
  juzRemaining: number;
  autoScroll: FreeroamAutoScroll;
  /** Reading on down: the bar folds into a small capsule with Play and Auto Scroll. */
  compact?: boolean;
  /** Called as Play starts or pauses, so the reader can hand the selection's light to the Recited ayah. */
  onPlay?: () => void;
  /** PROTOTYPE: the Translation button that takes Share's place. */
  translation?: { open: boolean; toggle: () => void };
}

/** What each bar view is given. */
export interface FreeroamBarViewProps {
  juzRemaining: number;
  autoScroll: FreeroamAutoScroll;
  palette: ChromePalette;
  compact: boolean;
  actions: FreeroamBarActions;
  /** PROTOTYPE: when given, Translation stands where Share was. */
  translation?: { open: boolean; toggle: () => void };
}

/** "¾" for the juz left, to the nearest quarter (never below ¼). */
export function juzFractionLabel(remaining: number): string {
  const quarters = Math.min(4, Math.max(1, Math.round(remaining * 4)));
  return ['', '¼', '½', '¾', '1'][quarters];
}

function BarButton({ icon, label, onPress, active, palette }: { icon: IconName; label: string; onPress: () => void; active?: boolean; palette: ChromePalette }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <View style={[styles.disc, active && { backgroundColor: palette.active }]}>
        <Icon name={icon} color={palette.ink} size={20} />
      </View>
      <Text numberOfLines={1} style={[styles.caption, { color: palette.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Where glass is not available: a solid strip, which slides away as a small Play / Auto Scroll capsule slides in. */
function FreeroamBarNative({ juzRemaining, autoScroll, palette, compact, actions, translation }: FreeroamBarViewProps) {
  const insets = useSafeAreaInsets();
  const { strip, ink, active } = palette;
  const inkText = { color: ink };
  const wash = { backgroundColor: active };
  const toggleAuto = () => (autoScroll.running ? autoScroll.stop() : autoScroll.start());
  return (
    <View testID="freeroam-bar" pointerEvents="box-none">
      <Slide shown={!compact} offset={180}>
        <View style={[styles.wrap, { backgroundColor: strip, paddingBottom: insets.bottom + 8 }]}>
          {autoScroll.running && (
            <View style={styles.paceRow}>
              <View testID="freeroam-autoscroll-pill" style={[styles.pill, wash]}>
                <Text style={[styles.pillText, inkText]}>{copy.freeroamRemaining(juzFractionLabel(juzRemaining), remainingLabel(autoScroll.remainingMs))}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamSlower} onPress={autoScroll.slower} style={[styles.step, wash]}>
                <Text style={[styles.stepText, inkText]}>−</Text>
              </Pressable>
              <Text style={[styles.pillText, inkText]}>{copy.freeroamPace(autoScroll.minutesPerJuz)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamFaster} onPress={autoScroll.faster} style={[styles.step, wash]}>
                <Text style={[styles.stepText, inkText]}>+</Text>
              </Pressable>
            </View>
          )}
          <View style={styles.row}>
            <BarButton icon={actions.playing ? 'pause' : 'play'} label={copy.freeroamPlay} active={actions.playing} onPress={actions.play} palette={palette} />
            <BarButton icon="bookmark" label={copy.freeroamBookmarks} onPress={actions.bookmark} palette={palette} />
            <BarButton icon="sound" label={copy.freeroamAutoScroll} active={autoScroll.running} onPress={toggleAuto} palette={palette} />
            {translation ? (
              <BarButton icon="language" label="Translation" active={translation.open} onPress={translation.toggle} palette={palette} />
            ) : (
              <BarButton icon="share" label={copy.freeroamShare} onPress={actions.share} palette={palette} />
            )}
            <BarButton icon="tafsir" label={copy.tafsir} onPress={actions.openTafsir} palette={palette} />
            <BarButton icon="more" label={copy.readerMore} onPress={actions.more} palette={palette} />
          </View>
        </View>
      </Slide>
      <Slide shown={compact} offset={120} style={[styles.compactRow, { bottom: insets.bottom + 10 }]}>
        <View testID="freeroam-bar-compact" style={[styles.capsule, { backgroundColor: strip }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamPlay} onPress={actions.play} style={styles.capsuleButton}>
            <Icon name={actions.playing ? 'pause' : 'play'} color={ink} size={20} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamAutoScroll} onPress={toggleAuto} style={styles.capsuleButton}>
            <Icon name="sound" color={ink} size={20} />
          </Pressable>
          {autoScroll.running && (
            <Text style={[styles.pillText, inkText]}>{`${juzFractionLabel(juzRemaining)} · ${remainingLabel(autoScroll.remainingMs)}`}</Text>
          )}
        </View>
      </Slide>
    </View>
  );
}

/** Play, Bookmarks, Auto Scroll, Share, Tafsir and More: floating Liquid Glass on iOS, a solid strip elsewhere, in the Mushaf style's bar colour. */
export const FreeroamBar = memo(function FreeroamBar({ chapter, visibleVerse, page, tappedVerseKey, juzRemaining, autoScroll, compact = false, onPlay, translation }: Props) {
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const actions = useFreeroamBarActions({ chapter, visibleVerse, page, tappedVerseKey, onPlay });
  const props: FreeroamBarViewProps = { juzRemaining, autoScroll, palette: chromePalette(style), compact, actions, translation };
  return (
    <>
      {swiftUIScreens() ? <FreeroamBarSwift {...props} /> : <FreeroamBarNative {...props} />}
    </>
  );
});

const styles = StyleSheet.create({
  wrap: { paddingTop: 8, paddingHorizontal: 8, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  button: { flex: 1, alignItems: 'center', gap: 4, minHeight: 56 },
  pressed: { opacity: 0.6, transform: [{ scale: 0.94 }] },
  disc: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  caption: { fontFamily: 'Inter-Medium', fontSize: 11 },
  paceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  pill: { paddingHorizontal: 12, minHeight: 28, borderRadius: 14, justifyContent: 'center' },
  pillText: { fontFamily: 'Inter-Medium', fontSize: 12 },
  step: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: 'Inter-SemiBold', fontSize: 18 },
  compactRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  capsule: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingHorizontal: 8, borderRadius: 24 },
  capsuleButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
