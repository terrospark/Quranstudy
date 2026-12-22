import { copy } from '../copy';
import { HeaderIconButton } from '../features/settings/SettingsParts';

/** The one Back button: a round 44 pt arrow that turns round in Arabic and is read out as "Back". */
export function BackButton({ onPress, testID }: { onPress: () => void; testID?: string }) {
  return <HeaderIconButton icon="back" label={copy.readerBack} onPress={onPress} testID={testID} />;
}
