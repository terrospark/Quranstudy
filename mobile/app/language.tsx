import { useLocalSearchParams } from 'expo-router';
import { router } from '../src/navigation/router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../src/ui/AccessibleTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../src/haptics';
import { applyDirection, askToRestart } from '../src/i18n/direction';
import { formatMessage } from '../src/i18n/format';
import type { Language, LanguageCode, MessageKey } from '../src/i18n/generated/catalog';
import { isBeta, visibleLanguages } from '../src/i18n/language';
import { currentLanguage, useInterfaceLanguage } from '../src/i18n/store';
import { useLearner } from '../src/state/learner';
import { useJariya } from '../src/theme/theme';
import { AccessibleText as Text } from '../src/ui/AccessibleText';

/** "Hausa, Beta" or "العربية, Arabic, Beta": the native name, the English one if different, and the badge. */
function rowLabel(lang: Language, beta: string): string {
  const parts = [lang.nativeName];
  if (lang.name !== lang.nativeName) parts.push(lang.name);
  if (isBeta(lang)) parts.push(beta);
  return parts.join(', ');
}

/**
 * Choose the Interface Language: the first screen of a fresh install, and Settings → App language.
 * The screen previews the tapped language before anything is saved.
 */
export default function LanguageScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromSettings = from === 'settings';
  const [initial] = useState(currentLanguage);
  const [selected, setSelected] = useState<LanguageCode>(initial);
  const [query, setQuery] = useState('');
  const say = (key: MessageKey) => formatMessage(selected, key);

  // The language in use first, then the rest in catalog order.
  const ordered = useMemo(() => {
    const all = visibleLanguages();
    const first = all.filter((l) => l.code === initial);
    return [...first, ...all.filter((l) => l.code !== initial)];
  }, [initial]);
  const q = query.trim().toLowerCase();
  const shown = q ? ordered.filter((l) => l.name.toLowerCase().includes(q) || l.nativeName.toLowerCase().includes(q)) : ordered;

  const pick = (code: LanguageCode) => {
    void haptics.tick();
    setSelected(code);
  };

  const leave = () => {
    if (!fromSettings) router.replace('/welcome');
    else if (router.canGoBack()) router.back();
    else router.replace('/settings');
  };

  const save = () => {
    // From Settings the choice is the active Learner's; during onboarding it is the Account's.
    const learnerId = fromSettings ? useLearner.getState().learnerId : null;
    useInterfaceLanguage.getState().setLanguage(selected, learnerId);
    if (applyDirection(selected).needsRestart) askToRestart(selected, leave);
    else leave();
  };

  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {say('languageTitle')}
      </Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={say('languageSearch')}
        placeholderTextColor={j.soft}
        autoCorrect={false}
        autoCapitalize="none"
        style={[styles.search, { color: j.ink, backgroundColor: j.card, borderColor: j.outline }]}
      />
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        {shown.length === 0 ? <Text style={[styles.empty, { color: j.soft }]}>{say('languageNoMatch')}</Text> : null}
        {shown.map((lang) => {
          const on = lang.code === selected;
          return (
            <Pressable
              key={lang.code}
              accessibilityRole="radio"
              accessibilityLabel={rowLabel(lang, say('languageBeta'))}
              accessibilityState={{ selected: on }}
              onPress={() => pick(lang.code)}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: j.card, borderColor: on ? j.accent : j.outline, borderWidth: on ? 2 : 1, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.names}>
                <Text style={[styles.native, { color: j.ink }]}>{lang.nativeName}</Text>
                {lang.name !== lang.nativeName ? <Text style={[styles.english, { color: j.soft }]}>{lang.name}</Text> : null}
              </View>
              {isBeta(lang) ? (
                <View style={[styles.badge, { borderColor: j.outline }]}>
                  <Text style={[styles.badgeText, { color: j.soft }]}>{say('languageBeta')}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={say('languageContinue')}
        onPress={save}
        style={[styles.primary, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[styles.primaryText, { color: j.buttonInk }]}>{say('languageContinue')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 14 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 32, lineHeight: 38 },
  search: { borderWidth: 1, borderRadius: 14, minHeight: 48, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  list: { gap: 10, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, paddingHorizontal: 18, paddingVertical: 12, minHeight: 60, gap: 12 },
  names: { flex: 1, gap: 2 },
  native: { fontFamily: 'Inter-SemiBold', fontSize: 18 },
  english: { fontFamily: 'Inter-Regular', fontSize: 14 },
  empty: { fontFamily: 'Inter-Regular', fontSize: 16, textAlign: 'center', paddingVertical: 24 },
  badge: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontFamily: 'Inter-Regular', fontSize: 12 },
  primary: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
});
