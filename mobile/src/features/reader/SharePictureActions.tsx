import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../platform/confirm';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { saveAyahPicture } from './AyahShareCard';
import { sharePictureText as t } from './text/sharePicture';

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

/** How long "Saved to Photos" stays on the button before it can save again. */
const SAVED_MS = 2200;

/**
 * The two things people do with the share card, side by side under it: keep it (Save to Photos,
 * the main button) or send it (Share). Saving says so on the button itself, so there is no doubt
 * the picture is in Photos.
 */
export function SharePictureActions({
  card,
  onShare,
}: {
  card: RefObject<ComponentRef<typeof View> | null>;
  onShare: () => void;
}) {
  const j = useJariya();
  const [state, setState] = useState<SaveState>('idle');

  useEffect(() => {
    if (state !== 'saved' && state !== 'failed') return;
    const timer = setTimeout(() => setState('idle'), SAVED_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const save = async () => {
    if (state === 'saving') return;
    void haptics.tick();
    setState('saving');
    const result = await saveAyahPicture(card);
    if (result === 'saved') {
      void haptics.success();
      setState('saved');
      return;
    }
    setState(result === 'failed' ? 'failed' : 'idle');
    if (result === 'denied') {
      void haptics.warn();
      confirmAction({ title: t.deniedTitle, body: t.deniedBody, cancel: t.notNow, confirm: t.openSettings, onConfirm: () => void Linking.openSettings() });
    }
  };

  const saved = state === 'saved';
  const label = state === 'saving' ? t.saving : saved ? t.saved : t.save;
  return (
    <View style={styles.row}>
      <Pressable
        testID="share-card-save"
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: state === 'saving', disabled: state === 'saving' }}
        onPress={() => void save()}
        style={({ pressed }) => [styles.button, styles.save, { backgroundColor: j.buttonFill, opacity: pressed ? 0.85 : 1 }]}
      >
        {state === 'saving' ? (
          <ActivityIndicator size="small" color={j.buttonInk} />
        ) : (
          <Icon name={saved ? 'check' : 'download'} color={j.buttonInk} size={18} />
        )}
        <Text numberOfLines={1} style={[styles.label, { color: j.buttonInk }]}>{label}</Text>
      </Pressable>
      <Pressable
        testID="share-card-share"
        accessibilityRole="button"
        accessibilityLabel={t.share}
        onPress={onShare}
        style={({ pressed }) => [
          styles.button,
          styles.share,
          { backgroundColor: withAlpha(j.accent, pressed ? 0.2 : 0.12), borderColor: withAlpha(j.accent, 0.35) },
        ]}
      >
        <Icon name="share" color={j.accent} size={18} />
        <Text numberOfLines={1} style={[styles.label, { color: j.accent }]}>{t.share}</Text>
      </Pressable>
      {state === 'failed' && (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: j.muted }]}>{t.failed}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  button: {
    minHeight: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  save: {
    flex: 3,
  },
  share: {
    flex: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    fontFamily: font.uiSemiBold,
    fontSize: 15.5,
  },
  error: {
    width: '100%',
    fontFamily: font.uiMedium,
    fontSize: 13,
    textAlign: 'center',
  },
});
