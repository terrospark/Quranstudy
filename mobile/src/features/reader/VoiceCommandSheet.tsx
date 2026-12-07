import { copy } from '../../copy';
import { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { AccessibleText } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { listenText } from './listenText';
import { loadSpeechRecognitionRuntime } from './speechRecognitionRuntime';
import { VOICE_COMMAND_LANG, voiceCommandsOnDevice } from './voiceOnDevice';

const speechRecognition = loadSpeechRecognitionRuntime();
const useSpeechRecognitionEvent: NonNullable<ReturnType<typeof loadSpeechRecognitionRuntime>>['useSpeechRecognitionEvent'] =
  speechRecognition?.useSpeechRecognitionEvent ?? (() => undefined);
const speechRecognitionModule = speechRecognition?.ExpoSpeechRecognitionModule;

/** True when this build has speech recognition and the phone can recognise English itself. */
export function voiceCommandsReady(): boolean {
  return !!speechRecognitionModule && voiceCommandsOnDevice(speechRecognitionModule, Platform);
}

export interface VoicePhraseGroup {
  name: string;
  items: readonly string[];
}

interface Props {
  onClose: () => void;
  /** Runs what was said. Returns null when it was done, or a line saying why nothing changed. */
  onCommand: (transcript: string) => string | null;
  /** Start listening as the sheet opens. */
  autoStart?: boolean;
  /** Phrases to offer, grouped. Without them the sheet lists the reader's examples. */
  groups?: readonly VoicePhraseGroup[];
}

function SheetButton({ label, onPress, primary }: { label: string; onPress: () => void; primary: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.button, primary ? { backgroundColor: j.buttonFill } : { borderWidth: 1, borderColor: j.outline }]}
    >
      <AccessibleText style={[styles.buttonText, { color: primary ? j.buttonInk : j.ink }]}>{label}</AccessibleText>
    </Pressable>
  );
}

export function VoiceCommandSheet({ onClose, onCommand, autoStart = false, groups }: Props) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [message, setMessage] = useState('');
  const [missed, setMissed] = useState(false);
  const [denied, setDenied] = useState(false);
  const mountedRef = useRef(true);
  // Checked once, up front, so the sheet never offers a microphone the phone cannot keep on-device.
  const [onDevice] = useState(() => voiceCommandsOnDevice(speechRecognitionModule, Platform));

  useSpeechRecognitionEvent('result', (event) => {
    if (!mountedRef.current) return;
    const result = event.results[0]?.transcript?.trim() ?? '';
    if (!result) return;
    setTranscript(result);
    if (event.isFinal) {
      setListening(false);
      const feedback = onCommand(result);
      if (feedback) {
        setMessage(feedback);
        setMissed(true);
      } else onClose();
    }
  });
  useSpeechRecognitionEvent('end', () => {
    if (mountedRef.current) setListening(false);
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (!mountedRef.current || event.error === 'aborted') return;
    setListening(false);
    if (event.error === 'not-allowed') {
      setDenied(true);
    } else if (event.error === 'language-not-supported') {
      setMessage(copy.voiceNoEnglish);
    } else {
      setMessage(copy.voiceFailed);
    }
  });

  const toggleListening = async () => {
    if (!speechRecognitionModule) {
      setMessage(copy.voiceNeedsBuild);
      return;
    }
    if (listening) {
      speechRecognitionModule.stop();
      return;
    }
    setTranscript('');
    setMessage('');
    setMissed(false);
    // The library quietly uses Apple's or Google's servers when the phone cannot recognise speech
    // itself, so voice commands stay off unless it can.
    if (!onDevice) {
      setMessage(copy.voiceNotOnDevice);
      return;
    }
    // The speech-recogniser permission is kept (not microphone-only): the library says on-device
    // recognition does not need it, but that cannot be checked off a device, and asking is harmless.
    const permission = await speechRecognitionModule.requestPermissionsAsync();
    if (!mountedRef.current) return;
    if (!permission.granted) {
      setDenied(true);
      return;
    }
    try {
      speechRecognitionModule.start({
        lang: VOICE_COMMAND_LANG,
        interimResults: true,
        continuous: false,
        requiresOnDeviceRecognition: true,
        recordingOptions: { persist: false },
      });
      setListening(true);
    } catch {
      setMessage(copy.voiceStartFailed);
    }
  };

  const startRef = useRef(toggleListening);
  useEffect(() => {
    startRef.current = toggleListening;
  });
  useEffect(() => {
    mountedRef.current = true;
    if (autoStart && speechRecognitionModule && onDevice) void startRef.current();
    return () => {
      mountedRef.current = false;
      speechRecognitionModule?.abort();
    };
  }, [autoStart, onDevice]);

  const available = !!speechRecognitionModule && onDevice;
  const quietOrb = [styles.orb, { backgroundColor: j.card, borderWidth: 1, borderColor: j.outline }];
  let body;
  if (denied) {
    body = (
      <>
        <View style={quietOrb}>
          <Icon name="mic" size={26} color={j.muted} />
        </View>
        <AccessibleText accessibilityLiveRegion="polite" style={[styles.big, { color: j.ink }]}>{listenText.voiceDenied}</AccessibleText>
        <AccessibleText style={[styles.para, { color: j.muted }]}>{listenText.voiceDeniedBody}</AccessibleText>
        <SheetButton label={listenText.voiceOpenSettings} onPress={() => void Linking.openSettings()} primary={true} />
        <SheetButton label={listenText.voiceNotNow} onPress={onClose} primary={false} />
      </>
    );
  } else if (missed) {
    body = (
      <>
        <View style={quietOrb}>
          <Icon name="mic" size={26} color={j.muted} />
        </View>
        <AccessibleText accessibilityLiveRegion="polite" style={[styles.big, { color: j.ink }]}>{listenText.voiceMissed}</AccessibleText>
        <AccessibleText style={[styles.para, { color: j.muted }]}>{message}</AccessibleText>
        <SheetButton label={listenText.voiceTryAgain} onPress={() => void toggleListening()} primary={true} />
        <SheetButton label={listenText.voiceCloseButton} onPress={onClose} primary={false} />
      </>
    );
  } else {
    body = (
      <>
        {available ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={listening ? copy.voiceStop : copy.voiceStart}
            accessibilityState={{ selected: listening }}
            onPress={() => void toggleListening()}
            style={[styles.orb, { backgroundColor: j.buttonFill }]}
          >
            <Icon name={listening ? 'stop' : 'mic'} size={30} color={j.buttonInk} />
          </Pressable>
        ) : null}
        {transcript ? (
          <AccessibleText accessibilityLiveRegion="polite" style={[styles.big, { color: j.ink }]}>{`“${transcript}”`}</AccessibleText>
        ) : null}
        <AccessibleText accessibilityLiveRegion="polite" style={[styles.para, { color: j.muted }]}>
          {!speechRecognitionModule ? copy.voiceNeedsBuild : !onDevice ? copy.voiceNotOnDevice : listenText.voicePrompt}
        </AccessibleText>
        {!!message && (
          <AccessibleText accessibilityLiveRegion="polite" style={[styles.para, { color: j.ink }]}>
            {message}
          </AccessibleText>
        )}
        {groups ? (
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {groups.map((g) => (
              <View key={g.name} style={styles.group}>
                <AccessibleText accessibilityRole="header" style={[styles.groupName, { color: j.muted }]}>{g.name.toUpperCase()}</AccessibleText>
                <View style={styles.chips}>
                  {g.items.map((t) => (
                    <View key={t} style={[styles.chip, { borderColor: j.outline }]}>
                      <AccessibleText style={[styles.chipText, { color: j.ink }]}>{`“${t}”`}</AccessibleText>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        ) : (
          <>
            <AccessibleText style={[styles.groupName, { color: j.muted }]}>{copy.voiceTrySaying}</AccessibleText>
            <AccessibleText style={[styles.para, { color: j.muted }]}>
              “Next ayah” · “Go to Surah Al-Baqarah” · “Go to verse 255” · “Go to juz 3” · “Go to page 20” · “Find mercy” · “Next word” · “Pause”
            </AccessibleText>
          </>
        )}
        {available ? <AccessibleText style={[styles.small, { color: j.muted }]}>{copy.voiceHelp}</AccessibleText> : null}
      </>
    );
  }

  return (
    <Modal visible transparent statusBarTranslucent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: withAlpha('#000000', 0.34) }]}>
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <View style={styles.header}>
            <AccessibleText accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {listening ? listenText.voiceListening : copy.voiceTitle}
            </AccessibleText>
            <Pressable accessibilityRole="button" accessibilityLabel={copy.voiceClose} onPress={onClose} style={styles.close}>
              <Icon name="close" size={18} color={j.ink} />
            </Pressable>
          </View>
          {body}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12, paddingTop: 60, paddingBottom: 34 },
  sheet: { borderRadius: 32, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 18, gap: 12, maxHeight: 640 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 17, fontWeight: '700' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  orb: { alignSelf: 'center', width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  big: { fontSize: 20, lineHeight: 26, fontWeight: '700', textAlign: 'center' },
  para: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  small: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  list: { flexGrow: 0 },
  listContent: { gap: 10 },
  group: { gap: 8 },
  groupName: { fontSize: 11, fontWeight: '700', letterSpacing: 0.66 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '600' },
  button: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 15, fontWeight: '600' },
});
