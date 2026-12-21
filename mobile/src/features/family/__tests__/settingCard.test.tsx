import { render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { SettingCard } from '../SettingCard';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

describe('SettingCard hint', () => {
  it('says it opens a sheet unless told otherwise', async () => {
    await render(<SettingCard label="Main goal" value="Memorize" href="/family/goal" />);
    expect(screen.getByLabelText('Main goal: Memorize').props.accessibilityHint).toBe('Opens a sheet to change it');
  });

  it('uses the hint it is given, for cards that open a whole page', async () => {
    await render(<SettingCard label="Quran Lock" value="Off" href="/family/quran-lock" hint={copy.settingOpensPage} />);
    expect(screen.getByLabelText('Quran Lock: Off').props.accessibilityHint).toBe(copy.settingOpensPage);
  });

  it('has no hint on a read-only card', async () => {
    await render(<SettingCard label="Level" value="Beginner" />);
    expect(screen.getByLabelText('Level: Beginner').props.accessibilityHint).toBeUndefined();
  });
});
