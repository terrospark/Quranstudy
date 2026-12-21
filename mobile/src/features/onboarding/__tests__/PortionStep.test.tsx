import { fireEvent, render, screen } from '@testing-library/react-native';
import { PortionStep } from '../PortionStep';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('PortionStep', () => {
  it('offers juz as a reading unit, starting at 1', async () => {
    const onChange = jest.fn();
    await render(<PortionStep value={{ unit: 'ayahs', amount: 5 }} onChange={onChange} guest={false} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Juz' }));
    expect(onChange).toHaveBeenCalledWith({ unit: 'juz', amount: 1 });
  });

  it('shows a juz amount as juz', async () => {
    await render(<PortionStep value={{ unit: 'juz', amount: 2 }} onChange={jest.fn()} guest={false} />);
    expect(screen.getByText('2 juz')).toBeTruthy();
  });

  it('does not ask how the day is completed', async () => {
    await render(<PortionStep value={{ unit: 'ayahs', amount: 5 }} onChange={jest.fn()} guest={false} />);
    expect(screen.queryByText('Memorize')).toBeNull();
  });
});
