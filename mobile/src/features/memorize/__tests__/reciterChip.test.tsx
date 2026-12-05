import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useReciters } from '../../../api/queries';
import { MemorizeReciterChip } from '../MemorizeReciterChip';
import { useMemorizeReciter } from '../memorizeReciter';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useReciters: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const catalog = [
  { id: 7, name: 'Mishari Rashid al-`Afasy', style: null, kind: 'ayah', source: 'qf' },
  { id: 13, name: 'Saad al-Ghamdi', style: null, kind: 'chapter', source: 'qf' },
];

beforeEach(() => {
  (useReciters as jest.Mock).mockReturnValue({ data: catalog });
  useMemorizeReciter.getState().setReciter({ id: 13, kind: 'chapter', source: 'qf' });
});

it('names the Memorize reciter and opens the picker', async () => {
  await render(<MemorizeReciterChip />);
  expect(screen.getByText('Saad al-Ghamdi')).toBeTruthy();
  expect(screen.getByLabelText('Reciter: Saad al-Ghamdi')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('memorize-reciter'));
  expect(router.push).toHaveBeenCalledWith('/memorize/reciter');
});
