import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { Icon } from '../../ui/icons';
import { cityById } from '../prayer/cities';
import { cityGroups, suggestedCity } from './citySearch';
import { onboardingText as text } from './onboardingText';

interface Props {
  /** The phone refused location, so the note says why a city is asked for. */
  denied: boolean;
  onBack: () => void;
  /** Called with the chosen city's id when "Use <city>" is pressed. */
  onUse: (cityId: string) => void;
}

/**
 * The city step inside the first-open sheet: a search over the app's prayer cities, grouped by
 * country, with the city in the phone's time zone suggested first.
 */
export function CityStep({ denied, onBack, onUse }: Props) {
  const j = useJariya();
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const suggestion = suggestedCity();
  const groups = cityGroups(query);
  const picked = pick ? cityById(pick) : null;

  const choose = (id: string) => {
    if (id !== pick) void haptics.select();
    setPick(id);
  };

  const radio = (on: boolean) => (
    <View style={[styles.radio, on ? { backgroundColor: j.buttonFill } : { borderColor: j.outline, borderWidth: 1.5 }]}>
      {on ? <Icon name="check" color={j.buttonInk} size={14} /> : null}
    </View>
  );

  return (
    <View testID="first-run-city-step" style={styles.root}>
      <View style={styles.head}>
        <Pressable testID="first-run-city-back" accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={onBack} style={styles.back}>
          <Icon name="back" color={j.ink} />
        </Pressable>
        <View style={styles.headText}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{text.cityTitle}</Text>
          <Text style={[styles.note, { color: j.muted }]}>{denied ? text.cityNoteDenied : text.cityNote}</Text>
        </View>
      </View>

      <View style={[styles.search, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
        <Icon name="search" color={j.muted} size={18} />
        <TextInput
          testID="first-run-city-search"
          accessibilityLabel={text.citySearch}
          placeholder={text.citySearch}
          placeholderTextColor={j.muted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.input, { color: j.ink }]}
        />
      </View>

      {!query.trim() && suggestion ? (
        <Pressable
          testID="first-run-city-suggested"
          accessibilityRole="radio"
          accessibilityLabel={`${text.cityName(suggestion.name, suggestion.country)}, ${text.citySuggested}`}
          accessibilityState={{ selected: pick === suggestion.id }}
          onPress={() => choose(suggestion.id)}
          style={[styles.suggest, { backgroundColor: pick === suggestion.id ? j.goldFaint : j.card, borderColor: j.cardBorder }]}
        >
          <Icon name="map" color={j.accent} />
          <View style={styles.headText}>
            <Text style={[styles.cityName, { color: j.ink }]}>{text.cityName(suggestion.name, suggestion.country)}</Text>
            <Text style={[styles.note, { color: j.muted }]}>{text.citySuggested}</Text>
          </View>
          {radio(pick === suggestion.id)}
        </Pressable>
      ) : null}

      <ScrollView
        accessibilityRole="radiogroup"
        accessibilityLabel={text.cityList}
        keyboardShouldPersistTaps="handled"
        style={[styles.list, { backgroundColor: j.card, borderColor: j.cardBorder }]}
      >
        {groups.map((g) => (
          <View key={g.country}>
            <Text accessibilityRole="header" style={[styles.country, { color: j.muted, borderColor: j.cardBorder }]}>{g.country}</Text>
            {g.cities.map((c) => (
              <Pressable
                key={c.id}
                testID={`first-run-city-${c.id}`}
                accessibilityRole="radio"
                accessibilityLabel={text.cityName(c.name, c.country)}
                accessibilityState={{ selected: pick === c.id }}
                onPress={() => choose(c.id)}
                style={[styles.city, pick === c.id && { backgroundColor: j.goldFaint }]}
              >
                <Text style={[styles.cityName, { color: j.ink }]}>{c.name}</Text>
                {radio(pick === c.id)}
              </Pressable>
            ))}
          </View>
        ))}
        {groups.length === 0 ? <Text testID="first-run-city-none" style={[styles.none, { color: j.muted }]}>{text.cityNone}</Text> : null}
      </ScrollView>

      <Pressable
        testID="first-run-city-use"
        accessibilityRole="button"
        accessibilityLabel={picked ? text.cityUse(picked.name) : text.cityPick}
        accessibilityState={{ disabled: !picked }}
        disabled={!picked}
        onPress={() => {
          if (!pick) return;
          void haptics.tick();
          onUse(pick);
        }}
        style={[styles.button, { backgroundColor: j.buttonFill, opacity: picked ? 1 : 0.45 }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>{picked ? text.cityUse(picked.name) : text.cityPick}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12, flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginStart: -10 },
  headText: { flex: 1, gap: 2 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 28 },
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 14 },
  input: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 16, paddingVertical: 10 },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderRadius: 22, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  list: { flexGrow: 0, flexShrink: 1, maxHeight: 320, borderRadius: 22, borderWidth: 1 },
  country: {
    fontFamily: 'Inter-SemiBold', fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase',
    paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4, borderTopWidth: StyleSheet.hairlineWidth,
  },
  city: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 14, gap: 12 },
  cityName: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  radio: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  none: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, padding: 16 },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
