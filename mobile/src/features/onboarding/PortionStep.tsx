import { StyleSheet, View } from 'react-native';
import type { DailyPortionUnit } from '../../api/types';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Segmented } from '../../ui/Segmented';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { useReaderSettings } from '../reader/readerSettings';
import { CardLabel, StepCard, Stepper, SwitchRow } from './controls';
import { onboardingText as text } from './onboardingText';
import { PORTION_MAX, PORTION_START, stepPortion, type PortionChoice } from './portionChoice';

/** "7 ayat", in the app language. */
export const portionLabel = ({ unit, amount }: PortionChoice) => `${amount} ${copy.unitLabel(amount, unit)}`;

interface Props {
  value: PortionChoice;
  onChange: (choice: PortionChoice) => void;
  /** No account yet: say plainly where the choice is kept until there is one. */
  guest: boolean;
}

/** "Your daily portion": the unit and the amount, then what the reader shows beside the Arabic. */
export function PortionStep({ value, onChange, guest }: Props) {
  const j = useJariya();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  // The reader shows one line under each word: its meaning, how it sounds, or nothing.
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const showTransliteration = useReaderSettings((s) => s.showTransliteration);
  const units: readonly { value: DailyPortionUnit; label: string }[] = [
    { value: 'ayahs', label: copy.unitAyat },
    { value: 'pages', label: copy.unitPages },
    { value: 'juz', label: copy.unitJuz },
    { value: 'minutes', label: copy.unitMinutes },
  ];

  return (
    <View style={styles.step}>
      <StepCard>
        <Segmented
          label={text.portionCountBy}
          options={units}
          value={value.unit}
          onChange={(unit) => {
            if (unit !== value.unit) onChange({ unit, amount: PORTION_START[unit] });
          }}
        />
        <Stepper
          testID="welcome-portion"
          label={copy.planEachDay}
          value={portionLabel(value)}
          lessLabel={copy.decreaseAmount}
          moreLabel={copy.increaseAmount}
          canLess={value.amount > 1}
          canMore={value.amount < PORTION_MAX[value.unit]}
          onLess={() => onChange(stepPortion(value, -1))}
          onMore={() => onChange(stepPortion(value, 1))}
        />
        {guest ? <Text testID="welcome-portion-guest" style={[styles.note, { color: j.muted }]}>{text.portionGuestNote}</Text> : null}
      </StepCard>

      <StepCard>
        <CardLabel>{text.whileYouRead}</CardLabel>
        <SwitchRow
          testID="welcome-show-translation"
          label={copy.readerTranslation}
          value={showTranslation}
          onChange={(on) => useReaderSettings.getState().setShowTranslation(on)}
        />
        <SwitchRow
          testID="welcome-show-meanings"
          label={copy.readerWordMeanings}
          value={showWordMeanings}
          onChange={(on) => useReaderSettings.getState().setShowWordMeanings(on)}
        />
        <SwitchRow
          testID="welcome-show-translit"
          label={copy.wordLineTranslit}
          value={showTransliteration}
          onChange={(on) => useReaderSettings.getState().setShowTransliteration(on)}
        />
      </StepCard>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: 14 },
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
});
