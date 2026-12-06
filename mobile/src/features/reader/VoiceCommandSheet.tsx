import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useJariya } from '../../theme/theme';
import { AccessibleText } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { loadSpeechRecognitionRuntime } from './speechRecognitionRuntime';
import { VOICE_COMMAND_LANG, voiceCommandsOnDevice } from './voiceOnDevice';

const speechRecognition = loadSpeechRecognitionRuntime();
const useSpeechRecognitionEvent: NonNullable<ReturnType<typeof loadSpeechRecognitionRuntime>>['useSpeechRecognitionEvent'] =
  speechRecognition?.useSpeechRecognitionEvent ?? (() => undefined);
const speechRecognitionModule = speechRecognition?.ExpoSpeechRecognitionModule;
const unavailableMessage =
  'Voice commands require a development build. Reciter playback can still be tested in Expo Go.';

const notOnDeviceMessage = "Voice commands need on-device speech recognition, which this device doesn't offer.";

interface Props {
  onClose: () => void;
  onCommand: (transcript: string) => string | null;
}

export function VoiceCommandSheet({ onClose, onCommand }: Props) {
  const j = useJariya();
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [message, setMessage] = useState('');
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
      if (feedback) setMessage(feedback);
      else onClose();
    }
  });
  useSpeechRecognitionEvent('end', () => {
    if (mountedRef.current) setListening(false);
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (!mountedRef.current || event.error === 'aborted') return;
    setListening(false);
    if (event.error === 'not-allowed') {
      setMessage('Allow microphone and speech recognition access in device settings to use voice commands.');
    } else if (event.error === 'language-not-supported') {
      setMessage("This phone's offline English speech isn't installed. You can add it in the phone's speech settings.");
    } else {
      setMessage('Speech recognition could not complete. Please try again.');
    }
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      speechRecognitionModule?.abort();
    };
  }, []);

  const toggleListening = async () => {
    if (!speechRecognitionModule) {
      setMessage(unavailableMessage);
      return;
    }
    if (listening) {
      speechRecognitionModule.stop();
      return;
    }
    setTranscript('');
    setMessage('');
    // The library quietly uses Apple's or Google's servers when the phone cannot recognise speech
    // itself, so voice commands stay off unless it can.
    if (!onDevice) {
      setMessage(notOnDeviceMessage);
      return;
    }
    // The speech-recogniser permission is kept (not microphone-only): the library says on-device
    // recognition does not need it, but that cannot be checked off a device, and asking is harmless.
    const permission = await speechRecognitionModule.requestPermissionsAsync();
    if (!mountedRef.current) return;
    if (!permission.granted) {
      setMessage('Allow microphone and speech recognition access in device settings to use voice commands.');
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
      setMessage('Speech recognition could not start. Please try again.');
    }
  };

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: j.bg }]}>
        <View style={styles.header}>
          <AccessibleText style={[styles.title, { color: j.ink }]}>Voice commands</AccessibleText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close voice commands"
            onPress={onClose}
            hitSlop={12}
            style={styles.close}
          >
            <Icon name="close" size={20} color={j.soft} />
          </Pressable>
        </View>
        <AccessibleText style={[styles.help, { color: j.soft }]}>
          {!speechRecognitionModule
            ? unavailableMessage
            : !onDevice
              ? notOnDeviceMessage
              : 'Tap the microphone, speak in English, then pause. Your audio is not saved.'}
        </AccessibleText>
        <View style={[styles.transcript, { backgroundColor: j.surface, borderColor: j.outline }]}>
          <AccessibleText accessibilityLiveRegion="polite" style={[styles.transcriptText, { color: j.ink }]}>
            {transcript || (listening ? 'Listening…' : 'Your command will appear here.')}
          </AccessibleText>
        </View>
        {!!message && (
          <AccessibleText accessibilityLiveRegion="polite" style={[styles.message, { color: j.soft }]}>
            {message}
          </AccessibleText>
        )}
        {speechRecognitionModule && onDevice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={listening ? 'Stop listening' : 'Start voice command'}
            accessibilityState={{ selected: listening }}
            onPress={() => void toggleListening()}
            style={[styles.micButton, { backgroundColor: listening ? j.accent : j.buttonFill }]}
          >
            <Icon name={listening ? 'stop' : 'mic'} size={26} color={j.buttonInk} />
            <AccessibleText style={[styles.micLabel, { color: j.buttonInk }]}>
              {listening ? 'Stop listening' : 'Tap to speak'}
            </AccessibleText>
          </Pressable>
        ) : null}
        <AccessibleText style={[styles.examplesTitle, { color: j.ink }]}>Try saying</AccessibleText>
        <AccessibleText style={[styles.examples, { color: j.soft }]}>
          “Next ayah” · “Go to Surah Al-Baqarah” · “Go to verse 255” · “Go to juz 3” · “Go to page 20” · “Find mercy” · “Next word” · “Pause”
        </AccessibleText>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 22, fontWeight: '700' },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  help: { fontSize: 15, lineHeight: 22, marginTop: 12 },
  transcript: { minHeight: 74, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 16, justifyContent: 'center', marginTop: 24 },
  transcriptText: { fontSize: 17, lineHeight: 24 },
  message: { fontSize: 14, lineHeight: 20, marginTop: 10 },
  micButton: { minHeight: 56, borderRadius: 18, marginTop: 22, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  micLabel: { fontSize: 16, fontWeight: '600' },
  examplesTitle: { fontSize: 16, fontWeight: '600', marginTop: 28 },
  examples: { fontSize: 14, lineHeight: 22, marginTop: 8 },
});
