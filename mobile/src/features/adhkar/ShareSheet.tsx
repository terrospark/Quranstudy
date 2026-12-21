import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { radius, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon, type IconName } from '../../ui/icons';
import { canShareImage } from './shareDhikr';

interface Props {
  visible: boolean;
  onClose(): void;
  /** Copies the dhikr's text; true when it was copied. */
  onCopy(): Promise<boolean>;
  /** Pictures the dhikr and offers it to the phone's share sheet. Called after the sheet has closed. */
  onImage(): void;
  /** The last picture could not be shared. */
  imageFailed: boolean;
}

/**
 * The small sheet behind the Share button: "Copy text" (which says "Copied" on its own row) and
 * "Share as image", which is left out where the phone cannot hand a picture on (the web build).
 */
export function ShareSheet(props: Props) {
  // Mounted only while open, so each opening starts fresh ("Copied" is not remembered).
  return props.visible ? <OpenSheet {...props} /> : null;
}

function OpenSheet({ onClose, onCopy, onImage, imageFailed }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);
  const [image, setImage] = useState(false);
  useEffect(() => {
    let live = true;
    void canShareImage().then((ok) => live && setImage(ok));
    return () => {
      live = false;
    };
  }, []);

  const row = (testID: string, icon: IconName, label: string, onPress: () => void) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderColor: j.cardBorder }, pressed && styles.pressed]}
    >
      <Icon name={icon} color={j.ink} size={20} />
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: j.ink }]}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable testID="adhkar-share-scrim" accessibilityLabel={copy.adhkar.share} style={[styles.scrim, { paddingBottom: insets.bottom + 12 }]} onPress={onClose}>
        <View testID="adhkar-share-sheet" accessibilityViewIsModal style={[styles.card, { backgroundColor: j.bg, borderColor: j.cardBorder }]}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.adhkar.shareTitle}
          </Text>
          {row('adhkar-share-copy', 'file', copied ? copy.adhkar.shareCopied : copy.adhkar.shareCopyText, () => {
            void onCopy().then((ok) => setCopied(ok));
          })}
          {image ? row('adhkar-share-image', 'share', copy.adhkar.shareAsImage, onImage) : null}
          {imageFailed ? (
            <Text testID="adhkar-share-failed" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.failed, { color: j.muted }]}>
              {copy.adhkar.shareImageFailed}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // No scrim token exists; ActionMenu and AdhkarOfDayAsk draw the same dim.
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end', paddingHorizontal: 12 },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.sm, maxWidth: 520, width: '100%', alignSelf: 'center' },
  title: { fontFamily: typeTokens.display, fontSize: 20, lineHeight: 26, marginBottom: space.xs },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, borderRadius: radius.control, borderWidth: StyleSheet.hairlineWidth },
  rowText: { fontFamily: typeTokens.uiMedium, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  failed: { fontFamily: typeTokens.ui, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  pressed: { opacity: 0.72 },
});
